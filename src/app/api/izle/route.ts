import { NextResponse, type NextRequest } from "next/server";
import { bearerJetonu, bearerKimligi, kimlikRetMi } from "@/lib/uygulama-oturumu";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicConfig } from "@/lib/config";
import { olayAnahtari } from "@/lib/yapilandirma/ayar";
import { hizSiniri, istekKimligi, asiriIstekYaniti } from "@/lib/rate-limit";
import { OTURUM_CEREZ, CIHAZ_CEREZ, cihazKimligiMi, sayfaTuru, alanAdi, kendiAlanMi, botMu } from "@/lib/izleme";
import { govdeMetni } from "@/lib/govde";

/**
 * ZİYARET KAYDI — TEK YAZICI
 *
 * ┌─ NEDEN BURASI ⚠️ ──────────────────────────────────────────┐
 * │ Kayıt bir ara middleware'e taşınmıştı. Ölçünce görüldü ki │
 * │ middleware YUMUŞAK GEZİNMEYİ GÖREMİYOR: okur bir linke    │
 * │ tıkladığında tarayıcı HTML değil RSC verisi çekiyor ve o  │
 * │ istek prefetch'ten ayırt edilemediği için eleniyor.        │
 * │                                                              │
 * │ Ölçüm: okur 4 sayfa gezdi, 1 satır yazıldı.                │
 * │                                                              │
 * │ Burası her ikisini de görüyor; üstelik:                     │
 * │   • gerçek ekran genişliği yalnızca burada biliniyor       │
 * │   • ülke ve tarayıcı bilgisi istek başlıklarında var      │
 * │   • BOT KAPISI kendiliğinden kuruluyor — bu uca ancak     │
 * │     JavaScript çalıştıran bir tarayıcı ulaşabiliyor       │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ OTURUM KİMLİĞİ ÇEREZDEN ⚠️ ──────────────────────────────┐
 * │ Kimlik `httpOnly` çerezde; tarayıcı JS'i onu göremiyor ve │
 * │ gövdede gönderemiyor. İyi de oluyor: istemciden gelen bir │
 * │ kimlik taklit edilebilirdi.                                 │
 * │                                                              │
 * │ Çerezi middleware kuruyor ve her sayfa açılışında          │
 * │ tazeliyor.                                                   │
 * └──────────────────────────────────────────────────────────────┘
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Veritabanı istemcisi.
 *
 * ⚠ MODÜL SEVİYESİNDE OLUŞTURULMUYOR.
 * `createClient` ortam değişkeni boşsa fırlatıyor ve bu, modül
 * yüklenirken oluyor — DERLEME sırasında:
 *   Error: supabaseUrl is required
 * Sayfa üretimi tamamen kırılıyordu.
 *
 * ⚠ `anon` ANAHTARI, service_role DEĞİL.
 * Bu uç herkese açık; ele geçirilirse en fazla sahte ziyaret
 * kaydı yazılır (üstelik saatlik sel kapağı var). service_role
 * burada dursaydı tüm veritabanı açık olurdu.
 */
let _sb: SupabaseClient | null = null;

function db(): SupabaseClient {
  if (_sb) return _sb;
  const { supabaseUrl: url, supabaseAnonKey: key } = publicConfig();
  if (!url || !key) {
    throw new Error("Supabase ayarları bulunamadı (SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL)");
  }
  _sb = createClient(url, key, { auth: { persistSession: false } });
  return _sb;
}

/**
 * User-Agent'tan tarayıcı adı.
 *
 * Kütüphane kullanılmıyor: `ua-parser-js` 40 KB ve bize üç
 * bilgi lazım. Sıra ÖNEMLİ — Edge kendini Chrome, Chrome
 * kendini Safari sanıyor.
 */
function tarayici(ua: string): string {
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/YaBrowser/.test(ua)) return "Yandex";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "Diğer";
}

function isletim(ua: string): string {
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/.test(ua)) return "macOS";
  if (/Linux/.test(ua)) return "Linux";
  return "Diğer";
}

/**
 * Ülke kodu.
 *
 * Vekil sunucular ülkeyi başlıkta gönderiyor (Cloudflare,
 * Vercel, Fly). IP'nin KENDİSİ hiçbir yere yazılmıyor —
 * yalnızca ülke kodu.
 */
function ulke(req: NextRequest): string | null {
  const h = req.headers;
  const k =
    h.get("cf-ipcountry") ??
    h.get("x-vercel-ip-country") ??
    h.get("x-country-code") ??
    h.get("fly-client-ip-country");
  if (!k || k === "XX" || k.length !== 2) return null;
  return k.toUpperCase();
}

/**
 * Kendi alan adlarımız.
 *
 * ⚠ TEK BİR BAŞLIĞA GÜVENİLMİYOR.
 * Ters vekil arkasında `host` iç ad olabiliyor. Eski kod
 * buna güveniyordu ve site içi her geçiş "dış kaynak"
 * sayılıyordu — panelde kendi alan adımız %7 ile ikinci
 * sıradaydı.
 */
/**
 * YAMA 307: okurun ili. Cloudflare "Add visitor location headers" yönetilen
 * dönüşümü açıkken `cf-region-code` Türkiye için ISO 3166-2 alt bölüm kodunu
 * verir; bu kod plaka numarasıdır (TR-34 → "34"). Yalnız ülke TR iken.
 */
function il(req: NextRequest, ulkeKodu: string | null): number | null {
  if (ulkeKodu !== "TR") return null;
  const k = (req.headers.get("cf-region-code") ?? "").trim();
  if (!/^[0-9]{1,2}$/.test(k)) return null;
  const n = Number(k);
  return n >= 1 && n <= 81 ? n : null;
}

function kendiAdlar(req: NextRequest): string[] {
  const liste = [
    alanAdi(req.headers.get("x-forwarded-host")),
    alanAdi(req.headers.get("host")),
    alanAdi(publicConfig().siteUrl),
  ].filter((v): v is string => Boolean(v));
  return Array.from(new Set(liste));
}

/**
 * GÜVENLİK KAYDI — otomatik engelleme bu veriyle çalışıyor.
 *
 * ┌─ NEDEN AYRI BİR ÇAĞRI, NEDEN SIR İSTİYOR ⚠️ ───────────────┐
 * │ `izle_onay` istatistik için; IP'yi hiç görmüyor ve görmesi │
 * │ de istenmiyor (aylarca saklanan bir tabloya yazıyor).      │
 * │                                                              │
 * │ Otomatik engelleme ise adresi GÖRMEK zorunda. Ama bunu     │
 * │ `izle_onay` gibi sırsız bir uca eklemek FELAKET olurdu:    │
 * │ `anon` anahtarı tarayıcıda, yani herkeste. Saldırgan o     │
 * │ anahtarla bir KURBANIN adresi için binlerce istek          │
 * │ uydurup onu otomatik engelletebilir, hatta sunucunun       │
 * │ güvenlik duvarına yazdırabilirdi. Güvenlik özelliği bir    │
 * │ saldırı silahına dönerdi.                                   │
 * │                                                              │
 * │ Bu yüzden `trafik_kaydet` ORTAM DEĞİŞKENİNDEKİ SIRRI       │
 * │ istiyor. Sır tarayıcıya hiç inmiyor; sırsız çağrı tek      │
 * │ satır yazmadan 'yetkisiz' dönüyor.                          │
 * │                                                              │
 * │ ⚠ ADRES BURADAN AÇIK GİDİYOR (özet değil): engelleme       │
 * │   kararı için ağ bloğu ve sürüm bilgisi gerekiyor. Yazdığı │
 * │   tablonun saklama süresi öntanımlı 24 SAAT ve tablo       │
 * │   yalnızca yöneticiye açık.                                  │
 * └──────────────────────────────────────────────────────────────┘
 */
/*
 * Son uyarı zamanı — aynı hatayı her istekte basmamak için.
 * Modül düzeyinde, yani süreç başına tek sayaç.
 */
let sonUyari = 0;

interface GuvenlikBilgisi {
  oturum: string; yol: string; tur: string; ulke: string | null;
  tarayici: string; isletim: string; ua: string;
  /** 66: kalıcı cihaz kimliği (site: kb_cid çerezi; uygulama: kurulum kimliği) ve kaynak */
  cihaz: string | null; kaynak: "web" | "ios" | "android";
}

async function guvenlikKaydi(req: NextRequest, bilgi: GuvenlikBilgisi): Promise<void> {
  /* 30m: anahtar panelden (ayar paketi); eski ortam değişkeni yalnız geçiş */
  const sir = olayAnahtari("trafik");  /* 32 (G-06): amaç başına anahtar */
  if (!sir) {
    /*
     * ┌─ SESSİZ ATLAMA EN SİNSİ ARIZAYDI ⚠️ ──────────────────────┐
     * │ Burada `if (!sir) return;` yazıyordu — tek kelime log     │
     * │ yok. Sonuç canlı sunucuda şuydu: panelin "Canlı" sekmesi  │
     * │ ZAMAN ARALIĞI NE OLURSA OLSUN boş. Hata yok, uyarı yok.   │
     * │                                                              │
     * │ Panelin uyarısı da yakalamıyordu çünkü o uyarı             │
     * │ VERİTABANINDAKİ anahtara bakıyor (`olay_anahtari_var`).    │
     * │ Anahtar panelden üretilmiş ama WEB SERVİSİNİN ortam        │
     * │ değişkenine kopyalanmamışsa panel "var" diyor, veri ise    │
     * │ hiç gelmiyor.                                                │
     * │                                                              │
     * │ ⚠ `return`U SESSİZE GERİ ÇEVİRMEYİN. Kayıt yine atlanıyor │
     * │   (ziyaretçi etkilenmemeli) ama artık sebebi loga yazıyor. │
     * │   Her istekte değil, 10 dakikada bir — log boğulmasın.      │
     * └──────────────────────────────────────────────────────────────┘
     */
    const simdi = Date.now();
    if (simdi - sonUyari > 600_000) {
      sonUyari = simdi;
      console.error(
        "[izle] Olay anahtari yok — canli trafik ve otomatik engelleme "
        + "CALISMIYOR. Site yonetim paneline bagli mi (Ayarlar > Altyapi)? "
        + "Anahtar panelde (Ayarlar > Guvenlik) uretilir; site dakikada bir alir.",
      );
    }
    return;
  }

  const ip = istekKimligi(req);
  if (!ip) return;

  try {
    await yaz(sir, ip, bilgi, await hesapId(req));
  } catch (e) {
    /*
     * ⚠ ASLA FIRLATMIYOR.
     * Bu çağrı istatistik kaydıyla birlikte `Promise.all` içinde
     * koşuyor; buradan çıkan bir hata ziyaret kaydını da
     * düşürürdü. Güvenlik kaydı yan bir iş, ana iş değil.
     */
    console.error("[izle] guvenlik kaydi:", e instanceof Error ? e.message : e);
  }
}

/**
 * Ziyaretin arkasındaki hesap — varsa.
 *
 * ┌─ NEDEN JETON KENDİMİZ ÇÖZÜLMÜYOR ⚠️ ───────────────────────┐
 * │ Çerezdeki JWT'nin `sub` alanını okumak bir satırlık iş ve  │
 * │ hiç ağ gezisi istemiyor. Ama o jeton DOĞRULANMAMIŞ olurdu: │
 * │ biri kendi isteğine başkasının kimliğini yazıp canlı       │
 * │ logda masum bir hesabı kendi saldırısının yanında          │
 * │ gösterebilirdi. Yönetici de o hesaba bakarak karar verirdi.│
 * │                                                              │
 * │ Bu yüzden kimlik Supabase'e doğrulatılıyor.                 │
 * │                                                              │
 * │ ⚠ BEDELİ YALNIZCA GİRİŞ YAPMIŞ OKURA DÜŞÜYOR: oturum      │
 * │   çerezi yoksa hiç çağrı yapılmıyor, ki ziyaretlerin       │
 * │   büyük bölümü öyle. Yapıldığında da ziyaret kaydıyla      │
 * │   PARALEL koşuyor, üstüne süre eklemiyor.                   │
 * └──────────────────────────────────────────────────────────────┘
 */
async function hesapId(req: NextRequest): Promise<string | null> {
  try {
    /* 74: uygulama jetonu veritabanında doğrulanır (kapatılmış oturum, engelli hesap adsız yazılır) */
    const jeton = bearerJetonu(req.headers);
    if (jeton) {
      const k = await bearerKimligi(jeton);
      return kimlikRetMi(k) ? null : k.uid;
    }
    /* Çerez yoksa giriş de yok — boşa gidiş yapılmıyor */
    const var_ = req.cookies.getAll().some((c) => /-auth-token(\.\d+)?$/.test(c.name));
    if (!var_) return null;

    const { createAuthedClient } = await import("@/lib/supabase/server");
    const sb = await createAuthedClient();
    const { data } = await sb.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

/** 66: veritabanında erisim_kaydet yoksa (panel güncellenmemiş) eski uç; bir kez öğrenilir */
let erisimYok = false;

async function yaz(sir: string, ip: string, bilgi: GuvenlikBilgisi, hesap: string | null): Promise<void> {
  const ortak = {
    p_gizli: sir, p_ip: ip, p_oturum: bilgi.oturum, p_yol: bilgi.yol, p_tur: bilgi.tur, p_ulke: bilgi.ulke,
    p_tarayici: bilgi.tarayici, p_isletim: bilgi.isletim, p_ua: bilgi.ua, p_user_id: hesap,
  };
  let { data, error } = erisimYok
    ? await db().rpc("trafik_kaydet", { ...ortak, p_durum: 200 })
    : await db().rpc("erisim_kaydet", { ...ortak, p_cihaz: bilgi.cihaz, p_kaynak: bilgi.kaynak });
  if (!erisimYok && error && (error.code === "PGRST202" || error.code === "42883")) {
    erisimYok = true;
    ({ data, error } = await db().rpc("trafik_kaydet", { ...ortak, p_durum: 200 }));
  }

  /*
   * ⚠ 'yetkisiz' SESSİZ GEÇİLMİYOR.
   * Yanlış sır, sistemin çalıştığını sanırken hiç çalışmaması
   * demek — en sinsi arıza biçimi. Günlüğe açık yazılıyor.
   */
  if (error) {
    console.error("[izle] guvenlik kaydi yazilamadi:", error.code ?? "", error.message);
  } else if (data === "yetkisiz") {
    console.error(
      "[izle] Olay anahtari yanlis — otomatik engelleme CALISMIYOR. " +
      "Site panelden en gec bir dakikada guncel anahtari alir; surerse Ayarlar > Altyapi'da baglantiyi denetleyin.",
    );
  }
}

/** 66: nabız — cihazın son görülmesi ve bulunduğu sayfa (olay anahtarıyla; anahtar yoksa sessiz geçer) */
async function nabiz(cihaz: string, yol: string): Promise<boolean> {
  const sir = olayAnahtari("trafik");
  if (!sir || erisimYok) return false;
  try {
    const { data, error } = await db().rpc("erisim_nabiz", { p_gizli: sir, p_cihaz: cihaz, p_yol: yol });
    if (error) {
      if (error.code === "PGRST202" || error.code === "42883") erisimYok = true;
      return false;
    }
    return data === true;
  } catch {
    return false;
  }
}

/** Gelen değer UUID biçiminde mi */
function uuidMu(v: unknown): boolean {
  return typeof v === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

export async function POST(req: NextRequest) {
  /*
   * ⚠ HIZ SINIRI.
   * Dakikada 90: bir okur hızlı gezinirken sayfa başına iki
   * istek gönderiyor (onay + süre), 60 dar kalıyordu.
   */
  const bekle = hizSiniri("izle", istekKimligi(req), 90, 60000);
  if (bekle !== null) return asiriIstekYaniti(bekle);

  try {
    return await isle(req);
  } catch (e) {
    /*
     * Ziyaret kaydı SİTEYİ ETKİLEMEMELİ. Ayar eksikse ya da
     * veritabanı ulaşılamazsa hata loglanıyor ama okur hiçbir
     * şey fark etmiyor.
     */
    console.error("[izle] hata:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}

async function isle(req: NextRequest) {
  /*
   * ⚠ İKİNCİ SAVUNMA HATTI.
   * Kendini bot diye tanıtanlar zaten oturum çerezi almıyor
   * (middleware kurmuyor), yani buraya ulaşsalar bile kayıt
   * açılmıyor. Ama o koruma DOLAYLI: biri ileride çerez
   * kuralını gevşetirse burası sessizce açılırdı.
   *
   * Asıl süzgeç yine de bu değil — bu uca ulaşmak JavaScript
   * çalıştırmayı gerektiriyor ve tarama botları çalıştırmıyor.
   */
  let g: Record<string, unknown>;
  try {
    /*
     * `sendBeacon` gövdeyi metin olarak gönderiyor; JSON
     * ayrıştırma burada yapılıyor.
     */
    g = JSON.parse(await govdeMetni(req, 16 * 1024)) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  /*
   * 74: UYGULAMA İSTEĞİ TANITICIYLA ELENMEZ. Android uygulamasının ağ katmanı (okhttp) tanıtıcı süzgecinde "betik
   * istemcisi" sayılıyordu: Android'den hiçbir gezinme Erişim'e yazılmıyordu. Uygulama isteği gövdesindeki kurulum
   * kimliği ve platformla tanınır (aşağıda denetleniyor); tanıtıcı süzgeci yalnız tarayıcı ziyaretleri için.
   */
  const uygulamaIstegi = (g.kind === "uygulama" || g.kind === "uygulama_nabiz") && (g.kaynak === "ios" || g.kaynak === "android");
  if (!uygulamaIstegi && botMu(req.headers.get("user-agent") ?? "")) {
    return NextResponse.json({ ok: true, bot: true });
  }

  const yol = String(g.path ?? "").slice(0, 300);
  if (!yol || !yol.startsWith("/")) {
    return NextResponse.json({ ok: false, error: "gecersiz yol" });
  }

  /*
   * 66 — UYGULAMA (iOS, Android): okurun uygulamadaki gezinmesi panel › Erişim'e. İstatistiği uygulama kendisi yazıyor
   * (izle_onay); burası yalnız güvenlik ve erişim kaydı (IP bu istekte). Kimlik uygulamanın kurulum kimliği.
   */
  if (g.kind === "uygulama" || g.kind === "uygulama_nabiz") {
    const cihaz = cihazKimligiMi(g.cihaz) ? g.cihaz : null;
    const kaynak = g.kaynak === "ios" || g.kaynak === "android" ? g.kaynak : null;
    if (!cihaz || !kaynak) return NextResponse.json({ ok: false, error: "gecersiz cihaz" });
    if (g.kind === "uygulama_nabiz") return NextResponse.json({ ok: await nabiz(cihaz, yol) });
    await guvenlikKaydi(req, {
      oturum: "app:" + cihaz, yol, tur: sayfaTuru(yol), ulke: ulke(req), tarayici: "Uygulama",
      isletim: kaynak === "ios" ? "iOS" : "Android", ua: req.headers.get("user-agent") ?? "", cihaz, kaynak,
    });
    return NextResponse.json({ ok: true });
  }

  const oturum = req.cookies.get(OTURUM_CEREZ)?.value;
  if (!oturum) {
    /*
     * Çerez yoksa oturum da yok. Hata değil: çerezleri kapalı
     * bir okur ya da doğrudan çağrılmış bir uç.
     */
    return NextResponse.json({ ok: true, atlandi: "oturum-yok" });
  }
  const cihazCerez = req.cookies.get(CIHAZ_CEREZ)?.value;
  const cihaz = cihazKimligiMi(cihazCerez) ? cihazCerez : null;

  /* 66: nabız — sayfa açık (panel › Erişim "şu an sitede"); ziyaret sayılmaz */
  if (g.kind === "nabiz") {
    return NextResponse.json({ ok: cihaz ? await nabiz(cihaz, yol) : false });
  }

  /* ---- Süre: var olan satıra yazılıyor, yeni kayıt açmıyor ---- */
  if (g.kind === "sure") {
    const sn = Number(g.seconds);
    if (!Number.isFinite(sn) || sn < 0) {
      return NextResponse.json({ ok: false, error: "gecersiz sure" });
    }
    const { error } = await db().rpc("izle_onay", {
      p: { path: yol, session: oturum, seconds: Math.round(sn), sadece_guncelle: true },
    });
    if (error) console.error("[izle] süre yazılamadı:", error.message);
    return NextResponse.json({ ok: !error });
  }

  /* ---- Ziyaret ---- */
  const ua = req.headers.get("user-agent") ?? "";

  /*
   * Yönlendiren istemciden geliyor (`document.referrer`).
   * İstek başlığındaki `Referer` burada sayfanın KENDİSİ olur
   * — dış kaynağı göstermez.
   */
  const refHost = alanAdi(typeof g.referrer === "string" ? g.referrer : null);
  const disKaynak = refHost && !kendiAlanMi(refHost, kendiAdlar(req)) ? refHost : null;
  /* YAMA 307: anlık bildirimden açılan ilk sayfa (servis çalışanı ?kb_giris=bildirim ekler) */
  const kaynak = g.giris === "bildirim" ? "bildirim" : disKaynak;

  const p = String(g.platform ?? "");
  const en = Number(g.screen_w);
  const tur = sayfaTuru(yol);
  const tr = tarayici(ua);
  const os = isletim(ua);
  const ul = ulke(req);

  /*
   * ⚠ İKİ ÇAĞRI PARALEL.
   * Sıralı çalıştırıldığında yanıt süresi iki gidiş-dönüşün
   * toplamı oluyordu. İkisi birbirine bağlı değil: istatistik
   * kaydı güvenlik kararını, güvenlik kararı istatistiği
   * beklemiyor.
   */
  const guvenlik = guvenlikKaydi(req, {
    oturum, yol, tur, ulke: ul, tarayici: tr, isletim: os, ua, cihaz, kaynak: "web",
  });

  const istatistik = db().rpc("izle_onay", {
    p: {
      path: yol,
      session: oturum,
      type: tur,
      /*
       * ⚠ HABER KİMLİĞİ.
       * `page_views.ref_id` bu alandan doluyor; o olmadan
       * hangi haberin okunduğu bilinemiyor ve "en çok okunan"
       * listeleri boş kalıyor. Biçim doğrulanıyor: uydurma bir
       * değer sorguyu bozmasın.
       */
      ref_id: uuidMu(g.ref_id) ? String(g.ref_id) : null,
      locale: String(g.locale ?? "tr").slice(0, 5),
      referrer: kaynak,
      /*
       * ┌─ KAYNAK ≠ `platform` ⚠️ ──────────────────────────┐
       * │ `platform` cihaz BİÇİMİ (mobile | tablet |         │
       * │ desktop). Telefon tarayıcısından okuyan biri       │
       * │ `mobile` ama WEB okuru.                             │
       * │                                                      │
       * │ `kaynak` okumanın NEREDEN geldiği: web mi,          │
       * │ uygulama mı. Haber sayacı ikisini ayrı tutuyor      │
       * │ (`article_stats.view_web` / `view_app`).            │
       * │                                                      │
       * │ ⚠ Bu dosyadaki `kaynak` DEĞİŞKENİ başka bir şey:   │
       * │   o yönlendiren adres (referrer host). Karıştırma.  │
       * └──────────────────────────────────────────────────────┘
       */
      kaynak: "web",
      platform: (p === "mobile" || p === "tablet" || p === "desktop") ? p : "desktop",
      screen_w: Number.isFinite(en) && en > 0 && en < 20000 ? Math.round(en) : null,
      country: ul,
      il: il(req, ul),
      browser: tr,
      os: os,
    },
  });

  const [{ data, error }] = await Promise.all([istatistik, guvenlik]);

  if (error) {
    /*
     * ⚠ 200 DÖNÜLÜYOR, 500 DEĞİL.
     * Ziyaret kaydı yan bir iş; başarısız olması okuru
     * ilgilendirmiyor. 500 dönersek tarayıcı konsolu kırmızı
     * hatalarla doluyor ve `sendBeacon` yeniden deneyebiliyor.
     *
     * ⚠ SEBEP GİZLENMİYOR: sunucu günlüğüne yazılıyor.
     */
    /*
     * ⚠ HATA METNİ YANITTA YOK.
     * Postgres mesajı tablo, kısıt ve şema adlarını taşıyor;
     * bu uç herkese açık olduğundan saldırgana bedava şema
     * haritası veriyordu. Sebep SUNUCU GÜNLÜĞÜNDE duruyor.
     */
    console.error("[izle] kayit yazilamadi:", error.code ?? "", error.message);
    return NextResponse.json({ ok: false });
  }

  return NextResponse.json({ ok: true, id: data });
}
