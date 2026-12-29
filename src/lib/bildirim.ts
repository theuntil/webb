"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { publicConfig } from "@/lib/config";

/* ══════════════════════════════════════════════════════════════
   TARAYICI BİLDİRİMLERİ — istemci tarafı

   ┌─ İZİN HİÇBİR ZAMAN KENDİLİĞİNDEN İSTENMİYOR ⚠️ ────────────┐
   │ Sayfa açılışında `requestPermission()` çağırmak en kolay   │
   │ yol ama en kötüsü: Chrome ve Firefox kendiliğinden gelen   │
   │ istekleri cezalandırıyor, okur da refleksle "Engelle"      │
   │ diyor. Bir kez engellendiğinde site bir daha SORAMIYOR —   │
   │ okur tarayıcı ayarlarına girmek zorunda. Bu yüzden izin    │
   │ yalnızca okurun tıklamasıyla isteniyor.                     │
   └──────────────────────────────────────────────────────────────┘

   ┌─ iOS'TA ANA EKRANA EKLENMEDEN ÇALIŞMIYOR ⚠️ ───────────────┐
   │ Safari 16.4'ten beri web push var ama YALNIZCA siteyi ana  │
   │ ekrana eklediyseniz. Normal Safari sekmesinde              │
   │ `Notification` nesnesi var, `requestPermission` da var —   │
   │ ama abonelik sessizce başarısız oluyor. Okur "açtım ama    │
   │ bildirim gelmiyor" diyor. Bu yüzden durum ayrıca           │
   │ ölçülüyor ve okura ne yapması gerektiği söyleniyor.        │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type BildirimDurumu =
  /** Tarayıcı hiç desteklemiyor (eski tarayıcı, bazı gömülü tarayıcılar) */
  | "desteklenmiyor"
  /** iOS Safari: siteyi ana ekrana eklemek gerekiyor */
  | "anaekrana-ekle"
  /** Sunucuda VAPID anahtarı yok */
  | "yapilandirilmadi"
  /** Okur daha önce engellemiş; tarayıcı ayarlarından açması gerekiyor */
  | "engellendi"
  /** Hazır ama henüz açılmamış */
  | "kapali"
  /** Açık */
  | "acik";

const SW_YOLU = "/sw.js";

/*
 * ┌─ KENDİLİĞİNDEN EŞİTLEME (yama 276 · bölüm 35) ⚠️ ──────────┐
 * │ Ölçülen hata: "İzin ver"e basınca Chrome kendi penceresini  │
 * │ açmak yerine izni SESSİZCE engelledi (adres çubuğunda       │
 * │ üstü çizili zil). Okur sonra site ayarlarından "İzin ver"   │
 * │ dedi: tarayıcı izinli, ama abonelik hiç alınmadığı için     │
 * │ cihaz sistemimize HİÇ düşmedi. Abonelik yalnız düğmenin     │
 * │ içinde alınıyordu.                                           │
 * │                                                              │
 * │ Aynı kopukluğun başka yolları: başka sekmeden izin vermek,  │
 * │ sunucuda silinmiş / pasife düşmüş kayıt, tarayıcının        │
 * │ aboneliği kendiliğinden yenilemesi, sonradan engellenen     │
 * │ izin (ölü kayıt sunucuda kalıyordu).                         │
 * │                                                              │
 * │ Artık izin VERİLMİŞSE abonelik ve kayıt kendiliğinden       │
 * │ tamamlanıyor: açılışta, izin değişince, sekme öne gelince. │
 * │ İzin İSTENMİYOR — yalnız verilmiş izin kullanılıyor.         │
 * │ ⚠ Okur menüden kapattıysa ("kapalı" işareti) dokunulmuyor.  │
 * └──────────────────────────────────────────────────────────────┘
 */
const KAPALI_ANAHTAR = "kb-bildirim-kapali";
const SENK_ANAHTAR = "kb-bildirim-senk";
/** Kayıt bu kadar eskiyse yeniden yazılıyor: son görülme, pasife düşmüşse diriltme */
const SENK_ARALIK_MS = 12 * 3_600_000;
/** Durum değişince menüdeki anahtar ve davet tazelensin */
export const DURUM_OLAYI = "kb-bildirim-durum";

/* u: abonelik adresi · t: son yazım · s: o an yazılan şehir (okur şehir değiştirince yeniden yazılsın) */
type Senk = { u: string; t: number; s?: string | null };

function yerelOku(anahtar: string): string | null {
  try { return localStorage.getItem(anahtar); } catch { return null; }
}
function yerelYaz(anahtar: string, deger: string | null): void {
  try {
    if (deger === null) localStorage.removeItem(anahtar);
    else localStorage.setItem(anahtar, deger);
  } catch { /* gizli sekme: kalıcı olmuyor, sorun değil */ }
}
function senkOku(): Senk | null {
  try {
    const s = JSON.parse(yerelOku(SENK_ANAHTAR) || "null") as Partial<Senk> | null;
    return s && typeof s.u === "string" && typeof s.t === "number"
      ? { u: s.u, t: s.t, s: typeof s.s === "string" ? s.s : null }
      : null;
  } catch { return null; }
}
function durumYayinla(): void {
  try { window.dispatchEvent(new Event(DURUM_OLAYI)); } catch { /* yoksay */ }
}

/** Okur bildirimleri menüden kapattı mı (kendiliğinden açılmasın) */
export function okurKapatti(): boolean {
  return yerelOku(KAPALI_ANAHTAR) === "1";
}

export function iosMu(): boolean {
  if (typeof navigator === "undefined") return false;
  /*
   * ⚠ `navigator.platform` iPad'DE "MacIntel" DÖNÜYOR.
   *   iPadOS kendini masaüstü Safari gibi tanıtıyor. Dokunma
   *   noktası sayısı ayrımı yapan tek güvenilir işaret.
   */
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function anaEkrandaMi(): boolean {
  if (typeof window === "undefined") return false;
  const n = navigator as Navigator & { standalone?: boolean };
  return n.standalone === true
    || window.matchMedia("(display-mode: standalone)").matches;
}

/** Tarayıcı ve sunucu bu özelliği taşıyor mu */
export function bildirimDestegi(): BildirimDurumu | null {
  if (typeof window === "undefined") return null;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)
      || !("Notification" in window)) {
    /* iOS'ta sebep farklı: destek var ama ana ekrana eklenmemiş */
    return iosMu() && !anaEkrandaMi() ? "anaekrana-ekle" : "desteklenmiyor";
  }
  if (iosMu() && !anaEkrandaMi()) return "anaekrana-ekle";
  if (!publicConfig().vapidPublicKey) return "yapilandirilmadi";
  if (Notification.permission === "denied") return "engellendi";
  return null;
}

/** Şu anki durum — mevcut aboneliğe de bakıyor */
export async function bildirimDurumu(): Promise<BildirimDurumu> {
  const engel = bildirimDestegi();
  if (engel) return engel;
  try {
    const kayit = await navigator.serviceWorker.getRegistration(SW_YOLU);
    const abone = await kayit?.pushManager.getSubscription();
    return abone ? "acik" : "kapali";
  } catch {
    return "kapali";
  }
}

/*
 * ⚠ DÖNÜŞ TİPİ `Uint8Array<ArrayBuffer>`.
 *   Düz `Uint8Array` yazdığımda TypeScript
 *   `applicationServerKey` alanına atamayı reddetti:
 *   varsayılan `ArrayBufferLike`, `SharedArrayBuffer`i de
 *   kapsıyor ve DOM tipi onu kabul etmiyor. Tamponu açıkça
 *   `ArrayBuffer` olarak üretmek hem derleyiciyi hem de
 *   gerçeği doğru anlatıyor.
 */
function b64ToU8(b64: string): Uint8Array<ArrayBuffer> {
  const pay = "=".repeat((4 - (b64.length % 4)) % 4);
  const ham = atob((b64 + pay).replace(/-/g, "+").replace(/_/g, "/"));
  const u8 = new Uint8Array(new ArrayBuffer(ham.length));
  for (let i = 0; i < ham.length; i++) u8[i] = ham.charCodeAt(i);
  return u8;
}

/**
 * yama 287: aboneliğin kurulduğu anahtar istenenle aynı mı.
 * Tarayıcı anahtarı söylemiyorsa (null) aynı sayılır: gereksiz yere
 * abonelik bozulmasın.
 */
function anahtarAyni(var_: ArrayBuffer | null, istenen: string): boolean {
  if (!var_) return true;
  try {
    const a = new Uint8Array(var_);
    const b = b64ToU8(istenen);
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  } catch {
    return true;
  }
}

async function isciKaydet(): Promise<ServiceWorkerRegistration> {
  const kayit = await navigator.serviceWorker.register(SW_YOLU, { scope: "/" });
  /*
   * ⚠ `ready` BEKLENMEZSE ABONELİK PATLIYOR.
   *   Kayıt sözü, işçi daha "installing" durumundayken
   *   dönüyor; o anda `pushManager.subscribe` çağırmak
   *   "no active service worker" veriyor.
   */
  await navigator.serviceWorker.ready;
  return kayit;
}

/* ══════════════════════════════════════════════════════════════
   BAŞARISIZLIK SEBEBİ — METİN DEĞİL KOD

   ┌─ NEDEN KOD (yönergenin 2. yolu) ⚠️ ────────────────────────┐
   │ `AcmaSonucu.sebep` eskiden Türkçe bir cümleydi ve          │
   │ `BildirimSwitch.tsx` onu olduğu gibi ekrana basıyordu.     │
   │                                                              │
   │ Burası `"use client"` ama React BİLEŞENİ değil — düz bir   │
   │ modül. `useSozluk()` yalnızca bileşen içinde çalışıyor,    │
   │ yani bu dosya sözlüğe erişemiyor.                           │
   │                                                              │
   │ Yönergenin 1. yolu (sözlüğü parametre geçirmek) burada     │
   │ daha kırılgan: `bildirimAc`ın çağıranı `BildirimSwitch` ve │
   │ o bileşen şu an sözlüğü HİÇ almıyor. Sözlüğü buraya        │
   │ taşımak için önce oraya `useSozluk()` eklemek gerekirdi —  │
   │ yani çeviri, metni gösteren yerde yapılacaksa parametreyi  │
   │ aşağı indirmenin bir faydası yok.                           │
   │                                                              │
   │ ⚠ HAM HATA METNİ ARTIK OKURA GİTMİYOR. Eskiden Supabase'in │
   │   ve tarayıcı istisnalarının İngilizce mesajı `sebep`      │
   │   alanına konup gösteriliyordu. Şimdi günlüğe yazılıyor,   │
   │   okur anlamını bildiği bir cümle görüyor.                  │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type BildirimSebep =
  /** Servis işçisi kaydedilemedi */
  | "sw-kayit"
  /** Okur izni reddetti; tarayıcı ayarlarından açması gerekiyor */
  | "engellendi"
  /** Tarayıcı aboneliği veremedi */
  | "abonelik"
  /** Tarayıcının push servisi kapalı (Brave'de varsayılan) */
  | "push-servisi"
  /** Abonelik sunucuya yazılamadı */
  | "sunucu";

export interface AcmaSonucu {
  ok: boolean;
  durum: BildirimDurumu;
  /**
   * Okura gösterilecek sebebin KODU (yalnızca ok=false iken).
   * Cümleye çevirme işi gösteren bileşene ait.
   */
  sebepKodu?: BildirimSebep;
  /**
   * İzin penceresi cevapsız döndü ve bu ÇOK ÇABUK oldu: tarayıcı
   * pencereyi hiç göstermeden sessizce engelledi (Chrome'un "sessiz
   * izin" kipi, adres çubuğunda üstü çizili zil). Okura nereden
   * açacağı söylenmeli; izin sonradan verilince kayıt kendiliğinden
   * tamamlanıyor (`bildirimEsitle`).
   */
  sessizEngel?: boolean;
}

/** Bundan kısa sürede "default" dönen izin isteği insan eliyle kapatılmış olamaz */
const SESSIZ_ENGEL_MS = 900;

/**
 * Bildirimleri açar. YALNIZCA kullanıcı tıklamasıyla çağrılmalı.
 *
 * `sehir` ve `dil`, panelden şehir/dil hedefli bildirim
 * gönderilebilsin diye kaydediliyor.
 */
export async function bildirimAc(
  opt: { sehir?: string | null; dil?: string; konular?: string[] } = {},
): Promise<AcmaSonucu> {
  const engel = bildirimDestegi();
  if (engel) return { ok: false, durum: engel };

  const c = publicConfig();

  /*
   * ⚠ İZİN İSTEĞİ İLK İŞ — HİÇBİR `await`TEN ÖNCE.
   *   `subscribe()` izin yokken de izin penceresi açıyor ama
   *   okur "Daha sonra" dediğinde söz hiç çözülmüyor: düğme
   *   sonsuza kadar "Açılıyor…" kalıyordu. Bu yüzden izin ayrı
   *   isteniyor.
   *
   *   Eskiden servis işçisi kaydı BEKLENDİKTEN sonra soruluyordu.
   *   Safari ve Firefox izni yalnızca tıklamanın hemen içinde
   *   soruyor; ilk ziyarette işçinin kurulumu bir saniyeyi
   *   aşınca tıklamanın "kullanıcı hareketi" sayılması bitiyor
   *   ve pencere hiç açılmadan "default" dönüyordu. İstek artık
   *   tıklamayla aynı anda başlıyor, işçi paralel kuruluyor.
   */
  const izinBas = performance.now();
  const izinSozu: Promise<NotificationPermission> =
    Notification.permission !== "default"
      ? Promise.resolve(Notification.permission)
      : new Promise<NotificationPermission>((coz) => {
        try {
          /* Eski Safari geri çağırma, yenileri söz kullanıyor: ikisi de karşılanıyor */
          const p = Notification.requestPermission(coz);
          if (p && typeof p.then === "function") p.then(coz, () => coz("default"));
        } catch {
          coz("default");
        }
      });
  /* Sözün ÇÖZÜLDÜĞÜ an: işçi kurulumu beklenirken geçen süre sayılmasın */
  let izinBitti = izinBas;
  void izinSozu.then(() => { izinBitti = performance.now(); });

  let kayit: ServiceWorkerRegistration;
  try {
    kayit = await isciKaydet();
  } catch (e) {
    /* Ham mesaj günlükte kalıyor; okura kod üzerinden cümle gidiyor */
    console.warn("[bildirim] servis işçisi kaydedilemedi:", e);
    return { ok: false, durum: "desteklenmiyor", sebepKodu: "sw-kayit" };
  }

  const izin = await izinSozu;
  if (izin !== "granted") {
    return {
      ok: false,
      durum: izin === "denied" ? "engellendi" : "kapali",
      sebepKodu: izin === "denied" ? "engellendi" : undefined,
      sessizEngel: izin === "default" && izinBitti - izinBas < SESSIZ_ENGEL_MS,
    };
  }

  let abone: PushSubscription;
  try {
    const varolan = await kayit.pushManager.getSubscription();
    abone = varolan ?? await kayit.pushManager.subscribe({
      /*
       * ⚠ `userVisibleOnly` ZORUNLU VE TRUE OLMAK ZORUNDA.
       *   Chrome sessiz push'u hiç desteklemiyor; false
       *   verildiğinde abonelik reddediliyor.
       */
      userVisibleOnly: true,
      applicationServerKey: b64ToU8(c.vapidPublicKey),
    });
  } catch (e) {
    console.warn("[bildirim] abonelik alınamadı:", e);
    /*
     * ⚠ BRAVE PUSH SERVİSİNİ VARSAYILAN OLARAK KAPALI GETİRİYOR.
     *   İzin veriliyor ama abonelik "push service" hatasıyla düşüyor;
     *   okura genel "olmadı" yerine hangi ayarı açacağı söyleniyor.
     */
    const ad = (e as { name?: string } | null)?.name ?? "";
    const mesaj = String((e as { message?: string } | null)?.message ?? "");
    const brave = Boolean((navigator as Navigator & { brave?: unknown }).brave);
    const servis = brave || (ad === "AbortError" && /push service/i.test(mesaj));
    return { ok: false, durum: "kapali", sebepKodu: servis ? "push-servisi" : "abonelik" };
  }

  const yazildi = await sunucuyaYaz(abone, opt);
  if (!yazildi) {
    /*
     * ⚠ SUNUCUYA YAZILAMADIYSA ABONELİK GERİ ALINIYOR.
     *   Tarayıcıda abonelik açık, veritabanında kayıt yok:
     *   arayüz "açık" gösterir, bildirim hiç gelmez ve okur
     *   düğmeyi kapatıp açmayı denediğinde `getSubscription`
     *   var olan aboneliği döndürdüğü için kayıt bir daha
     *   hiç denenmez. Sessiz ve kalıcı bir kopukluk.
     */
    try { await abone.unsubscribe(); } catch { /* yoksay */ }
    return { ok: false, durum: "kapali", sebepKodu: "sunucu" };
  }

  /* Okur açıkça açtı: "kapattı" işareti kalkıyor */
  yerelYaz(KAPALI_ANAHTAR, null);
  await hesapAnlikAc();
  isciyeAyar(kayit, opt.dil);
  durumYayinla();
  return { ok: true, durum: "acik" };
}

/**
 * 44 — OKUR BİLDİRİMİ AÇTIYSA HESABIN ANLIK ANAHTARI DA AÇILIR.
 *   Hesabın "anlık bildirim" anahtarı kapalıyken bu cihaz abone olsa da
 *   hiçbir bildirim gelmiyordu (sunucu hesabı kapalı olanın cihazlarını
 *   atlıyor). Menüdeki anahtar, davet ve hesap paneli hep `bildirimAc`
 *   üzerinden geçtiği için düzeltme tek yerde. Yalnız açık eylemde
 *   çalışır; kendiliğinden eşitleme (sunucuyaYaz) hesaba dokunmaz.
 *   Oturum yoksa (misafir okur) hiçbir istek gitmez.
 */
async function hesapAnlikAc(): Promise<void> {
  try {
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getSession();
    if (!data.session) return;
    const { error } = await sb.rpc("bildirim_tercih_kaydet", { p: { push_acik: true } });
    /* Ham mesaj yalnız günlükte; cihaz aboneliği yine de geçerli */
    if (error) console.warn("[bildirim] hesabın anlık bildirim anahtarı açılamadı:", error.message);
  } catch {
    /* yoksay */
  }
}

/** Aboneliği sunucuya yazar (kayıt yoksa açar, varsa tazeler) */
async function sunucuyaYaz(
  abone: PushSubscription,
  opt: { sehir?: string | null; dil?: string; konular?: string[] },
): Promise<boolean> {
  const j = abone.toJSON();
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return false;
  const sb = supabaseBrowser();
  const { error } = await sb.rpc("bildirim_cihaz_kaydet", {
    p: {
      jeton: j.endpoint,
      saglayici: "webpush",
      platform: "web",
      p256dh: j.keys.p256dh,
      auth: j.keys.auth,
      locale: opt.dil ?? document.documentElement.lang ?? "tr",
      sehir: opt.sehir ?? null,
      ua: navigator.userAgent,
      /*
       * ⚠ KONU YALNIZCA VERİLDİYSE GİDİYOR.
       *   Veritabanı `konular` alanını yalnızca dizi geldiğinde
       *   değiştiriyor. Menüdeki anahtar ve kendiliğinden eşitleme
       *   konu göndermiyor; okurun davetten seçtiği şehir böylece
       *   silinmiyor. Genel son dakika zaten herkese gidiyor.
       */
      ...(opt.konular && opt.konular.length ? { konular: opt.konular.slice(0, 5) } : {}),
    },
  });
  if (error) {
    /*
     * ⚠ SUPABASE MESAJI OKURA GÖSTERİLMİYOR. İngilizce döner ve
     *   şema/tablo adı içerebiliyor; günlüğe yazılıyor.
     */
    console.warn("[bildirim] cihaz kaydedilemedi:", error.message);
    return false;
  }
  /* Şehir verilmediyse sunucu eskisini korudu: bilinen son şehir aynen kalıyor */
  const once = senkOku();
  const sehir = opt.sehir ?? (once?.u === j.endpoint ? once.s ?? null : null);
  yerelYaz(SENK_ANAHTAR, JSON.stringify({ u: j.endpoint, t: Date.now(), s: sehir } satisfies Senk));
  return true;
}

/*
 * Servis işçisine ayarları ver: abonelik kendiliğinden
 * yenilendiğinde yeni adresi sunucuya yazabilsin.
 * ⚠ `controller` ilk ziyarette boş (işçi sayfayı henüz
 *   denetlemiyor); o zaman doğrudan etkin işçiye gidiyor.
 */
function isciyeAyar(kayit: ServiceWorkerRegistration | undefined, dil?: string): void {
  const c = publicConfig();
  try {
    const isci = navigator.serviceWorker.controller ?? kayit?.active ?? null;
    isci?.postMessage({
      tip: "kb-ayar",
      ayar: {
        url: c.supabaseUrl,
        anahtar: c.supabaseAnonKey,
        vapid: c.vapidPublicKey,
        dil: dil ?? document.documentElement.lang ?? "tr",
      },
    });
  } catch { /* kritik değil */ }
}

export type EsitlemeSonucu = "acik" | "atlandi" | "hata";

/**
 * İzin VERİLMİŞSE aboneliği ve sunucu kaydını tamamlar; izin istemez.
 * Açılışta, izin değişince ve sekme öne gelince çağrılıyor.
 * `zorla`: aralık dolmamış olsa da sunucuya yaz (izin az önce verildi).
 */
export async function bildirimEsitle(
  opt: { sehir?: string | null; dil?: string; zorla?: boolean } = {},
): Promise<EsitlemeSonucu> {
  if (bildirimDestegi() === "engellendi") {
    /*
     * İzin sonradan engellendi: tarayıcı aboneliği düşürdü, sunucuda
     * ölü kayıt kaldı. Bildiğimiz son adres sunucudan ayrılıyor.
     */
    const s = senkOku();
    if (s) {
      try { await supabaseBrowser().rpc("bildirim_cihaz_ayir", { p_jeton: s.u }); } catch { /* yoksay */ }
      yerelYaz(SENK_ANAHTAR, null);
      durumYayinla();
    }
    return "atlandi";
  }
  if (bildirimDestegi() !== null) return "atlandi";
  if (Notification.permission !== "granted" || okurKapatti()) return "atlandi";

  try {
    const kayit = (await navigator.serviceWorker.getRegistration(SW_YOLU)) ?? (await isciKaydet());
    await navigator.serviceWorker.ready;
    let abone = await kayit.pushManager.getSubscription();
    let yeni = false;
    /*
     * ⚠ yama 287: ANAHTAR DEĞİŞTİYSE ESKİ ABONELİK İŞE YARAMAZ.
     *   Web Push anahtarı panelden yenilenebiliyor (ya da ortamdan
     *   panele taşınırken yeni çift üretilmiş olabilir). Eski anahtarla
     *   kurulmuş abonelik yeni anahtarla imzalanan bildirimi almaz
     *   (push servisi 403 veriyor). Tarayıcı aboneliğin anahtarını
     *   söylüyorsa ve farklıysa abonelik yenileniyor; eski adres
     *   sunucudan ayrılıyor. Söylemiyorsa (eski tarayıcı) dokunulmuyor.
     */
    const istenen = publicConfig().vapidPublicKey;
    if (abone && istenen && !anahtarAyni(abone.options?.applicationServerKey ?? null, istenen)) {
      const eski = abone.endpoint;
      try { await abone.unsubscribe(); } catch { /* yoksay */ }
      try { await supabaseBrowser().rpc("bildirim_cihaz_ayir", { p_jeton: eski }); } catch { /* yoksay */ }
      abone = null;
    }
    if (!abone) {
      abone = await kayit.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64ToU8(publicConfig().vapidPublicKey),
      });
      yeni = true;
    }
    const s = senkOku();
    if (!yeni && !opt.zorla && s && s.u === abone.endpoint && Date.now() - s.t < SENK_ARALIK_MS
        && (!opt.sehir || s.s === opt.sehir)) {
      return "acik";
    }
    const ok = await sunucuyaYaz(abone, { sehir: opt.sehir, dil: opt.dil });
    if (!ok) return "hata";
    isciyeAyar(kayit, opt.dil);
    if (yeni || s?.u !== abone.endpoint) durumYayinla();
    return "acik";
  } catch (e) {
    console.warn("[bildirim] eşitlenemedi:", e);
    return "hata";
  }
}

/**
 * İzin değişince haber verir. Chrome ve Firefox `permissions`
 * olayını veriyor; Safari'de olay yok — sekme öne gelince yoklanıyor
 * (okur ayarlardan dönünce tam o an).
 */
export function izinDegisinceIzle(cb: (izin: NotificationPermission) => void): () => void {
  if (typeof window === "undefined" || !("Notification" in window)) return () => {};
  let son = Notification.permission;
  let durum: PermissionStatus | null = null;
  let bitti = false;
  const bak = () => {
    const simdi = Notification.permission;
    if (simdi !== son) { son = simdi; cb(simdi); }
  };
  try {
    void navigator.permissions?.query({ name: "notifications" as PermissionName })
      .then((s) => {
        if (bitti) return;
        durum = s;
        s.addEventListener("change", bak);
      })
      .catch(() => { /* bu tarayıcıda sorgu yok: yoklama yeter */ });
  } catch { /* yoksay */ }
  const gor = () => { if (document.visibilityState === "visible") bak(); };
  document.addEventListener("visibilitychange", gor);
  window.addEventListener("focus", gor);
  return () => {
    bitti = true;
    durum?.removeEventListener("change", bak);
    document.removeEventListener("visibilitychange", gor);
    window.removeEventListener("focus", gor);
  };
}

/** Bildirimleri kapatır */
export async function bildirimKapat(): Promise<boolean> {
  /*
   * ⚠ "KAPATTI" İŞARETİ İLK İŞ. Tarayıcı izni açık kalıyor;
   *   işaret olmasa kendiliğinden eşitleme bir sonraki sayfada
   *   aboneliği geri açardı.
   */
  yerelYaz(KAPALI_ANAHTAR, "1");
  yerelYaz(SENK_ANAHTAR, null);
  durumYayinla();
  try {
    const kayit = await navigator.serviceWorker.getRegistration(SW_YOLU);
    const abone = await kayit?.pushManager.getSubscription();
    if (!abone) return true;

    /*
     * ⚠ SUNUCU ÖNCE, TARAYICI SONRA.
     *   Önce `unsubscribe()` çağırdığımda adres elimde
     *   kalmıyordu ve sunucudaki kaydı silemiyordum: cihaz
     *   veritabanında açık görünmeye devam ediyor, gönderim
     *   her turda ölü bir adrese gidiyordu.
     */
    const adres = abone.endpoint;
    const sb = supabaseBrowser();
    await sb.rpc("bildirim_cihaz_ayir", { p_jeton: adres });
    await abone.unsubscribe();
    return true;
  } catch {
    return false;
  }
}
