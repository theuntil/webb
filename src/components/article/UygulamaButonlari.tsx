"use client";
import { useEffect, useState } from "react";
import { publicConfig } from "@/lib/config";
import { useSozluk } from "@/i18n/SozlukBaglami";
import MagazaLogosu from "@/components/site/MagazaLogosu";

/* ══════════════════════════════════════════════════════════════
   UYGULAMA MAĞAZASI DÜĞMELERİ

   ┌─ CİHAZA GÖRE ⚠️ ──────────────────────────────────────────┐
   │ Android'de yalnızca Google Play, iPhone'da yalnızca App    │
   │ Store, masaüstünde ikisi birden.                            │
   │                                                              │
   │ iPhone kullanıcısına Play Store düğmesi göstermek boşa yer │
   │ kaplamaktan öte — basınca indiremeyeceği bir sayfaya       │
   │ gidiyor.                                                     │
   └──────────────────────────────────────────────────────────────┘

   ┌─ CİHAZ İSTEMCİDE BELİRLENİYOR ⚠️ ─────────────────────────┐
   │ Sunucu tarafında yapılsaydı önbelleğe alınan sayfa yanlış  │
   │ düğmeyi taşırdı: ilk isteği Android yapmışsa herkes Play   │
   │ Store görürdü.                                               │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export default function UygulamaButonlari({
  appStore, playStore, appBadge, playBadge,
}: {
  appStore: string | null;
  playStore: string | null;
  /**
   * Yüklenmiş rozet görselleri.
   *
   * ⚠ Apple ve Google'ın rozetleri marka kurallarına tabi;
   * kendi çizimimiz kural dışı kalabiliyor. Panelden resmî
   * rozet yüklenince o kullanılıyor, yoksa gömülü çizim.
   */
  appBadge?: string | null;
  playBadge?: string | null;
}) {
  const d = useSozluk();
  const [cihaz, setCihaz] = useState<"ios" | "android" | "masaustu" | null>(null);
  const cdn = publicConfig().cdnBase.replace(/\/+$/, "");
  const rozet = (k: string | null | undefined) => (k ? `${cdn}/${k}` : null);

  useEffect(() => {
    const ua = navigator.userAgent;
    setCihaz(
      /iPhone|iPad|iPod/.test(ua) ? "ios"
      : /Android/.test(ua) ? "android"
      : "masaustu",
    );
  }, []);

  /* Cihaz bilinene kadar çizme: yanlış düğme bir an görünmesin */
  if (!cihaz) return null;

  const ios = cihaz !== "android" && appStore;
  const android = cihaz !== "ios" && playStore;
  if (!ios && !android) return null;

  /*
   * ⚠ HER ZAMAN DÜĞME.
   *
   * Rozet yüklenince yalnızca resim gösteriliyordu ve minicik
   * kalıyordu. Artık yüklenen görsel düğmenin İKONU olarak
   * kullanılıyor; yazı ve indirme oku her hâlükârda yerinde.
   */
  /*
   * 54 · ZEMİN SINIFTA (globals.css › .kb-magaza-dugme): telefonda haber gövdesi sayfa
   * zemininde, düğme beyaz (gri zeminde gri düğme yokmuş gibi duruyordu); masaüstünde
   * gövde beyaz kart, düğme sayfa zemini tonunda — sesli dinleme kutusuyla aynı.
   */
  const kutu: React.CSSProperties = {
    display: "inline-flex", alignItems: "center", gap: 12,
    /* İç dolgu geniş: düğme sıkışık duruyordu */
    height: 52, padding: "0 26px", borderRadius: 18,
    color: "var(--tx)",
    textDecoration: "none", whiteSpace: "nowrap",
    border: "1px solid var(--bd-kart)",
  };

  const yaziKutu: React.CSSProperties = {
    display: "flex", flexDirection: "column",
    alignItems: "flex-start", lineHeight: 1.15,
  };
  const ustYazi: React.CSSProperties = { fontSize: 9.5, color: "var(--mu)", fontWeight: 600 };
  const altYazi: React.CSSProperties = { fontSize: 13.5, fontWeight: 800, letterSpacing: "-.01em" };

  /** Sağdaki minik indirme oku */
  const indirOk = (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.1"
      strokeLinecap="round" strokeLinejoin="round"
      style={{ opacity: 0.5, marginInlineStart: 2 }} aria-hidden>
      <path d="M12 3v12" />
      <path d="m7 11 5 5 5-5" />
      <path d="M4 20h16" />
    </svg>
  );

  return (
    <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
      {ios && (
        <a href={appStore!} target="_blank" rel="noopener noreferrer"
          className="kb-magaza-dugme" style={kutu} aria-label="App Store">
          {/* 54: App Store'un kendi logosu (Apple logosu değil) */}
          {rozet(appBadge) ? (
            <img src={rozet(appBadge)!} alt=""
              style={{ height: 20, width: "auto", flexShrink: 0 }} />
          ) : (
            <MagazaLogosu tur="ios" boyut={22} />
          )}
          <span style={yaziKutu}>
            <span style={ustYazi}>{d.common.download}</span>
            <span style={altYazi}>App Store</span>
          </span>
          {indirOk}
        </a>
      )}

      {android && (
        <a href={playStore!} target="_blank" rel="noopener noreferrer"
          className="kb-magaza-dugme" style={kutu} aria-label="Google Play">
          {rozet(playBadge) ? (
            <img src={rozet(playBadge)!} alt=""
              style={{ height: 20, width: "auto", flexShrink: 0 }} />
          ) : (
            <MagazaLogosu tur="android" boyut={20} />
          )}
          <span style={yaziKutu}>
            <span style={ustYazi}>{d.common.download}</span>
            <span style={altYazi}>Google Play</span>
          </span>
          {indirOk}
        </a>
      )}
    </div>
  );
}
