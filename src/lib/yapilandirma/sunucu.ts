/**
 * WEB SİTESİNİN YÖNETİME BAĞLANTISI (30m · yalnız sunucu)
 *
 *   /app/veri/baglanti.json   { id, sir }  — panelden alınan kodla eşleşince yazılır
 *   /app/veri/paket.json      son sağlam ayar paketi (yönetim kapalıyken site açılsın)
 *   /app/veri/iptal           bağlantı panelden kesildi (kurulum ekranı bunu söyler)
 *
 * ┌─ AKIŞ ⚠️ ────────────────────────────────────────────────────────────┐
 * │ 1. Açılışta (instrumentation) bağlantı ve son paket diskten okunur.  │
 * │ 2. Bağlıysa paket dakikada bir kimlik API'sinden alınır              │
 * │    (http://kuzeybati-kimlik:8081/web/v1/yapilandirma, iç ağ).        │
 * │ 3. Bağlı değilse ve eski ortamda MAIL_API_KEY duruyorsa site kodsuz  │
 * │    bağlanır (yükseltmede ek adım yok) ve eski ortamdaki skor/eczane │
 * │    anahtarlarını panele (yalnız boş yerlere) taşır.                 │
 * │ 4. Hiçbiri yoksa kurulum ekranı: yönetici panelden kod alıp girer.   │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * ┌─ GÜVENLİK ⚠️ ────────────────────────────────────────────────────────┐
 * │ • Sır sitede üretiliyor; yönetime eşleşmede yalnız SHA-256 özeti     │
 * │   gidiyor. Dosyalar 0600, dizin 0700 (konteyner kullanıcısı: node). │
 * │ • Yönetim adresi kurulum ekranından DEĞİŞTİRİLEMEZ: yalnız iç ağ    │
 * │   takma adı (ya da isteğe bağlı YONETIM_ADRESI). Aksi hâlde kurulum │
 * │   kipindeki bir siteyi yabancı bir sunucuya bağlayıp okurlara sahte │
 * │   içerik sunmak mümkün olurdu.                                       │
 * │ • Panel bağlantıyı keserse (art arda 401, en az 2 dk) site kurulum  │
 * │   ekranına döner ve diskteki paketi (anahtarlar) siler. Geçici      │
 * │   hata (503, ağ) paketi silmez; son sağlam paketle devam edilir.    │
 * └──────────────────────────────────────────────────────────────────────┘
 */
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { paketDogrula, genelDegisti, webDurumu, type WebPaketi } from "./paket";

export const WEB_SURUM = "web-30m";
const YENILEME_MS = 60_000;
const HATA_YENILEME_MS = 15_000;
const RED_YENILEME_MS = 30_000;
const RED_SAYISI = 3;
const RED_SURESI_MS = 120_000;

/* ── yollar ve adresler ─────────────────────────────────────────── */

export function veriDizini(): string {
  return process.env.VERI_DIZIN || "/app/veri";
}
const yol = (ad: string) => path.join(veriDizini(), ad);

/**
 * Yönetim (kimlik API'si) adresi. Kurulum ekranından değiştirilemez.
 * Öncelik: YONETIM_ADRESI (çok sunuculu kurulum) › eski MAIL_API_URL › iç ağ takma adı.
 */
export function yonetimAdresi(): string {
  for (const ham of [process.env.YONETIM_ADRESI, process.env.MAIL_API_URL]) {
    const s = (ham ?? "").trim().replace(/\/+$/, "");
    if (/^https?:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?$/.test(s)) return s;
  }
  return "http://kuzeybati-kimlik:8081";
}

/* ── dosyalar ───────────────────────────────────────────────────── */

interface Baglanti {
  surum: 1;
  id: string;
  sir: string;
  olusturuldu: string;
  yontem: "kod" | "eski_anahtar";
  /** eski ortamdaki değerler panele taşındı (bir kez) */
  tasindi?: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SIR = /^[A-Za-z0-9_-]{43}$/;

function jsonOku(ad: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(yol(ad), "utf8"));
  } catch {
    return null;
  }
}

/** Atomik yazma: geçici dosya + fsync + yeniden adlandırma; 0600 */
function guvenliYaz(ad: string, icerik: string): void {
  const dizin = veriDizini();
  fs.mkdirSync(dizin, { recursive: true, mode: 0o700 });
  const gecici = path.join(dizin, `.${ad}.${process.pid}.${randomBytes(4).toString("hex")}`);
  const fd = fs.openSync(gecici, "w", 0o600);
  try {
    fs.writeSync(fd, icerik);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(gecici, yol(ad));
}

function sil(ad: string): void {
  try { fs.unlinkSync(yol(ad)); } catch { /* yok */ }
}

function baglantiOku(): Baglanti | null {
  const b = jsonOku("baglanti.json") as Partial<Baglanti> | null;
  if (!b || b.surum !== 1 || typeof b.id !== "string" || !UUID.test(b.id) || typeof b.sir !== "string" || !SIR.test(b.sir)) return null;
  return {
    surum: 1, id: b.id, sir: b.sir,
    olusturuldu: typeof b.olusturuldu === "string" ? b.olusturuldu : "",
    yontem: b.yontem === "eski_anahtar" ? "eski_anahtar" : "kod",
    tasindi: b.tasindi === true,
  };
}

const iptalVar = () => fs.existsSync(yol("iptal"));

/*
 * ┌─ BÜTÜN DURUM globalThis'TE ⚠️ ─────────────────────────────────────┐
 * │ Next aynı dosyayı farklı katmanlarda (instrumentation, rota,        │
 * │ sunucu bileşeni, middleware) AYRI modül örnekleri olarak yüklüyor:   │
 * │ modül düzeyindeki bir değişken her örnekte ayrı olurdu (iki ayrı    │
 * │ yenileme döngüsü, eşleşmede çağrılmayan önbellek tazeleme). Süreç   │
 * │ başına TEK durum: globalThis.                                         │
 * └────────────────────────────────────────────────────────────────────┘
 */
interface IcDurum {
  red: { sayi: number; ilk: number };
  yenileniyor: Promise<void> | null;
  zamanlayici: ReturnType<typeof setTimeout> | null;
  genelDegisince: (() => void) | null;
  baglanti: { b: Baglanti | null; zaman: number };
}
function ic(): IcDurum {
  const g = globalThis as unknown as Record<string, IcDurum | undefined>;
  let d = g.__KB_WEB_DONGU;
  if (!d) {
    d = { red: { sayi: 0, ilk: 0 }, yenileniyor: null, zamanlayici: null, genelDegisince: null, baglanti: { b: null, zaman: 0 } };
    g.__KB_WEB_DONGU = d;
  }
  return d;
}

/** Posta/kimlik çağrıları için sitenin anahtarı (5 sn önbellek; kesilmişse null) */
export function siteAnahtari(): string | null {
  const simdi = Date.now();
  const o = ic();
  if (simdi - o.baglanti.zaman > 5_000) {
    o.baglanti = { b: iptalVar() ? null : baglantiOku(), zaman: simdi };
  }
  const b = o.baglanti.b;
  return b ? `kbw1.${b.id}.${b.sir}` : null;
}

/** Diskteki durumu belleğe al (açılışta; döngüsüz paketlerde 5 sn'de bir) */
function diskten(): void {
  const d = webDurumu();
  d.sonOkuma = Date.now();
  d.iptal = iptalVar();
  d.bagli = !d.iptal && baglantiOku() !== null;
  if (!d.bagli) { d.paket = null; d.paketZamani = 0; return; }
  try {
    const st = fs.statSync(yol("paket.json"));
    if (d.paket && st.mtimeMs <= d.paketZamani) return;
    const p = paketDogrula(jsonOku("paket.json"));
    if (p) { d.paket = p; d.paketZamani = st.mtimeMs; }
  } catch {
    /* paket yok: ilk yenilemeyi bekle */
  }
}

/**
 * Güncel paket. Döngünün çalıştığı yerde bellek; başka bir paket
 * (ör. ayrı derlenmiş middleware) 5 sn'de bir diski okur.
 */
export function paketAl(): WebPaketi | null {
  const d = webDurumu();
  if (!d.dongu && Date.now() - d.sonOkuma > 5_000) diskten();
  return d.paket;
}

/* ── eski ortam (yalnız geçiş; panel bilgisi her zaman önce gelir) ── */

const ortam = (ad: string) => {
  const v = process.env[ad];
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

/** Eski ortamda site çalışabiliyor mu (Supabase adresi ve anahtarı) */
export function eskiOrtamVar(): boolean {
  return !!((ortam("SUPABASE_URL") ?? ortam("NEXT_PUBLIC_SUPABASE_URL"))
    && (ortam("SUPABASE_ANON_KEY") ?? ortam("NEXT_PUBLIC_SUPABASE_ANON_KEY")));
}

/**
 * Kip:
 *   bagli    panelden paket alıyor (ya da son sağlam paketle çalışıyor)
 *   eski     bağlı değil ama eski ortam değişkenleriyle çalışıyor (geçiş)
 *   kurulum  hiçbiri yok ya da bağlantı kesildi: kurulum ekranı
 */
export function kip(): "bagli" | "eski" | "kurulum" {
  paketAl();
  const d = webDurumu();
  if (d.iptal) return "kurulum";
  if (d.bagli && d.paket) return "bagli";
  if (eskiOrtamVar()) return "eski";
  /* bağlı ama henüz hiç paket alınamadı: site açılamaz */
  return "kurulum";
}

/* ── yönetimle konuşma ──────────────────────────────────────────── */

type Yanit = { durum: number; govde: Record<string, unknown> | null };

async function iste(yolu: string, govde: unknown, anahtar?: string | null, zaman = 10_000): Promise<Yanit | null> {
  try {
    const r = await fetch(`${yonetimAdresi()}${yolu}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-kb-surum": WEB_SURUM,
        ...(anahtar ? { "x-api-key": anahtar } : {}),
      },
      body: JSON.stringify(govde ?? {}),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(zaman),
    });
    const metin = await r.text();
    let j: unknown = null;
    try { j = JSON.parse(metin); } catch { /* gövdesiz */ }
    return { durum: r.status, govde: j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null };
  } catch {
    return null;
  }
}

const anahtarOf = (b: Baglanti) => `kbw1.${b.id}.${b.sir}`;
const ozet = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/** Sitenin kendi adresi eşleşmede gönderilsin mi (geçici/iç adresler gönderilmez) */
export function gonderilecekAdres(ham: string | null | undefined): string | null {
  if (!ham) return null;
  let u: URL;
  try { u = new URL(ham); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || /^[0-9.]+$/.test(h) || h.includes(":")) return null;
  if (/(^|\.)(localhost|traefik\.me|sslip\.io|nip\.io|local|internal)$/.test(h)) return null;
  return `https://${h}${u.port ? ":" + u.port : ""}`;
}


function log(seviye: "log" | "warn" | "error", m: string): void {
  (seviye === "error" ? console.error : seviye === "warn" ? console.warn : console.log)(`[yapılandırma] ${m}`);
}

/** Bağlantı panelden kesildi: anahtarlar diskten ve bellekten silinir */
function iptalEt(): void {
  const d = webDurumu();
  try { guvenliYaz("iptal", new Date().toISOString() + "\n"); } catch { /* yazılamadı: yine de bellekten düş */ }
  sil("baglanti.json");
  sil("paket.json");
  ic().baglanti = { b: null, zaman: 0 };
  d.paket = null;
  d.paketZamani = 0;
  d.bagli = false;
  d.iptal = true;
  d.son = "reddedildi";
  ic().red = { sayi: 0, ilk: 0 };
  log("error", "Bağlantı yönetim panelinden kesildi (art arda yetkisiz). Anahtarlar silindi; kurulum ekranı açık.");
}

/** Bir kez paket iste. Dönen: bir sonraki denemeye kadar beklenecek süre */
async function birTur(): Promise<number> {
  const d = webDurumu();
  d.iptal = iptalVar();
  if (d.iptal) { d.bagli = false; return YENILEME_MS; }
  let b = baglantiOku();

  /* bağlı değil: eski anahtarla kodsuz bağlanmayı dene (geçiş) */
  if (!b) {
    d.bagli = false;
    const eski = ortam("MAIL_API_KEY");
    if (!eski) return YENILEME_MS;
    const sir = randomBytes(32).toString("base64url");
    const y = await iste("/web/v1/eslestir", {
      sir_ozet: ozet(sir),
      adres: gonderilecekAdres(ortam("SITE_URL") ?? ortam("NEXT_PUBLIC_SITE_URL")),
      surum: WEB_SURUM,
    }, eski);
    const id = y?.govde?.istemci;
    if (y?.durum !== 200 || typeof id !== "string" || !UUID.test(id)) {
      const yeni = y ? "reddedildi" : "erisilemiyor";
      if (y && d.son !== yeni) log("warn", `Eski anahtarla bağlanılamadı (HTTP ${y.durum}); panelden bağlantı kodu alın.`);
      d.son = yeni;
      return y?.durum === 429 ? 10 * 60_000 : 5 * 60_000;
    }
    b = { surum: 1, id, sir, olusturuldu: new Date().toISOString(), yontem: "eski_anahtar" };
    guvenliYaz("baglanti.json", JSON.stringify(b));
    ic().baglanti = { b: null, zaman: 0 };
    d.bagli = true;
    log("log", "Site eski anahtarla yönetime bağlandı; ayarlar artık panelden geliyor.");
  }
  d.bagli = true;

  const y = await iste("/web/v1/yapilandirma", {}, anahtarOf(b));
  if (!y) {
    if (d.son !== "erisilemiyor") log("warn", `Yönetime ulaşılamadı (${yonetimAdresi()}); son sağlam ayarlarla devam.`);
    d.son = "erisilemiyor";
    ic().red = { sayi: 0, ilk: 0 };
    return HATA_YENILEME_MS;
  }
  if (y.durum === 401) {
    const simdi = Date.now();
    const o = ic();
    o.red = o.red.sayi ? { sayi: o.red.sayi + 1, ilk: o.red.ilk } : { sayi: 1, ilk: simdi };
    const red = o.red;
    d.son = "reddedildi";
    if (red.sayi >= RED_SAYISI && simdi - red.ilk >= RED_SURESI_MS) { iptalEt(); return YENILEME_MS; }
    log("warn", `Yönetim bağlantıyı reddetti (${red.sayi}/${RED_SAYISI}); son sağlam ayarlarla devam.`);
    return RED_YENILEME_MS;
  }
  ic().red = { sayi: 0, ilk: 0 };
  if (y.durum !== 200) {
    if (d.son !== "gecici") log("warn", `Ayarlar alınamadı (HTTP ${y.durum}); son sağlam ayarlarla devam.`);
    d.son = "gecici";
    return HATA_YENILEME_MS;
  }
  const p = paketDogrula(y.govde);
  if (!p) {
    if (d.son !== "gecici") log("error", "Yönetimden gelen ayar paketi geçersiz; son sağlam ayarlarla devam.");
    d.son = "gecici";
    return HATA_YENILEME_MS;
  }
  const onceki = d.paket;
  const ilkAlis = d.son === "bekliyor";
  const icerikDegisti = JSON.stringify({ g: onceki?.genel, z: onceki?.gizli }) !== JSON.stringify({ g: p.genel, z: p.gizli });
  if (icerikDegisti) {
    try { guvenliYaz("paket.json", JSON.stringify(p)); } catch (e) { log("error", `Paket diske yazılamadı: ${(e as Error).message}`); }
  }
  d.paket = p;
  d.paketZamani = Date.now();
  if (d.son !== "tamam") log("log", "Ayarlar yönetim panelinden alındı.");
  d.son = "tamam";
  /* açılıştaki ilk alış ayrıca tazeleniyor (yapilandirmaBaslat) */
  const tazele = ic().genelDegisince;
  if (!ilkAlis && genelDegisti(onceki, p) && tazele) tazele();

  /* eski ortamdaki değerleri panele taşı (bir kez; yalnız boş yerlere) */
  if (!b.tasindi) {
    const g = eskiDegerler();
    if (!Object.keys(g).length) {
      guvenliYaz("baglanti.json", JSON.stringify({ ...b, tasindi: true }));
    } else {
      const t = await iste("/web/v1/tasima", g, anahtarOf(b), 30_000);
      if (t?.durum === 200) {
        guvenliYaz("baglanti.json", JSON.stringify({ ...b, tasindi: true }));
        const tasinan = Object.entries(t.govde ?? {}).filter(([, v]) => v === "tasindi").map(([k]) => k);
        log("log", tasinan.length ? `Eski ortamdan panele taşındı: ${tasinan.join(", ")}` : "Eski ortamdaki değerler panelde zaten dolu; taşınacak bir şey yok.");
      }
    }
  }
  return YENILEME_MS;
}

/** Eski ortamda duran ve panele taşınabilecek değerler */
function eskiDegerler(): Record<string, unknown> {
  const g: Record<string, unknown> = {};
  const skor = ortam("SKOR_API_KEY"), eczane = ortam("ECZANE_API_KEY");
  if (skor) g.skor = { anahtar: skor, ...(ortam("SKOR_API_URL") ? { adres: ortam("SKOR_API_URL") } : {}) };
  if (eczane) g.eczane = { anahtar: eczane, ...(ortam("ECZANE_API_URL") ? { adres: ortam("ECZANE_API_URL") } : {}) };
  const android = ortam("ANDROID_CERT_SHA256");
  if (android) g.android_sha256 = android;
  const panel = ortam("ADMIN_URL") ?? ortam("NEXT_PUBLIC_ADMIN_URL");
  if (panel) g.panel_url = panel;
  const site = ortam("SITE_URL") ?? ortam("NEXT_PUBLIC_SITE_URL");
  if (site) g.site_url = site;
  return g;
}

/** Sıradaki turu beklemeden çalıştır (aynı anda tek tur) */
export function simdiYenile(): Promise<void> {
  const o = ic();
  if (!o.yenileniyor) {
    o.yenileniyor = birTur()
      .then((bekle) => { zamanla(bekle); })
      .catch((e) => { log("error", `Yenileme hatası: ${(e as Error).message}`); zamanla(HATA_YENILEME_MS); })
      .finally(() => { ic().yenileniyor = null; });
  }
  return o.yenileniyor;
}

/**
 * Yeni bir tur: sürmekte olan tur varsa (eşleşmeden ÖNCE başlamış ve
 * bağlantı dosyasını boş görmüş olabilir) önce o biter, sonra taze tur.
 */
async function tazeTur(): Promise<void> {
  const suren = ic().yenileniyor;
  if (suren) await suren.catch(() => undefined);
  await simdiYenile();
}

function zamanla(ms: number): void {
  const o = ic();
  if (o.zamanlayici) clearTimeout(o.zamanlayici);
  o.zamanlayici = setTimeout(() => { void simdiYenile(); }, ms);
  o.zamanlayici.unref?.();
}

/**
 * Açılış (instrumentation): diski oku, döngüyü başlat. İlk tur en çok
 * birkaç saniye beklenir; yönetim kapalıysa son sağlam paketle açılır.
 */
export async function yapilandirmaBaslat(sec: { genelDegisince?: () => void; bekle?: number } = {}): Promise<void> {
  const d = webDurumu();
  if (d.dongu) return;
  d.dongu = true;
  ic().genelDegisince = sec.genelDegisince ?? null;
  try {
    fs.mkdirSync(veriDizini(), { recursive: true, mode: 0o700 });
  } catch (e) {
    log("error", `Veri dizini açılamadı (${veriDizini()}): ${(e as Error).message}`);
  }
  diskten();
  const ilk = simdiYenile().then(() => {
    /*
     * Açılışta bir kez önbellek tazelenir: imaj ortam değişkeni
     * olmadan derlendi, derlemede üretilen sayfalar (site haritası,
     * manifest, piyasa uçları) ayarsızdı.
     */
    const tazele = ic().genelDegisince;
    if (tazele && (webDurumu().paket || eskiOrtamVar())) tazele();
  });
  await Promise.race([ilk, new Promise((r) => setTimeout(r, sec.bekle ?? 4_000).unref?.())]);
  const k = kip();
  log(k === "kurulum" ? "warn" : "log",
    k === "bagli" ? "Site yönetim paneline bağlı."
      : k === "eski" ? "Site eski ortam değişkenleriyle çalışıyor (geçiş). Panelden bağlantı kodu alıp bağlayın."
        : "Kurulum bekleniyor: panelde Ayarlar › Altyapı › Bağlantı kodu oluştur, sonra sitenin adresini açıp kodu girin.");
}

/* ── kurulum ekranı ─────────────────────────────────────────────── */

export type BaglanSonuc =
  | { ok: true; paket: boolean }
  | { ok: false; sebep: "zaten_bagli" | "kod_bicim" | "kod_yanlis" | "kod_yok" | "cok_deneme" | "yonetim_yok" | "hata" };

/** "kbw abcd-efgh…", "ABCDEFGH…" → "KBW-ABCD-EFGH-JKMN-PQRS" (harf eşlemesi yönetimde: I/L→1, O→0) */
export function kodNormal(ham: unknown): string | null {
  if (typeof ham !== "string" || ham.length > 64) return null;
  const s = ham.toUpperCase().replace(/^[\s]*KBW/, "").replace(/[^0-9A-Z]/g, "");
  if (!/^[0-9A-Z]{16}$/.test(s)) return null;
  return "KBW-" + (s.match(/.{4}/g) as string[]).join("-");
}

/** Panelden alınan kodla bağlan (yalnız bağlı değilken) */
export async function kodlaBaglan(hamKod: unknown, siteAdresi: string | null): Promise<BaglanSonuc> {
  const d = webDurumu();
  if (baglantiOku() && !iptalVar()) return { ok: false, sebep: "zaten_bagli" };
  const kod = kodNormal(hamKod);
  if (!kod) return { ok: false, sebep: "kod_bicim" };
  const sir = randomBytes(32).toString("base64url");
  const y = await iste("/web/v1/eslestir", { kod, sir_ozet: ozet(sir), adres: gonderilecekAdres(siteAdresi), surum: WEB_SURUM });
  if (!y) return { ok: false, sebep: "yonetim_yok" };
  if (y.durum === 429) return { ok: false, sebep: "cok_deneme" };
  if (y.durum === 403) return { ok: false, sebep: y.govde?.sebep === "kod_yanlis" ? "kod_yanlis" : "kod_yok" };
  const id = y.govde?.istemci;
  if (y.durum !== 200 || typeof id !== "string" || !UUID.test(id)) return { ok: false, sebep: "hata" };
  guvenliYaz("baglanti.json", JSON.stringify({ surum: 1, id, sir, olusturuldu: new Date().toISOString(), yontem: "kod" } satisfies Baglanti));
  sil("iptal");
  ic().baglanti = { b: null, zaman: 0 };
  ic().red = { sayi: 0, ilk: 0 };
  d.iptal = false;
  d.bagli = true;
  log("log", "Site bağlantı koduyla yönetime bağlandı.");
  const onceki = d.paket;
  await tazeTur();
  const tazele = ic().genelDegisince;
  if (tazele && webDurumu().paket && genelDegisti(onceki, webDurumu().paket)) tazele();
  return { ok: true, paket: !!webDurumu().paket };
}

/**
 * Kurulum ekranı için yönetime ulaşılabiliyor mu (yalnız /health).
 * Sonuç 5 sn paylaşılıyor: herkese açık durum ucu yönetime istek
 * yağdırmak için kullanılamasın.
 */
export async function yonetimeUlasiliyor(): Promise<boolean> {
  const g = globalThis as unknown as Record<string, { deger: Promise<boolean>; zaman: number } | undefined>;
  const o = g.__KB_WEB_ULASIM;
  if (o && Date.now() - o.zaman < 5_000) return o.deger;
  const deger = fetch(`${yonetimAdresi()}/health`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3_000) })
    .then((r) => r.ok, () => false);
  g.__KB_WEB_ULASIM = { deger, zaman: Date.now() };
  return deger;
}

/* ── sınavlar ───────────────────────────────────────────────────── */

export function _sifirla(): void {
  const d = webDurumu();
  Object.assign(d, { paket: null, paketZamani: 0, bagli: false, iptal: false, dongu: false, sonOkuma: 0, son: "bekliyor" });
  const o = ic();
  if (o.zamanlayici) clearTimeout(o.zamanlayici);
  Object.assign(o, { red: { sayi: 0, ilk: 0 }, yenileniyor: null, zamanlayici: null, genelDegisince: null, baglanti: { b: null, zaman: 0 } });
}
export const _birTur = birTur;
export function _redSaatiniKaydir(ms: number): void { const o = ic(); if (o.red.sayi) o.red.ilk -= ms; }
