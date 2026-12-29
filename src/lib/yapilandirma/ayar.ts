/**
 * SUNUCUDA KALAN AYARLAR (30m)
 *
 * Panelden gelen paketin `gizli` kısmı ve bağlantı anahtarı. Hiçbiri
 * tarayıcıya gitmez. Sıra: panel (paket) › eski ortam değişkeni (geçiş) ›
 * yok. Paket gelince paketteki değer kazanır; panelde boş bırakılan bir
 * değer için eski ortam değişkeni geçiş süresince kullanılmaya devam eder.
 */
import { paketAl, siteAnahtari, yonetimAdresi } from "./sunucu";

const ortam = (ad: string) => {
  const v = process.env[ad];
  return typeof v === "string" && v.trim() ? v.trim() : null;
};
const kok = (s: string) => s.replace(/\/+$/, "");

export interface R2Ayari { endpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string }

/** Avatar/kapak yüklemesi için R2 (panel › Servisler › Altyapı › Depolama) */
export function r2Ayari(): R2Ayari | null {
  const p = paketAl()?.gizli.r2;
  if (p) return p;
  const endpoint = ortam("S3_ENDPOINT"), id = ortam("S3_ACCESS_KEY_ID"), sir = ortam("S3_SECRET_ACCESS_KEY"), kova = ortam("S3_BUCKET");
  return endpoint && id && sir && kova
    ? { endpoint, region: ortam("S3_REGION") ?? "auto", bucket: kova, accessKeyId: id, secretAccessKey: sir }
    : null;
}

/**
 * Olay anahtarı — 32 (G-06): AMAÇ BAŞINA (trafik: canlı trafik ve otomatik IP engeli; piyasa: piyasa geçmişi;
 * yorum: yorum/beğeni kanıtı, paylaşılan hız sınırı ve CSP raporu). Panelde ayrı döndürülür; ayrı anahtarı
 * olmayan amaçta ortak anahtar. Eski paket (31) ya da ortam: ortak anahtar.
 */
export type OlayAmaci = "trafik" | "piyasa" | "yorum";
export function olayAnahtari(amac: OlayAmaci = "yorum"): string | null {
  const p = paketAl()?.gizli;
  return p?.olayAnahtarlari?.[amac] ?? p?.izlemeOlayAnahtari ?? ortam("IZLEME_OLAY_ANAHTARI");
}

/** 32 (G-02): IP özetinin biberi (veritabanıyla aynı); yoksa eski biçim özet */
export function ipBiberi(): string | null {
  return paketAl()?.gizli.ipBiber ?? null;
}

/** 32 (G-01): sitenin içerik güvenlik politikası kipi (panel › Ayarlar › Güvenlik) */
export function cspKipi(): "rapor" | "zorla" {
  return paketAl()?.genel.cspKip === "zorla" ? "zorla" : "rapor";
}

/** /api/revalidate sırrı (panelde otomatik üretilir) */
export function yenilemeSirri(): string | null {
  return paketAl()?.gizli.yenilemeSirri ?? ortam("REVALIDATE_SECRET");
}

type Servis = { adres: string; anahtar: string };

function servis(tip: "skor" | "eczane" | "piyasa", ad: string, ontanim: string | null): Servis | null {
  const p = paketAl()?.gizli[tip];
  if (p) return { adres: kok(p.adres), anahtar: p.anahtar };
  const anahtar = ortam(`${ad}_API_KEY`);
  /* adres alanına yanlışlıkla anahtar yazılmışsa öntanımlıya düşülür */
  const ham = ortam(`${ad}_API_URL`);
  const adres = ham && /^https?:\/\//.test(ham) ? ham : ontanim;
  return anahtar && adres ? { adres: kok(adres), anahtar } : null;
}

/** Skor API (panel › Servisler › İçerik › Skor) */
export const skorAyari = () => servis("skor", "SKOR", "https://skor.rovand.cloud");
/** Nöbetçi eczane API (panel › Servisler › İçerik › Eczane) */
export const eczaneAyari = () => servis("eczane", "ECZANE", "https://api.nobetecza.com");
/** Piyasa API'sinin doğrudan okuması (panel › Servisler › Piyasa) */
export const piyasaAyari = () => servis("piyasa", "PIYASA", "https://piyasa.rovandcloud.com");

/** Android uygulama bağlantısı parmak izleri (panel › Ayarlar › Altyapı) */
export function androidIzleri(): string[] {
  const p = paketAl();
  const ham = p && p.genel.androidSha256.length ? p.genel.androidSha256.join(",") : ortam("ANDROID_CERT_SHA256") ?? "";
  return ham.split(",").map((x) => x.trim().toUpperCase()).filter((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
}

/**
 * Ayarlanmış site adresi (öntanımlı YOK): panel (Ayarlar › Genel ›
 * Site alan adı) › eski SITE_URL. Yönlendirme kökeni gibi güvenlik
 * kararlarında kullanılır; ayar yoksa çağıran yerel geliştirmeye düşer.
 */
export function ayarliSiteAdresi(): string | null {
  const v = paketAl()?.genel.siteUrl || ortam("SITE_URL") || ortam("NEXT_PUBLIC_SITE_URL");
  return v && /^https?:\/\//.test(v) ? kok(v) : null;
}

/** iOS akıllı afişi için App Store kimliği (panel › Mobil uygulama › mağaza bağlantısı) */
export function appStoreKimligi(): string | null {
  const v = paketAl()?.genel.appStoreId ?? ortam("APP_STORE_ID");
  return v && /^[0-9]{5,15}$/.test(v) ? v : null;
}

/**
 * Kimlik/posta servisi (şifre sıfırlama, giriş kodu, e-posta). Bağlıysa
 * sitenin kendi anahtarı (kbw1…); değilse eski MAIL_API_URL/MAIL_API_KEY.
 */
export function postaAyari(): { url: string; anahtar: string } | null {
  const a = siteAnahtari();
  if (a) return { url: yonetimAdresi(), anahtar: a };
  const url = ortam("MAIL_API_URL"), anahtar = ortam("MAIL_API_KEY");
  return url && anahtar ? { url: kok(url), anahtar } : null;
}
