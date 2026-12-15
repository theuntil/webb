/**
 * SİTENİN İÇERİK GÜVENLİK POLİTİKASI (30m: çalışma anında)
 *
 * ┌─ NEDEN ARTIK next.config.mjs'TE DEĞİL ⚠️ ─────────────────────┐
 * │ `headers()` DERLEME anında pişiyordu; Supabase ve CDN adresi   │
 * │ derleme ortamından (NEXT_PUBLIC_*) okunuyordu. 30m'de ikisi de │
 * │ panelden çalışma anında geliyor; politika middleware'de her    │
 * │ sayfa isteğinde güncel adreslerle kuruluyor.                    │
 * └────────────────────────────────────────────────────────────────┘
 *
 * Liste uygulamanın GERÇEKTEN yüklediği kökenlerden çıkarıldı (ayrıntı
 * next.config.mjs geçmişinde).
 *
 * 32 (G-01): istek başına NONCE + 'strict-dynamic'. Satır içi betik yalnız bu isteğin nonce'unu taşıyorsa
 * çalışır; Next'in kendi betikleri ve onların yüklediği parçalar (GA, Meta — okur onaylarsa) güvenilir zincirde.
 * 'unsafe-inline' ve https: yalnız CSP2 tarayıcıları için geri dönüş (CSP3 nonce görünce yok sayar).
 * Reklam kodu ayrı adreste kendi politikasıyla (/reklam-cerceve/<id>), sitenin politikasını devralmaz.
 * Kip panelden (Ayarlar › Güvenlik): rapor (öntanım; yalnız bildirir) | zorla. İhlaller /api/csp-rapor'a.
 * ⚠ Zorla kipinde Cloudflare'in sayfaya KENDİSİNİN eklediği betikler (Web Analytics, Rocket Loader) nonce
 *   taşımadığı için çalışmaz. Saf modül: sınanabilir.
 */
export type CspKip = "rapor" | "zorla";

export interface CspSecenek {
  nonce?: string | null;
  kip?: CspKip;
  rapor?: string | null;
  /**
   * 33: sayfa HTTPS ile mi geldi (vekil başlığı dahil). "upgrade-insecure-requests" YALNIZ o zaman eklenir:
   * düz HTTP ile açılan bir kurulumda (ör. http://ip) bu yönerge sitenin kendi dosyalarını https'e çevirip
   * sayfayı bozardı. Verilmezse eklenmez.
   */
  https?: boolean;
}

/** 16 baytlık rastgele nonce (base64) */
export function nonceUret(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

export function cspBaslikAdi(kip: CspKip | undefined): "Content-Security-Policy" | "Content-Security-Policy-Report-Only" {
  return kip === "zorla" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}
/* yama 313: gömülü üretim adresi yok — Supabase ve CDN çalışma anındaki yapılandırmadan */

function kok(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? `${x.protocol}//${x.host}` : null;
  } catch {
    return null;
  }
}

/** Yollu kaynak SONU "/" İLE BİTMELİ: "https://cdn/haber-medya" yalnız o tek adresi kapsar */
function cdnKaynak(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const x = new URL(u);
    return x.protocol === "https:" ? `${x.protocol}//${x.host}${x.pathname.replace(/\/*$/, "/")}` : null;
  } catch {
    return null;
  }
}

export function siteCsp(supabaseUrl: string | null | undefined, cdnBase: string | null | undefined, sec: CspSecenek = {}): string {
  const nonce = sec.nonce && /^[A-Za-z0-9+/=]{16,64}$/.test(sec.nonce) ? sec.nonce : null;
  const sb = kok(supabaseUrl);
  const cdn = cdnKaynak(cdnBase);
  const tekil = (l: (string | null | false | undefined)[]) => [...new Set(l.filter(Boolean) as string[])].join(" ");
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    /* yama 312: GA ve Meta Pixel (yalnız okur onaylarsa yüklenir) */
    nonce
      ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline' https://static.cloudflareinsights.com https://www.googletagmanager.com https://connect.facebook.net`
      : "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://www.googletagmanager.com https://connect.facebook.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    tekil([
      "img-src 'self' data: blob:", cdn,
      "https://lh3.googleusercontent.com", "https://*.googleusercontent.com",
      "https://avatars.githubusercontent.com", "https://*.appleid.apple.com",
      sb, "https://flagcdn.com", "https://tile.openstreetmap.org",
      "https://i.ytimg.com", "https://upload.wikimedia.org",
      "https://www.google-analytics.com", "https://www.googletagmanager.com", "https://www.facebook.com",
    ]),
    tekil(["media-src 'self' blob:", cdn]),
    tekil([
      "connect-src 'self'", sb, sb && sb.replace(/^https:/, "wss:").replace(/^http:/, "ws:"),
      /* 34: okurun profil fotoğrafı tarayıcıdan DOĞRUDAN R2'ye yükleniyor (imzalı adres <hesap>[.eu].r2.cloudflarestorage.com).
         Panelde vardı, sitede yoktu: CSP "zorla" kipinde yükleme engelleniyordu (rapor kipinde yalnız günlüğe düşüyordu). */
      "https://*.r2.cloudflarestorage.com",
      "https://cloudflareinsights.com",
      "https://www.google-analytics.com", "https://*.google-analytics.com", "https://*.analytics.google.com",
      "https://www.googletagmanager.com", "https://www.facebook.com", "https://connect.facebook.net",
    ]),
    "frame-src 'self' https://www.youtube-nocookie.com https://www.instagram.com https://platform.twitter.com",
    "worker-src 'self' blob:",
    ...(nonce && sec.kip === "zorla" && sec.https === true ? ["upgrade-insecure-requests"] : []),
    ...(sec.rapor && /^\/[a-z0-9/-]{1,60}$/.test(sec.rapor) ? [`report-uri ${sec.rapor}`, "report-to csp"] : []),
  ].join("; ");
}

/** Kurulum ekranı: yalnız kendi kökeni */
export function kurulumCsp(): string {
  return [
    "default-src 'self'", "base-uri 'none'", "object-src 'none'", "form-action 'self'",
    "frame-ancestors 'none'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:", "font-src 'self' data:", "connect-src 'self'",
  ].join("; ");
}
