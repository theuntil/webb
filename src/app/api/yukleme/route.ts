import { NextResponse, type NextRequest } from "next/server";
import { createAuthedClient, createPublicClient } from "@/lib/supabase/server";
import { bearerJetonu, bearerKimligi, kimlikRetMi, retYaniti, type BearerIstemci } from "@/lib/uygulama-oturumu";
import { imzaliYukleme, r2Sil, sunucudanYukle, yuklemeSiniri, YuklemeHatasi, type Onek } from "@/lib/r2";
import { gorselTuru } from "@/lib/gorsel-turu";
import { jsonGovde } from "@/lib/govde";
import { jetonReddi } from "@/lib/oturum-hatasi";
import { birKez } from "@/lib/gunluk";
import { hizSiniri, istekKimligi } from "@/lib/rate-limit";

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
 * İsteğin oturumu.
 *
 * ⚠ JETON DOĞRULANIYOR — başlıktaki jeton olduğu gibi güvenilmiyor.
 *   · Uygulama (`Authorization: Bearer`): imza ve süre PostgREST'te, oturum ve hesap durumu veritabanında
 *     (`lib/uygulama-oturumu`, 74). Uygulamanın kendi REST çağrıları ne kabul görüyorsa burası da onu kabul eder;
 *     kapatılmış oturum ve engelli hesap reddedilir.
 *   · Site (çerez): kimlik sunucusu (`getUser()`); ulaşılamazsa veritabanı ucu jetonu doğrular.
 * Sahte jetonla kimse başkasının klasörüne yazamaz. Neden günlükte (yalnız kod; jeton ve kişi bilgisi yazılmaz).
 */
type Istemci = BearerIstemci | Awaited<ReturnType<typeof createAuthedClient>>;
type OturumSonucu = { sb: Istemci; user: { id: string } } | NextResponse;

async function oturumKimligi(req: NextRequest): Promise<OturumSonucu> {
  const jeton = bearerJetonu(req.headers);
  if (jeton) {
    const k = await bearerKimligi(jeton);
    if (kimlikRetMi(k)) {
      birKez("yukleme:jeton-reddi", `[yukleme] uygulama oturumu reddedildi: ${k.kod}`);
      return retYaniti(k);
    }
    return { sb: k.sb, user: { id: k.uid } };
  }
  const sb = await createAuthedClient();
  const { data, error } = await sb.auth.getUser();
  if (data?.user?.id) return { sb, user: { id: data.user.id } };
  const e = error as { status?: number; name?: string; code?: string } | null;
  if (jetonReddi(e)) return NextResponse.json({ error: "loginRequired" }, { status: 401 });
  /* kimlik sunucusuna ulaşılamadı: veritabanı ucu jetonu doğrular (yalnız jetonun sahibinin profili döner) */
  console.error("[yukleme] oturum doğrulanamadı (kimlik sunucusu):", { durum: e?.status ?? 0, kod: e?.code ?? e?.name ?? "" });
  const { data: p, error: pHata } = await sb.from("my_profile").select("id").maybeSingle();
  const id = (p as { id?: unknown } | null)?.id;
  if (!pHata && typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) return { sb, user: { id } };
  if (pHata && (pHata.code === "PGRST301" || pHata.code === "PGRST302" || /jwt/i.test(pHata.message ?? ""))) {
    return NextResponse.json({ error: "loginRequired" }, { status: 401 });
  }
  return NextResponse.json({ error: "authUnavailable" }, { status: 503 });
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

/**
 * Oturum, hız sınırı ve rol — imzalı yükleme ile sunucu aktarması aynı kapıdan.
 * Hata varsa yanıtın kendisi döner.
 */
async function okurKapisi(req: NextRequest, onek: Onek) {
  const oturum = await oturumKimligi(req);
  if (oturum instanceof NextResponse) return oturum;
  const { sb, user } = oturum;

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
  return { sb, user };
}

/**
 * 76 · UYGULAMANIN YÜKLEME BİLETİ (`X-KB-Bilet`).
 *
 * Uygulama kimliğini zaten doğrulayan kanaldan (kendi RPC çağrısı: `profil_yukleme_bileti`) tek kullanımlık,
 * 10 dakikalık bir bilet alır; burada bilet anon anahtarla tüketilir ve okurun kimliği biletten öğrenilir.
 * Site uygulamanın jetonunu kendi bağlantısından yeniden doğrulamak zorunda kalmaz (o ikinci doğrulama
 * uygulamanın kendi çağrıları geçerken reddedebiliyordu: "giriş yapmalısın"). Kota tüketimle aynı işlemde düşülür.
 * Bilet yalnız profil görseli içindir (bu uç yalnız `avatar/<uid>/` yazar). Bilet ve kimlik günlüğe yazılmaz.
 */
const BILET_DESENI = /^[0-9a-f]{64}$/;
const KIMLIK_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function biletKapisi(req: NextRequest, bilet: string, bayt: number): Promise<{ id: string } | NextResponse> {
  const bekle = hizSiniri("yukleme-bilet", istekKimligi(req), 60, 60_000);
  if (bekle !== null) {
    return NextResponse.json({ error: "rate" }, { status: 429, headers: { "Retry-After": String(bekle) } });
  }
  if (!BILET_DESENI.test(bilet)) return NextResponse.json({ error: "ticketInvalid" }, { status: 403 });
  const { data, error } = await createPublicClient().rpc("kb_yukleme_bileti_kullan", { p_bilet: bilet, p_bayt: bayt });
  if (error) {
    /* veritabanı eski (işlev yok) ya da ulaşılamadı: bilet kullanılamıyor — uygulama jetonla yeniden dener */
    birKez("yukleme:bilet-hatasi", `[yukleme] bilet doğrulanamadı: ${error.code ?? "?"}`);
    return NextResponse.json({ error: "ticketUnavailable" }, { status: 503 });
  }
  const j = (data ?? {}) as { ok?: unknown; uid?: unknown; sebep?: unknown };
  if (j.ok === true && typeof j.uid === "string" && KIMLIK_DESENI.test(j.uid)) {
    if (sinirAsildi(j.uid)) return NextResponse.json({ error: "rate" }, { status: 429 });
    return { id: j.uid };
  }
  switch (j.sebep) {
    case "engelli": return NextResponse.json({ error: "accountBlocked" }, { status: 403 });
    case "kota": return NextResponse.json({ error: "quota" }, { status: 429 });
    case "boyut": return NextResponse.json({ error: "badRequest" }, { status: 400 });
    default: return NextResponse.json({ error: "ticketInvalid" }, { status: 403 });
  }
}

/** Günlük yükleme kotası (veritabanı); kota işlevi yoksa eski davranış, başka hata kapalı geçer */
async function kotaAyir(sb: Istemci, bayt: number): Promise<NextResponse | null> {
  const { error: kotaHata } = await sb.rpc("yukleme_kota_ayir", { p_bayt: bayt });
  if (!kotaHata) return null;
  if (kotaHata.code === "KB429") return NextResponse.json({ error: "quota" }, { status: 429 });
  if (kotaHata.code !== "PGRST202") {
    console.error("[yukleme] kota denetlenemedi:", kotaHata.code);
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  return null;
}

/** Beklenmeyen ve yapılandırma hataları: okura genel kod, ayrıntı günlüğe */
function hataYaniti(err: unknown): NextResponse {
  if (err instanceof YuklemeHatasi) {
    return NextResponse.json({ error: err.kod, deger: err.deger ?? null }, { status: 400 });
  }
  const msg = err instanceof Error ? err.message : "";
  if (msg.includes("S3_")) {
    console.error("[yukleme] R2 ayarı eksik:", msg);
    return NextResponse.json(
      { error: "unavailable", detay: process.env.NODE_ENV === "production" ? undefined : msg },
      { status: 503 },
    );
  }
  console.error("[yukleme] beklenmeyen hata:", msg || err);
  return NextResponse.json({ error: "uploadFailed" }, { status: 400 });
}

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
  const kapi = await okurKapisi(req, onek);
  if (kapi instanceof NextResponse) return kapi;
  const { sb, user } = kapi;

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
    const kota = await kotaAyir(sb, Number(govde.bytes ?? 0));
    if (kota) return kota;
    return NextResponse.json(sonuc);
  } catch (err) {
    /* Doğrulama hatası kodla; yapılandırma ve beklenmeyen hata okura genel kodla (ayrıntı günlükte) */
    return hataYaniti(err);
  }
}

/**
 * PUT /api/yukleme?ad=avatar.jpg — SUNUCU AKTARMASI (44)
 *
 * Sitede okurun profil fotoğrafı ve kapağı: ham gövde bu adrese gelir,
 * sunucu R2'ye yazar. Tarayıcı R2'ye hiç gitmediği için kovanın CORS
 * kuralına bağlı değil (bkz. `lib/r2.ts › sunucudanYukle`).
 *
 * Kapılar imzalı yüklemeyle aynı (oturum, hız, rol, günlük kota) ve
 * ayrıca:
 *   • Başka bir sitenin sayfası tarayıcıdan istek atamaz: tarayıcı
 *     `Sec-Fetch-Site` gönderiyorsa yalnız `same-origin` kabul.
 *   • Gövde beyan edilen boyutla ve önek sınırıyla okunur; aşan kesilir.
 *   • Tür dosyanın ilk baytlarından doğrulanır.
 */
export async function PUT(req: NextRequest) {
  const kaynak = req.headers.get("sec-fetch-site");
  if (kaynak && kaynak !== "same-origin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const onek: Onek = "avatar";
  const sinir = yuklemeSiniri(onek);
  const contentType = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const beyan = Number(req.headers.get("content-length") ?? "");
  if (!Number.isFinite(beyan) || beyan <= 0) {
    return NextResponse.json({ error: "sizeUnknown" }, { status: 411 });
  }
  if (beyan > sinir) {
    return NextResponse.json(
      { error: "tooBig", deger: { n: Math.round(beyan / 1048576), max: Math.round(sinir / 1048576) } },
      { status: 413 },
    );
  }

  /*
   * 76: bilet varsa kimlik biletten (kota tüketimde düşülür); yoksa eski kapı (Bearer ya da çerez, rol, kota).
   * Biletle gelen istekte `Authorization` da olabilir (eski site için): bilet önce gelir.
   */
  const bilet = req.headers.get("x-kb-bilet");
  let kullaniciId: string;
  let sb: Istemci | null = null;
  if (bilet !== null) {
    const b = await biletKapisi(req, bilet.trim(), beyan);
    if (b instanceof NextResponse) return b;
    kullaniciId = b.id;
  } else {
    const kapi = await okurKapisi(req, onek);
    if (kapi instanceof NextResponse) return kapi;
    sb = kapi.sb;
    kullaniciId = kapi.user.id;
  }

  const govde = await sinirliOku(req, Math.min(beyan, sinir));
  if (!govde) {
    return NextResponse.json({ error: "badRequest" }, { status: 400 });
  }
  if (gorselTuru(govde) !== contentType) {
    return NextResponse.json({ error: "badType", deger: { tur: contentType || "?" } }, { status: 400 });
  }

  if (sb) {
    const kota = await kotaAyir(sb, govde.byteLength);
    if (kota) return kota;
  }

  try {
    const ad = req.nextUrl.searchParams.get("ad") ?? undefined;
    const sonuc = await sunucudanYukle({
      onek, contentType, bytes: govde.byteLength, govde, fileName: ad ? ad.slice(0, 80) : undefined, userId: kullaniciId,
    });
    return NextResponse.json(sonuc);
  } catch (err) {
    return hataYaniti(err);
  }
}

/**
 * Gövdeyi en çok `sinir` bayt okur; fazlası ya da eksik gelirse null.
 * (Beyan edilen boyut zaten sınırın altında; yalancı başlık belleği doldurmasın.)
 */
async function sinirliOku(req: NextRequest, sinir: number): Promise<Uint8Array | null> {
  const okuyucu = req.body?.getReader();
  if (!okuyucu) return null;
  const parcalar: Uint8Array[] = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    toplam += value.byteLength;
    if (toplam > sinir) {
      await okuyucu.cancel().catch(() => undefined);
      return null;
    }
    parcalar.push(value);
  }
  if (toplam === 0 || toplam !== sinir) return null;
  const tum = new Uint8Array(toplam);
  let i = 0;
  for (const p of parcalar) { tum.set(p, i); i += p.byteLength; }
  return tum;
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
  const oturum = await oturumKimligi(req);
  if (oturum instanceof NextResponse) return oturum;
  const { user } = oturum;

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
