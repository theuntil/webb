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

/* 53: kök 404'ün kuralları (tema renkleri dahil; sitenin stil dosyası bu düzeyde yüklenmiyor) */
const KOK_404_STIL = `
:root{--bg:#FFFFFF;--tx:#111619;--mu:#66757C;--s2:#F0F2F4;--s3:#E6E9EC;color-scheme:light}
:root[data-theme="dark"]{--bg:#0F0F0F;--tx:#EFF3F4;--mu:#8FA1A9;--s2:#1D1D1D;--s3:#262626;color-scheme:dark}
.kb-k404{margin:0;min-height:100dvh;display:grid;place-items:center;padding:40px 20px;box-sizing:border-box;background:var(--bg);color:var(--tx);
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;-webkit-font-smoothing:antialiased}
.kb-k404-ic{display:flex;flex-direction:column;align-items:center;max-width:520px}
.kb-k404-simge{position:relative;display:grid;place-items:center;width:160px;height:184px;margin-bottom:18px}
.kb-k404-simge img{width:160px;height:160px;display:block;animation:kbK404Yuz 3.4s ease-in-out infinite}
.kb-k404-golge{position:absolute;left:50%;bottom:0;width:96px;height:14px;margin-left:-48px;border-radius:50%;
  background:radial-gradient(closest-side,rgb(14 15 12 / .22),transparent);animation:kbK404Golge 3.4s ease-in-out infinite}
:root[data-theme="dark"] .kb-k404-golge{background:radial-gradient(closest-side,rgb(0 0 0 / .6),transparent)}
@keyframes kbK404Yuz{0%,100%{transform:translateY(0)}50%{transform:translateY(-16px)}}
@keyframes kbK404Golge{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.72);opacity:.55}}
.kb-k404-kod{margin:0 0 8px;font-size:14px;font-weight:700;letter-spacing:.12em;color:var(--mu)}
.kb-k404-baslik{margin:0 0 28px;font-size:clamp(34px,6vw,56px);line-height:1.02;font-weight:800;letter-spacing:-.025em}
.kb-k404-dugme{display:inline-flex;align-items:center;justify-content:center;height:48px;padding:0 26px;border-radius:999px;
  background:var(--tx);color:var(--bg);font-size:16px;font-weight:600;text-decoration:none;transition:opacity .15s ease,transform .12s ease}
.kb-k404-dugme:hover{opacity:.88}.kb-k404-dugme:active{transform:scale(.97)}
.kb-k404-dugme:focus-visible{outline:3px solid var(--tx);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.kb-k404-simge img,.kb-k404-golge{animation:none}}
`;

/*
 * ⚠ DİL BAŞLIKTAN OKUNUYOR.
 *   Bu dosya `[locale]` ağacının DIŞINDA; ne params ne de
 *   düzenin sözlüğü var. `proxy.ts` her istekte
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
      <body className="kb-k404">
        {/* 53: Wise — yüzen 3B büyüteç, büyük başlık, yuvarlak düğme (sitenin stil dosyası bu düzeyde yok: kurallar burada) */}
        <style dangerouslySetInnerHTML={{ __html: KOK_404_STIL }} />
        <YapilandirmaYukle deger={istemciYapilandirmasi()} />
        <main className="kb-k404-ic">
          <span className="kb-k404-simge" aria-hidden>
            <img src="/posta/ikon/search.png" alt="" width={160} height={160} />
            <span className="kb-k404-golge" />
          </span>
          <p className="kb-k404-kod">404</p>
          <h1 className="kb-k404-baslik">{d.common.notFound}</h1>
          <Link href={href(dil, "home")} className="kb-k404-dugme">{d.common.goHome}</Link>
        </main>
      </body>
    </html>
  );
}
