/**
 * WEB AYAR PAKETİ (30m)
 *
 * Web konteynerinde ortam değişkeni yok. Site, panelden alınan bağlantı
 * koduyla yönetim konteynerine (kimlik API'si, iç ağ) bağlanıyor ve
 * ayarlarını dakikada bir oradan alıyor. Paketi bot üretiyor
 * (`haber-bot/src/altyapi/web-paketi.ts`); biçim BURADA DA AYNI.
 *
 * ┌─ DOĞRULAMA ⚠️ ──────────────────────────────────────────────────┐
 * │ Paket ağdan geliyor; her alan tek tek denetleniyor. Supabase      │
 * │ adresi ya da anahtarı bozuksa paketin TAMAMI reddediliyor (son   │
 * │ sağlam paket kullanılmaya devam ediyor). İsteğe bağlı bir alan   │
 * │ bozuksa yalnız o alan düşüyor.                                    │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Saf modül: düğüm (node) içe aktarımı yok; sınanabilir.
 */
export interface WebPaketi {
  surum: 1;
  uretildi: string;
  genel: {
    supabaseUrl: string;
    supabaseAnonKey: string;
    siteUrl: string;
    cdnBase: string;
    adminUrl: string | null;
    vapidPublicKey: string | null;
    appStoreId: string | null;
    androidSha256: string[];
    /** 32 (G-01): içerik güvenlik politikası kipi (rapor | zorla); eski pakette yok → rapor */
    cspKip: "rapor" | "zorla";
  };
  gizli: {
    r2: { endpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string } | null;
    izlemeOlayAnahtari: string | null;
    /** 32 (G-06): amaç başına olay anahtarı; eski pakette yok → ortak anahtar */
    olayAnahtarlari: { trafik: string | null; piyasa: string | null; yorum: string | null };
    /** 32 (G-02): IP özetinin biberi (64 hex); eski pakette yok → eski (biberzsiz) özet */
    ipBiber: string | null;
    yenilemeSirri: string | null;
    skor: { adres: string; anahtar: string } | null;
    eczane: { adres: string; anahtar: string } | null;
    piyasa: { adres: string; anahtar: string } | null;
  };
}

type Kayit = Record<string, unknown>;
const nesne = (x: unknown): x is Kayit => !!x && typeof x === "object" && !Array.isArray(x);
const metin = (x: unknown, en = 4000): x is string => typeof x === "string" && x.length > 0 && x.length <= en;

/** https kökü (yol olmadan), sondaki "/" atılmış */
export function kokAdres(x: unknown, httpIzinli = false): string | null {
  if (!metin(x, 300)) return null;
  const s = x.trim().replace(/\/+$/, "");
  const re = httpIzinli
    ? /^https?:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?$/
    : /^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?$/;
  return re.test(s) ? s : null;
}

/** https adresi (yol olabilir: CDN "https://cdn.ornek.com/haber-medya") */
export function httpsAdres(x: unknown): string | null {
  if (!metin(x, 500)) return null;
  const s = x.trim().replace(/\/+$/, "");
  return /^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?(\/[A-Za-z0-9._~%-]+)*$/.test(s) ? s : null;
}

const PARMAK_IZI = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const ANAHTAR = /^[\x21-\x7e]{1,2000}$/;   // boşluksuz, yazdırılabilir ASCII

function servis(x: unknown): { adres: string; anahtar: string } | null {
  if (!nesne(x)) return null;
  const adres = httpsAdres(x.adres);
  const anahtar = metin(x.anahtar, 2000) && ANAHTAR.test(x.anahtar) ? x.anahtar : null;
  return adres && anahtar ? { adres, anahtar } : null;
}

function r2(x: unknown): WebPaketi["gizli"]["r2"] {
  if (!nesne(x)) return null;
  const endpoint = httpsAdres(x.endpoint);
  const bucket = typeof x.bucket === "string" && /^[a-z0-9][a-z0-9.-]{1,62}$/.test(x.bucket) ? x.bucket : null;
  const region = typeof x.region === "string" && /^[a-z0-9-]{1,40}$/.test(x.region) ? x.region : "auto";
  const id = metin(x.accessKeyId, 400) && ANAHTAR.test(x.accessKeyId) ? x.accessKeyId : null;
  const sir = metin(x.secretAccessKey, 400) && ANAHTAR.test(x.secretAccessKey) ? x.secretAccessKey : null;
  return endpoint && bucket && id && sir ? { endpoint, region, bucket, accessKeyId: id, secretAccessKey: sir } : null;
}

function olayAnahtarlari(x: unknown): WebPaketi["gizli"]["olayAnahtarlari"] {
  const o = nesne(x) ? x : {};
  const tek = (v: unknown) => (metin(v, 400) && ANAHTAR.test(v) ? v : null);
  return { trafik: tek(o.trafik), piyasa: tek(o.piyasa), yorum: tek(o.yorum) };
}

/**
 * Ağdan gelen paketi doğrular. Supabase adresi/anahtarı yoksa `null`
 * (paket reddedilir); diğer alanlar tek tek temizlenir.
 */
export function paketDogrula(x: unknown): WebPaketi | null {
  if (!nesne(x) || x.surum !== 1 || !nesne(x.genel)) return null;
  const g = x.genel;
  const supabaseUrl = kokAdres(g.supabaseUrl, true);
  const supabaseAnonKey = metin(g.supabaseAnonKey, 2000) && ANAHTAR.test(g.supabaseAnonKey) ? g.supabaseAnonKey : null;
  if (!supabaseUrl || !supabaseAnonKey) return null;
  const z = nesne(x.gizli) ? x.gizli : {};
  return {
    surum: 1,
    uretildi: typeof x.uretildi === "string" ? x.uretildi.slice(0, 40) : new Date().toISOString(),
    genel: {
      supabaseUrl,
      supabaseAnonKey,
      siteUrl: kokAdres(g.siteUrl) ?? "",
      cdnBase: httpsAdres(g.cdnBase) ?? "",
      adminUrl: kokAdres(g.adminUrl),
      vapidPublicKey: typeof g.vapidPublicKey === "string" && /^B[A-Za-z0-9_-]{86}$/.test(g.vapidPublicKey) ? g.vapidPublicKey : null,
      appStoreId: typeof g.appStoreId === "string" && /^[0-9]{5,15}$/.test(g.appStoreId) ? g.appStoreId : null,
      androidSha256: Array.isArray(g.androidSha256)
        ? g.androidSha256.filter((v): v is string => typeof v === "string" && PARMAK_IZI.test(v)).slice(0, 10)
        : [],
      cspKip: g.cspKip === "zorla" ? "zorla" : "rapor",
    },
    gizli: {
      r2: r2(z.r2),
      izlemeOlayAnahtari: metin(z.izlemeOlayAnahtari, 400) && ANAHTAR.test(z.izlemeOlayAnahtari) ? z.izlemeOlayAnahtari : null,
      olayAnahtarlari: olayAnahtarlari(z.olayAnahtarlari),
      ipBiber: typeof z.ipBiber === "string" && /^[0-9a-f]{64}$/.test(z.ipBiber) ? z.ipBiber : null,
      yenilemeSirri: typeof z.yenilemeSirri === "string" && /^[0-9a-f]{64}$/.test(z.yenilemeSirri) ? z.yenilemeSirri : null,
      skor: servis(z.skor),
      eczane: servis(z.eczane),
      piyasa: servis(z.piyasa),
    },
  };
}

/** Okura giden (genel) kısım değişti mi — değiştiyse önbellekteki sayfalar tazelenir */
export function genelDegisti(a: WebPaketi | null, b: WebPaketi | null): boolean {
  return JSON.stringify(a?.genel ?? null) !== JSON.stringify(b?.genel ?? null);
}

/* ── süreç içi durum (globalThis: aynı süreçteki bütün paketler görür) ── */

export interface WebDurum {
  /** son sağlam paket (bellek) */
  paket: WebPaketi | null;
  /** paketi en son doğrulanmış alma zamanı (ms; dosyadan yüklendiyse dosya zamanı) */
  paketZamani: number;
  /** bağlantı dosyası var ve kesilmemiş */
  bagli: boolean;
  /** panelden kesildi (kurulum ekranında bildirilir) */
  iptal: boolean;
  /** bu süreçte yenileme döngüsü çalışıyor (bellek kesin doğru) */
  dongu: boolean;
  /** dosyadan son okuma (döngü olmayan paketlerde 5 sn'de bir) */
  sonOkuma: number;
  /** yönetimle son iletişimin özeti (kurulum ekranı ve sağlık ucu) */
  son: "bekliyor" | "tamam" | "erisilemiyor" | "reddedildi" | "gecici";
}

export const DURUM_ANAHTARI = "__KB_WEB";

export function webDurumu(): WebDurum {
  const g = globalThis as unknown as Record<string, WebDurum | undefined>;
  let d = g[DURUM_ANAHTARI];
  if (!d) {
    d = { paket: null, paketZamani: 0, bagli: false, iptal: false, dongu: false, sonOkuma: 0, son: "bekliyor" };
    g[DURUM_ANAHTARI] = d;
  }
  return d;
}
