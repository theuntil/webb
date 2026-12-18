import { headers } from "next/headers";
import Link from "next/link";
import { configScript, istemciYapilandirmasi } from "@/lib/config";
import YapilandirmaYukle from "@/components/site/YapilandirmaYukle";
import { getDictionary } from "@/i18n/get-dictionary";
import { dilVar, varsayilanDil, isRtl, dilEtiketi, href, type Locale } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";
/**
 * 404 — KÖK
 *
 * ⚠ BU DOSYA OLMADAN NEXT'İN ÇIPLAK SAYFASI ÇIKIYOR.
 * Dil öneki olmayan ve middleware'in yönlendiremediği adresler
 * (`/olmayan-birsey` gibi) buraya düşüyor. Kendi `<html>`
 * gövdesini kuruyor çünkü `[locale]/layout.tsx` bu seviyede
 * çalışmıyor — header, footer ve tema değişkenleri burada yok.
 *
 * Tema betiği tekrarlanıyor: koyu tema seçmiş okur bu sayfada
 * bir kare beyaz ekran görmesin diye.
 *
 * ┌─ YAPILANDIRMA BETİĞİ DE BURADA ⚠️ ────────────────────────┐
 * │ `window.__KB_CONFIG` yalnızca `[locale]/layout.tsx`       │
 * │ içinde basılıyordu. Kök 404 o düzenin dışında kaldığı     │
 * │ için betik sayfaya hiç girmiyor, istemcide                 │
 * │ `supabaseBrowser()` fırlatıyor ve hata sınırı devreye     │
 * │ girip okura 404 yerine "Bir şeyler ters gitti" ekranını   │
 * │ gösteriyordu.                                               │
 * │                                                              │
 * │ Yalnızca ANON anahtar taşınıyor — zaten herkese açık bir  │
 * │ değer ve RLS koruması ona göre kurulu.                     │
 * └──────────────────────────────────────────────────────────────┘
 */
const temaBetigi = `
(function(){try{
  /*
   * ⚠ ÖNCE localStorage.
   * Bu sayfa statik üretiliyor, yani HTML'de tema yok. Çerez
   * silinmiş ama localStorage duruyorsa okurun seçimi yine de
   * biliniyor; sisteme düşmeden önce oraya bakılıyor.
   */
  var s = null; try { s = localStorage.getItem('kb-theme'); } catch (e) {}
  var c = document.cookie.match(/(?:^|; )kb-theme=(light|dark)/);
  var t = (s === 'light' || s === 'dark') ? s
        : c ? c[1]
        : (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.setAttribute('data-theme', t);
}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();
`;

/*
 * ⚠ DİL BAŞLIKTAN OKUNUYOR.
 *   Bu dosya `[locale]` ağacının DIŞINDA; ne params ne de
 *   düzenin sözlüğü var. `middleware.ts` her istekte
 *   `x-locale` koyuyor, sözlük oradan çözülüyor.
 */
export default async function KokNotFound() {
  const basliklar = await headers();
  const kod = basliklar.get("x-locale") ?? "";
  await dilKaydi();
  const dil: Locale = dilVar(kod) ? kod : varsayilanDil();
  const d = await getDictionary(dil);

  return (
    /*
     * ⚠ `lang` VE `dir` SABİT "tr" İDİ.
     *   Arapça okuyan ziyaretçi bu sayfada soldan sağa yazılmış
     *   bir arayüz ve `lang="tr"` görüyordu: ekran okuyucu
     *   metni Türkçe diye okuyor, tarayıcının çeviri önerisi de
     *   yanlış dili varsayıyor.
     */
    <html lang={dilEtiketi(dil)} dir={isRtl(dil) ? "rtl" : "ltr"} suppressHydrationWarning>
      <head>
        {/* nonce: tarayıcı değeri DOM'dan gizliyor; React geliştirme kipinde uyuşmazlık sayıyordu */}
        <script nonce={basliklar.get("x-nonce") ?? undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: configScript() }} />
        <script nonce={basliklar.get("x-nonce") ?? undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: temaBetigi }} />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: "40px 20px",
          background: "var(--bg, #0F0F0F)",
          color: "var(--tx, #EFF3F4)",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          textAlign: "center",
        }}
      >
        <YapilandirmaYukle deger={istemciYapilandirmasi()} />
        <div style={{ maxWidth: 420 }}>
          <p style={{
            fontSize: 12.5, fontWeight: 800, letterSpacing: ".1em",
            opacity: .55, margin: "0 0 10px",
          }}>
            404
          </p>
          <h1 style={{
            fontSize: 30, fontWeight: 800, letterSpacing: "-.01em",
            margin: "0 0 12px",
          }}>
            {d.common.notFound}
          </h1>
          <p style={{ fontSize: 15.5, lineHeight: 1.65, opacity: .7, margin: "0 0 26px" }}>
            {d.common.notFoundHintLong}
          </p>
          <Link
            href={href(dil, "home")}
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              padding: "13px 26px", borderRadius: 18,
              background: "var(--tx, #EFF3F4)", color: "var(--bg, #0F0F0F)",
              fontSize: 15, fontWeight: 700, textDecoration: "none",
            }}
          >
            {d.common.goHome}
          </Link>
        </div>
      </body>
    </html>
  );
}
