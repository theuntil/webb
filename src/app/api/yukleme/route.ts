import { NextResponse, type NextRequest } from "next/server";
import { createAuthedClient, createTokenClient } from "@/lib/supabase/server";
import { imzaliYukleme, r2Sil, YuklemeHatasi, type Onek } from "@/lib/r2";
import { jsonGovde } from "@/lib/govde";

/**
 * POST /api/yukleme
 *
 * İmzalı bir R2 yükleme adresi döndürür. Dosyanın kendisi buradan
 * GEÇMEZ — tarayıcı doğrudan R2'ye PUT eder.
 *
 * ┌─ HATA GÖVDESİ KOD TAŞIR, CÜMLE TAŞIMAZ ⚠️ ─────────────────┐
 * │ `error` alanı eskiden Türkçe cümleydi ("Giriş gerekli") ve  │
 * │ `lib/upload.ts` onu olduğu gibi fırlatıp bileşen toast'ta   │
 * │ basıyordu: okurun dili ne olursa olsun Türkçe.               │
 * │                                                                │
 * │ Bir API ucu okurun dilini bilmiyor (bu yol dil öneki        │
 * │ taşımıyor). Bu yüzden artık sabit bir KOD dönüyor; cümle    │
 * │ `lib/upload.ts` içinde, sözlüğü elinde tutan ilk katmanda   │
 * │ kuruluyor. `429` için zaten "rate" kodu dönüyordu — aynı    │
 * │ biçim şimdi her hata için geçerli.                            │
 * │                                                                │
 * │ `deger` alanı cümleye girecek sayı/metni taşıyor             │
 * │ (`tooBig` → `{ n, max }`).                                     │
 * └────────────────────────────────────────────────────────────────┘
 *
 * ┌─ YETKİ BURADA KONTROL EDİLİR ⚠️ ───────────────────────────┐
 * │ İmzalı adres, alan kişiye bucket'a yazma hakkı verir. Bu     │
 * │ yüzden imza üretmeden ÖNCE oturum ve rol doğrulanır:         │
 * │   avatar  → giriş yapmış herkes (kendi klasörüne)            │
 * │   library → yalnızca editör/yönetici                          │
 * │   editor  → yazma yetkisi olanlar (kendi klasörüne)          │
 * │                                                                │
 * │ Kullanıcı klasörü sunucuda oturumdan alınır, istemciden      │
 * │ GELMEZ — yoksa herkes başkasının klasörüne yazabilirdi.       │
 * └────────────────────────────────────────────────────────────────┘
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ══════════════════════════════════════════════════════════════
   HIZ SINIRI

   ┌─ İMZA ÜRETİMİ BEDAVA DEĞİL ⚠️ ─────────────────────────────┐
   │ Oturum açmış bir kullanıcı saniyede yüzlerce imza          │
   │ isteyebiliyordu. Her imza bir R2 yazma hakkı; kötü niyetli │
   │ biri bunları toplayıp bucket'ı doldurabilirdi.              │
   │                                                              │
   │ Sınır KULLANICI başına, IP başına değil: aynı ağdaki       │
   │ farklı kullanıcılar birbirini engellememeli.                │
   └──────────────────────────────────────────────────────────────┘
*/
const PENCERE_MS = 60_000;
const EN_FAZLA = 20;
const sayac = new Map<string, { adet: number; sifirla: number }>();

function sinirAsildi(kimlik: string): boolean {
  const simdi = Date.now();
  const k = sayac.get(kimlik);

  if (!k || simdi > k.sifirla) {
    sayac.set(kimlik, { adet: 1, sifirla: simdi + PENCERE_MS });

    /*
     * ⚠ SÖZLÜK TEMİZLENİYOR.
     * Sınırsız büyürse uzun çalışan süreçte bellek sızdırıyor.
     */
    if (sayac.size > 5000) {
      for (const [a, b] of sayac) if (simdi > b.sifirla) sayac.delete(a);
    }
    return false;
  }

  k.adet += 1;
  return k.adet > EN_FAZLA;
}

/**
 * İsteğe göre doğru Supabase istemcisini seçer.
 *
 * ⚠ JETON DOĞRULANIYOR.
 * Başlıktaki jeton olduğu gibi güvenilmiyor; `getUser()`
 * Supabase'e sorup geçerliliğini doğruluyor. Sahte jetonla
 * kimse başkasının klasörüne yazamıyor.
 */
async function istemciSec(req: NextRequest) {
  const basmetin = req.headers.get("authorization") ?? "";

  if (basmetin.toLowerCase().startsWith("bearer ")) {
    const jeton = basmetin.slice(7).trim();
    if (jeton) return createTokenClient(jeton);
  }

  return createAuthedClient();
}

/**
 * Rol merdiveni.
 *
 * ┌─ `editor` DİYE BİR ROL YOK ⚠️ ─────────────────────────────┐
 * │ Tabloda `editor: 2` yazıyordu ama veritabanındaki roller   │
 * │ şunlar: `reader`, `author`, `reklam`, `admin`. Yani        │
 * │ basamak boştu ve `library`/`mail` kapıları fiilen yalnızca │
 * │ `admin`e açıktı — çalışıyordu ama YANLIŞ SEBEPLE, okuyan   │
 * │ da var olmayan bir rolü gerçek sanıyordu.                   │
 * │                                                              │
 * │ `reklam` listede YOKTU: yalnızca `?? 0` sayesinde           │
 * │ engelleniyordu, yani kazara. Artık AÇIKÇA yazılı.          │
 * │ ⚠ Yeni rol eklenirse buraya da eklenecek.                  │
 * └──────────────────────────────────────────────────────────────┘
 */
const ROL_SIRASI: Record<string, number> = {
  reader: 0,
  /* İlan yönetimi dışına çıkmıyor — yükleme yetkisi okurla aynı */
  reklam: 0,
  author: 1,
  /* yama 276 · D2: veritabanında hâlâ geçerli bir rol; tabloda yoktu ve
     `seviye` tanımsız kalıyordu. Yazarla aynı hak (kurulum eski editör
     hesaplarını yazara da çeviriyor). */
  editor: 1,
  admin: 3,
};

/**
 * Önek başına GEREKEN en düşük seviye.
 *
 * ┌─ KAPILAR SABİTE BAĞLANDI ⚠️ ───────────────────────────────┐
 * │ Kapılar `seviye < ROL_SIRASI.editor` yazıyordu. Tabloda    │
 * │ `editor` diye bir rol yok (gerçek roller: reader, reklam,  │
 * │ author, admin), yani ifade `seviye < undefined` oluyor ve  │
 * │ JavaScript'te bu HER ZAMAN `false`.                         │
 * │                                                              │
 * │ Ölçüldü — dört rolün dördünde de kapı açık:                │
 * │   reader seviye=0 → (0 < undefined) = false                │
 * │   author seviye=1 → (1 < undefined) = false                │
 * │ Yani giriş yapmış HERKES `library/` ve `mail/` önekine     │
 * │ imza alabiliyordu.                                           │
 * │                                                              │
 * │ Artık gereken seviye doğrudan SAYI olarak yazılı; var       │
 * │ olmayan bir anahtara bakmıyor. Yeni önek eklenirse buraya   │
 * │ da satır eklenecek — eksik kalırsa `?? 99` ile KAPALI       │
 * │ sayılır, açık değil.                                         │
 * └──────────────────────────────────────────────────────────────┘
 */
const GEREKEN_SEVIYE: Record<string, number> = {
  avatar: 0,   // giriş yapmış herkes, kendi klasörüne (profil fotoğrafı ve kapak)
};

export async function POST(req: NextRequest) {
  let govde: {
    onek?: string; contentType?: string; bytes?: number; fileName?: string;
  };
  try {
    govde = await jsonGovde<typeof govde>(req);
  } catch {
    return NextResponse.json({ error: "badRequest" }, { status: 400 });
  }

  const onek = govde.onek as Onek | undefined;
  /*
   * 30d: `editor` öneki kapandı — sitedeki yazar editörü kaldırıldı, yazar
   *   haber medyasını panelde yüklüyor (sunucunun ürettiği haber yolu).
   *   Eski yüklemelerin temizliği için DELETE'te kendi klasörü açık kaldı.
   *
   * 30k: SİTEDE YAZAR VE YÖNETİCİ HAREKETİ YOK — yalnız okurun profil
   *   görseli. `library` (ortak kütüphane) ve `mail` (posta ekleri) panelin
   *   KENDİ yükleme ucunda; burada açık durmaları gereksiz bir yazma kapısıydı
   *   (kullanan istemci yok: site ve iOS yalnız `avatar` istiyor, kapak da
   *   `avatar/<uid>/` altına yükleniyor — `set_cover` yalnız onu kabul ediyor).
   */
  if (!onek || onek !== "avatar") {
    return NextResponse.json({ error: "badPrefix" }, { status: 400 });
  }

  /*
   * ┌─ MOBİL ÇEREZ GÖNDEREMİYOR ⚠️ ──────────────────────────────┐
   * │ `createAuthedClient` oturumu çerezden okuyor; tarayıcıda  │
   * │ çalışıyor ama mobil uygulamada çerez yok — istek 401      │
   * │ dönüyordu ("Giriş gerekli").                                │
   * │                                                              │
   * │ Mobil `Authorization: Bearer <jeton>` gönderiyor. İki      │
   * │ yol da destekleniyor: başlık varsa ondan, yoksa çerezden. │
   * └──────────────────────────────────────────────────────────────┘
   */
  const sb = await istemciSec(req);
  const { data: auth } = await sb.auth.getUser();
  const user = auth?.user;
  if (!user) {
    return NextResponse.json({ error: "loginRequired" }, { status: 401 });
  }

  // Rol, tabloda tutulan gerçek değerden okunur; JWT'ye güvenilmez
  if (sinirAsildi(user.id)) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }

  /*
   * ⚠ ETKİN ROL, HAM ROL DEĞİL (yama 276 · bölüm 21).
   *   `my_profile.role` tablodaki ham değer: iki adımlı doğrulaması
   *   açık bir yöneticinin yalnız şifreyle (aal1) açılmış oturumu da
   *   "admin" görünüyordu — çalınmış şifreyle imzalı yükleme adresi
   *   ve SİLME alınabiliyordu. `current_role()` veritabanının kararı:
   *   ikinci adım yapılmadıysa "reader" döner.
   */
  const { data: etkin } = await sb.rpc("current_role");
  const rol = typeof etkin === "string" ? etkin : "reader";
  const seviye = ROL_SIRASI[rol] ?? 0;

  /*
   * ⚠ TEK KAPI, TEK TABLO. Önek listede yoksa `?? 99` ile
   * hiçbir rolün geçemeyeceği bir seviye isteniyor: bilinmeyen
   * önek AÇIK değil KAPALI sayılıyor.
   */
  if (seviye < (GEREKEN_SEVIYE[onek] ?? 99)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  try {
    const sonuc = await imzaliYukleme({
      onek,
      contentType: String(govde.contentType ?? ""),
      bytes: Number(govde.bytes ?? 0),
      fileName: govde.fileName ? String(govde.fileName) : undefined,
      userId: user.id,
    });
    /*
     * 32 (G-10): GÜNLÜK KOTA veritabanında (okur: 30 dosya / 100 MB; kalıcı, yeniden başlatmada sıfırlanmaz).
     * Doğrulamadan geçen istek düşülür, sonra imza verilir. Kota işlevi yoksa (veritabanı henüz eski) eski
     * davranış; başka hata kapalı geçer.
     */
    const { error: kotaHata } = await sb.rpc("yukleme_kota_ayir", { p_bayt: Number(govde.bytes ?? 0) });
    if (kotaHata) {
      if (kotaHata.code === "KB429") return NextResponse.json({ error: "quota" }, { status: 429 });
      if (kotaHata.code !== "PGRST202") {
        console.error("[yukleme] kota denetlenemedi:", kotaHata.code);
        return NextResponse.json({ error: "unavailable" }, { status: 503 });
      }
    }
    return NextResponse.json(sonuc);
  } catch (err) {
    /*
     * Doğrulama hatası: kodu ve cümleye girecek değerleri olduğu
     * gibi geçir. Çeviri `lib/upload.ts` içinde yapılıyor.
     */
    if (err instanceof YuklemeHatasi) {
      return NextResponse.json(
        { error: err.kod, deger: err.deger ?? null },
        { status: 400 },
      );
    }

    const msg = err instanceof Error ? err.message : "";
    /*
     * Yapılandırma hatası sunucu logunda kalsın, kullanıcıya sızmasın.
     *
     * ⚠ `includes("S3_")` EŞLEŞTİRİLEN BİR DİZGE. Karşılığı
     *   `lib/r2.ts` içinde bilerek ÇEVRİLMEDEN bırakıldı; orada
     *   da aynı not var. İkisinden biri değişirse yapılandırma
     *   ayrıntısı (eksik ortam değişkeninin adı) okura sızar.
     */
    if (msg.includes("S3_")) {
      /*
       * ⚠ HANGİ DEĞİŞKENİN EKSİK OLDUĞU LOGA YAZILIYOR.
       *
       * "Depolama yapılandırılmamış" diyordu ve hangi ayarın
       * eksik olduğu hiçbir yerde görünmüyordu. Kullanıcı
       * "hata oluştu" görüyor, yönetici sebebi bulamıyordu.
       *
       * 30m: R2 panelden gelir (Servisler › Altyapı › Depolama).
       * Eski kurulumda S3_ENDPOINT · S3_ACCESS_KEY_ID ·
       * S3_SECRET_ACCESS_KEY · S3_BUCKET ortamdan da okunur (geçiş).
       */
      console.error("[yukleme] R2 ayarı eksik:", msg);
      return NextResponse.json(
        {
          error: "unavailable",
          /* Geliştirme ortamında ham sebep; üretimde asla */
          detay: process.env.NODE_ENV === "production" ? undefined : msg,
        },
        { status: 503 },
      );
    }
    /*
     * Beklenmeyen hata: ham mesaj OKURA GİTMİYOR (şema, ortam,
     * yığın izi sızabiliyordu); günlüğe yazılıp genel kod dönüyor.
     */
    console.error("[yukleme] beklenmeyen hata:", msg || err);
    return NextResponse.json({ error: "uploadFailed" }, { status: 400 });
  }
}

/**
 * DELETE /api/yukleme?key=...
 *
 * Yükleme yarıda kalınca artık dosyayı temizler. Kalıcı silmeler
 * `storage_deletions` kuyruğundan gider; bu yalnızca kullanıcının
 * o an yüklediği ve vazgeçtiği dosya için.
 */
export async function DELETE(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key") ?? "";

  /*
   * ┌─ MOBİL ÇEREZ GÖNDEREMİYOR ⚠️ ──────────────────────────────┐
   * │ `createAuthedClient` oturumu çerezden okuyor; tarayıcıda  │
   * │ çalışıyor ama mobil uygulamada çerez yok — istek 401      │
   * │ dönüyordu ("Giriş gerekli").                                │
   * │                                                              │
   * │ Mobil `Authorization: Bearer <jeton>` gönderiyor. İki      │
   * │ yol da destekleniyor: başlık varsa ondan, yoksa çerezden. │
   * └──────────────────────────────────────────────────────────────┘
   */
  const sb = await istemciSec(req);
  const { data: auth } = await sb.auth.getUser();
  const user = auth?.user;
  if (!user) {
    return NextResponse.json({ error: "loginRequired" }, { status: 401 });
  }

  /*
   * Kullanıcı YALNIZCA kendi klasöründeki dosyayı silebilir.
   * `library/` altındakiler ortak; onlar panelden RPC ile
   * silinir ve kuyruğa düşer.
   */
  /*
   * ┌─ `..` SEGMENTİ ÖNDEKİ EŞLEŞMEYİ GEÇERSİZ KILIYOR ⚠️ ───────┐
   * │ `startsWith("avatar/<uid>/")` tek başına yetmiyor:        │
   * │   avatar/<kendi-uid>/../../library/kurumsal-logo.jpg      │
   * │ hem bu kontrolden hem `r2Sil`in karakter süzgecinden      │
   * │ geçiyor. Depolama ucu anahtarı normalize ederse başkasının│
   * │ ya da ortak `library/` klasörünün dosyası silinebilir.    │
   * │                                                              │
   * │ "Kendi klasörün" kuralı ancak yol düzleştirilemiyorsa     │
   * │ anlamlı; nokta-nokta içeren anahtar baştan reddediliyor.  │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (key.includes("..") || key.includes("\\") || key.startsWith("/")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const kendi =
    key.startsWith(`avatar/${user.id}/`) ||
    /* Kapak da kullanıcının kendi klasöründe */
    key.startsWith(`kapak/${user.id}/`) ||
    key.startsWith(`editor/${user.id}/`) ||
    key.startsWith(`mail/${user.id}/`);
  if (!kendi) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  try {
    await r2Sil(key);
    return NextResponse.json({ ok: true });
  } catch {
    // Silinemese de kullanıcıyı bekletme; yetim tarayıcı yakalar
    return NextResponse.json({ ok: false });
  }
}
