"use client";
import { useCocukModu } from "./CocukModu";
import { useSozluk } from "@/i18n/SozlukBaglami";
import { MenuAnahtarSatiri } from "./MenuParcalari";

/**
 * Çocuk modu anahtarı.
 *
 * Açıkken yalnız çocuklar için uygun olduğu doğrulanan haberler
 * açık kalır: "uygun değil" denenler ve henüz değerlendirilmemiş
 * olanlar (`cocuk_guvenli` null) örtülür, haber sayfasında içerik
 * bulanıklaştırılır (izin listesi — 31).
 */
export default function CocukSwitch({ etiket, gorunum }: {
  etiket?: boolean;
  /** 44: "satir" — mobil menüde Wise anahtar satırı */
  gorunum?: "satir";
}) {
  const { acik, hazir, degistir } = useCocukModu();
  const d = useSozluk();

  if (gorunum === "satir") {
    return <MenuAnahtarSatiri simge="heart" etiket={d.common.kidMode} acik={hazir && acik} degis={degistir} devreDisi={!hazir} />;
  }

  return (
    <button
      type="button"
      onClick={degistir}
      aria-pressed={acik}
      aria-label={acik ? d.common.kidModeDisable : d.common.kidModeEnable}
      title={acik ? d.common.kidModeOn : d.common.kidMode}
      style={{
        display: "inline-flex", alignItems: "center",
        gap: etiket ? 10 : 7,
        height: 38, padding: etiket ? "0 14px" : "0 11px",
        borderRadius: 999, border: "none", cursor: "pointer",
        background: acik ? "rgba(190,30,45,.14)" : "transparent",
        color: acik ? "#be1e2d" : "inherit",
        transition: "background .25s ease, color .25s ease",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "relative",
          width: 30, height: 17, borderRadius: 999, flexShrink: 0,
          background: acik ? "#be1e2d" : "var(--s3, rgba(128,128,128,.35))",
          transition: "background .28s cubic-bezier(.34,1.56,.64,1)",
        }}
      >
        <span
          style={{
            position: "absolute", top: 2.5, left: 2.5,
            width: 12, height: 12, borderRadius: "50%",
            background: "#fff",
            // Yay hissi: anahtar biraz taşıp yerine oturuyor
            transform: `translateX(${hazir && acik ? 13 : 0}px)`,
            transition: "transform .3s cubic-bezier(.34,1.56,.64,1)",
          }}
        />
      </span>
      <span style={{ fontSize: etiket ? 14.5 : 13, fontWeight: 600, whiteSpace: "nowrap" }}>
        {d.common.kidMode}
      </span>
    </button>
  );
}
