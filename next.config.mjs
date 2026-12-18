/** @type {import('next').NextConfig} */
/*
 * ┌─ 30m: DERLEME ANINDA DEĞER YOK ⚠️ ────────────────────────────────┐
 * │ Web konteynerinde ortam değişkeni yok; Supabase adresi, CDN ve     │
 * │ anahtarlar yönetim panelinden çalışma anında geliyor               │
 * │ (`src/lib/yapilandirma`). İçerik güvenlik politikası bu yüzden     │
 * │ artık burada değil, `src/middleware.ts` + `src/lib/csp.ts`'te:    │
 * │ her sayfa isteğinde güncel adreslerle kuruluyor. Burada yalnız     │
 * │ adrese bağlı olmayan başlıklar kaldı. Aynı imaj her kurulumda      │
 * │ çalışır; derlemeye `--build-arg` verilmez.                          │
 * └──────────────────────────────────────────────────────────────────────┘
 */

const nextConfig = {
  /*
   * ┌─ DOCKER İÇİN ZORUNLU ⚠️ ───────────────────────────────────┐
   * │ `standalone` olmadan `.next/standalone` klasörü hiç       │
   * │ üretilmiyor; Dockerfile onu kopyalamaya çalışıp           │
   * │ "not found" ile düşüyor.                                    │
   * │                                                              │
   * │ Vercel'de gerekmiyordu — orada derleme farklı yürüyor.    │
   * └──────────────────────────────────────────────────────────────┘
   */
  output: "standalone",

  /*
   * ┌─ VERİ ÖNBELLEĞİ BELLEKTE, DİSKE YAZILMIYOR ⚠️ ──────────────┐
   * │ Herkese açık okumalar 15 sn önbellekte (lib/supabase/server).│
   * │ Diske yazılsaydı her farklı sorgu (haber, arama, sayfa) bir   │
   * │ dosya olurdu; konteyner aylarca açık kalınca dosya sayısı     │
   * │ sınırsız büyürdü. Bellek önbelleği en fazla 64 MB, en eskisi  │
   * │ atılıyor; yeniden başlatmada boş başlaması sorun değil.       │
   * └──────────────────────────────────────────────────────────────┘
   */
  cacheMaxMemorySize: 64 * 1024 * 1024,
  experimental: { isrFlushToDisk: false },

  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,

  // Medya zaten bot tarafında AVIF'e çevrildi ve boyutlandırıldı.
  // Next'in optimizer'ından geçirmek ikinci kez sıkıştırma demek:
  // kalite düşer, sunucu CPU yakar. Doğrudan CDN'den servis ediyoruz.
  images: {
    unoptimized: true,
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },

          /*
           * ⚠ TARAYICIDAN TEMA İPUCU İSTENİYOR.
           * Bu başlık olmadan `Sec-CH-Prefers-Color-Scheme`
           * gönderilmiyor. İlk ziyarette sunucunun temayı
           * bilmesini sağlıyor — çerez henüz yokken.
           */
          { key: "Accept-CH", value: "Sec-CH-Prefers-Color-Scheme" },
          /*
           * ⚠ NEXT'İN KENDİ `Vary` DEĞERLERİ DE YAZILIYOR.
           * Burada yalnızca `Sec-CH-Prefers-Color-Scheme` vardı.
           * Aynı yol için özel bir `Vary` tanımlamak App
           * Router'ın kendi gönderdiği
           * `RSC, Next-Router-State-Tree, …` değerinin YERİNE
           * geçiyor. O zaman önündeki herhangi bir önbellek
           * (Cloudflare, Traefik) bir RSC yanıtını saklayıp aynı
           * adrese gelen normal belge isteğine verebiliyor —
           * okur ham akış verisi görüyor.
           */
          {
            key: "Vary",
            value: "RSC, Next-Router-State-Tree, Next-Router-Prefetch, Next-Url, Sec-CH-Prefers-Color-Scheme",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },

          /*
           * ⚠ HSTS — tarayıcı bir daha HTTP denemesin.
           * Olmadığında ilk istek düz HTTP gidiyor ve aradaki
           * biri (açık wifi, ISP) oturum çerezini görebiliyor.
           * `preload` listesine girmeden önce tüm alt alan
           * adlarının HTTPS olduğundan emin ol.
           */
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },

          /*
           * Kullanılmayan tarayıcı yetkileri kapatılıyor.
           * Bir XSS kaçarsa kamera/mikrofon/konuma erişemesin.
           */
          /*
           * ⚠ TEK SATIR — AYNI BAŞLIK İKİ KEZ VERİLİYORDU.
           * İkinci tanımda `payment=()` düşmüştü; aynı başlığın
           * iki kez gönderilmesi durumunda tarayıcının hangisini
           * uyguladığı belirsiz, yani `payment` kısıtı sessizce
           * kaybolabiliyordu.
           */
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self), payment=()",
          },

          /*
           * Reklam çerçevesi `allow-popups-to-escape-sandbox`
           * taşıyor; açılan pencere `window.opener` ile ana
           * belgeye uzanmasın diye bağ koparılıyor.
           */
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },

          /*
           * CSP: çalışma anında, src/middleware.ts + src/lib/csp.ts (30m).
           * ⚠ Zorlayıcı moda geçmeden önce iki iş: (1) satır içi betikler
           *   (configScript, ThemeScript, JSON-LD, not-found) için nonce —
           *   middleware her istekte üretip başlığa ve <script nonce>'a
           *   yazmalı; (2) reklam çerçevesi (`AdKart.tsx` srcDoc) gömüldüğü
           *   sayfanın CSP'sini miras alıyor: kendi `csp` özniteliği ya da
           *   ayrı köken gerekir; `sandbox` aynen kalmalı.
           */
        ],
      },
      /*
       * 39: e-posta görselleri (şeridin dokulu arka planları ve 3B simgeler). Postalar bu adresleri yükler; görsel bir
       * gün önbellekte kalır (dosya aynı adla değişirse en geç bir günde yenilenir).
       */
      {
        source: "/posta/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
    ];
  },
};

export default nextConfig;
