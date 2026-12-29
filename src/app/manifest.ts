import type { MetadataRoute } from "next";
import { getSiteSettings } from "@/lib/settings";

/* ══════════════════════════════════════════════════════════════
   PWA BİLDİRİMİ (manifest)

   ┌─ NEDEN STATİK DOSYA DEĞİL ⚠️ ──────────────────────────────┐
   │ `public/manifest.json` koyulsaydı site adı ve renkler      │
   │ dosyaya gömülü kalırdı; panelden değiştirilince manifest  │
   │ eski adı göstermeye devam ederdi. Burada ayarlardan        │
   │ okunuyor.                                                    │
   └──────────────────────────────────────────────────────────────┘

   ┌─ iOS'TA BİLDİRİMİN ÖN KOŞULU ⚠️ ───────────────────────────┐
   │ Safari'de web push yalnızca site ana ekrana eklendiğinde   │
   │ çalışıyor; ana ekrana eklemenin de ön koşulu geçerli bir   │
   │ manifest ve `display: standalone`. Yani bu dosya olmadan   │
   │ iOS'ta bildirim HİÇ mümkün değil.                           │
   └──────────────────────────────────────────────────────────────┘

   ┌─ `start_url` KÖK, DİLE GÖRE DEĞİL ⚠️ ──────────────────────┐
   │ `/tr` yazılsaydı, siteyi İngilizce kullanan okur ana       │
   │ ekrandan her açılışta Türkçeye düşerdi. Kök adres          │
   │ tarayıcı dilini zaten yönlendiriyor.                       │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/* Ayarlar veritabanından geliyor; her istekte yeniden okunmasın */
export const revalidate = 3600;

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const s = await getSiteSettings();

  return {
    name: s.site_name,
    short_name: s.site_name.split(" ")[0] ?? s.site_name,
    description: s.seo_description ?? s.site_tagline ?? undefined,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    /*
     * ⚠ TEK RENK VERİLİYOR.
     *   Manifest tema rengi medya sorgusu desteklemiyor;
     *   koyu/açık ayrımı `generateViewport` içindeki
     *   `themeColor` ile yapılıyor. Buraya koyu değeri
     *   konuluyor çünkü ana ekrandan açılış ekranı koyu
     *   zeminde daha az göz alıyor.
     */
    background_color: "#0F0F0F",
    theme_color: "#0F0F0F",
    lang: s.default_locale ?? "tr",
    dir: "auto",
    categories: ["news", "magazines"],
    icons: [
      { src: "/icon/bildirim-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon/bildirim-512.png", sizes: "512x512", type: "image/png" },
      /*
       * ⚠ `maskable` AYRI GİRDİ OLMAK ZORUNDA.
       *   Aynı girdiye "any maskable" yazmak Android'de
       *   ikonu kırpıyor; ayrı girdi, sistemin doğru olanı
       *   seçmesini sağlıyor.
       */
      {
        src: "/icon/bildirim-512.png", sizes: "512x512",
        type: "image/png", purpose: "maskable",
      },
    ],
  };
}
