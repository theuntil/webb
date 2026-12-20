"use client";
import { nextIcHatasiMi } from "@/lib/next-hata";
import type { HataMetni } from "@/i18n/SozlukBaglami";

/* ═══════════════════════════════════════════════════════════
   ⚠ BU DOSYA SÖZLÜĞE ERİŞEMİYOR.

   `global-error.tsx` KÖK DÜZENİN YERİNE geçiyor: üstünde ne
   `[locale]/layout.tsx` ne `SozlukSaglayici` çalışıyor, ve
   istemci bileşeni olduğu için `getDictionary` (server-only)
   da çağrılamıyor.

   yama 314: diller panelden geldiği için metinler artık kodda
   dört dil olarak GÖMÜLÜ DEĞİL. `SozlukSaglayici` her çizimde
   okurun dilindeki dört cümleyi (`common.errorTitle`,
   `common.errorBodyFatal`, `common.retry`, `common.home`,
   `common.errorCode`) ve sayfanın yönünü tarayıcıda saklıyor;
   çökme anında bu ekran onları okuyor. Saklanmamışsa (uygulama
   ilk çizimde çöktüyse) Türkçe — aşağıdaki TURKCE, tr.json ile
   aynı olmalı.
   ═══════════════════════════════════════════════════════════ */

/** Türkçe (temel dil) — okurun dilindeki metin tarayıcıda saklanmışsa o kullanılıyor */
const TURKCE: HataMetni = {
  dil: "tr",
  yon: "ltr",
  baslik: "Bir şeyler ters gitti",
  govde: "Sayfa yüklenirken beklenmedik bir hata oluştu. "
    + "Tekrar denemek isteyebilirsin.",
  tekrar: "Tekrar dene",
  anasayfa: "Ana sayfa",
  hataKodu: "Hata kodu:",
};

/**
 * Okurun dilindeki metin (yama 314: diller panelden — SozlukSaglayici her çizimde
 * sözlükten saklıyor). Saklanmamışsa (çökme ilk çizimdeyse) Türkçe.
 *
 * ⚠ `window` DENETLENİYOR.
 *   Hata ekranı sunucuda da çizilebiliyor; `window` orada yok ve
 *   erişmek ekranın kendisini çökertirdi.
 */
function metinBul(): HataMetni {
  if (typeof window === "undefined") return TURKCE;
  const m = (window as unknown as { __KB_HATA_METNI?: HataMetni }).__KB_HATA_METNI;
  return m && typeof m.baslik === "string" ? m : TURKCE;
}

/* ══════════════════════════════════════════════════════════════
   GENEL HATA YAKALAYICI

   ┌─ SON SAVUNMA HATTI ⚠️ ─────────────────────────────────────┐
   │ Kök düzende bir hata olursa Next.js varsayılan ekranı      │
   │ gösteriyor:                                                   │
   │   "Application error: a client-side exception has occurred"│
   │                                                              │
   │ Okur için hiçbir anlamı yok ve siteden çıkış yolu da      │
   │ sunmuyor.                                                     │
   └──────────────────────────────────────────────────────────────┘

   ⚠ KENDİ `<html>` VE `<body>` ETİKETLERİ ŞART.
   Bu bileşen kök düzenin YERİNE geçiyor; onları yazmazsa
   sayfa hiç çizilmiyor.

   ⚠ İSTEMCİ BİLEŞENİ OLMALI.
   Hata sınırları yalnızca istemcide çalışıyor.
   ══════════════════════════════════════════════════════════════ */

export default function GlobalError({
  error, reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  /*
   * ┌─ 404 BURAYA DA DÜŞMEMELİ ⚠️ ───────────────────────────────┐
   * │ Bu sınırda muhafız HİÇ YOKTU. Kök katmanda bir           │
   * │ `notFound()` olduğunda okur 404 yerine bu ekranı         │
   * │ görüyordu — kullanıcının bildirdiği "Bir şeyler ters     │
   * │ gitti" ekranı tam olarak burasıydı.                       │
   * │                                                              │
   * │ Next'in akış hataları yeniden fırlatılıyor; 404 ve        │
   * │ yönlendirme kendi ekranlarını çiziyor.                    │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (nextIcHatasiMi(error)) throw error;

  const m = metinBul();

  return (
    /*
     * ⚠ `lang` SABİT "tr" İDİ, `dir` HİÇ YOKTU.
     *   Arapça okur bu ekranda soldan sağa bir arayüz ve
     *   Türkçe işaretli bir belge görüyordu.
     */
    <html lang={m.dil} dir={m.yon}>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, -apple-system, sans-serif",
          background: "#0B0D0F",
          color: "#fff",
          padding: 24,
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <div style={{ fontSize: 44, marginBottom: 18 }}>⚠️</div>

          <h1 style={{ fontSize: 22, margin: "0 0 10px", fontWeight: 700 }}>
            {m.baslik}
          </h1>

          <p style={{ opacity: 0.7, lineHeight: 1.6, margin: "0 0 26px" }}>
            {m.govde}
          </p>

          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button
              onClick={reset}
              style={{
                padding: "12px 22px",
                borderRadius: 999,
                border: "none",
                background: "#fff",
                color: "#0B0D0F",
                fontWeight: 600,
                fontSize: 15,
                cursor: "pointer",
              }}
            >
              {m.tekrar}
            </button>

            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- kök düzen çöktüğünde istemci yönlendirici yok; tam yükleme şart */}
            <a
              href="/"
              style={{
                padding: "12px 22px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.2)",
                color: "#fff",
                textDecoration: "none",
                fontWeight: 600,
                fontSize: 15,
              }}
            >
              {m.anasayfa}
            </a>
          </div>

          {/*
            ⚠ `digest` GÖSTERİLİYOR.
            Sunucu günlüğünde aynı kod geçiyor; okur bunu
            iletirse hata hemen bulunuyor.
          */}
          {error.digest && (
            <p style={{ marginTop: 22, fontSize: 12, opacity: 0.4 }}>
              {m.hataKodu} {error.digest}
            </p>
          )}
        </div>
      </body>
    </html>
  );
}
