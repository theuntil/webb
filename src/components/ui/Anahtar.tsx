"use client";

/**
 * ANAHTAR — açık/kapalı satırı (role="switch").
 *
 * ⚠ YÖN DİLDEN BAĞIMSIZ: düğme `translateX` ile değil, rayın içinde
 *   `justify-content` ile kayıyor; Arapçada (sağdan sola) kendiliğinden
 *   doğru tarafa gidiyor.
 */
export default function Anahtar({
  acik, onDegis, baslik, aciklama, mesgul = false, kimlik,
}: {
  acik: boolean;
  onDegis: (v: boolean) => void;
  baslik: string;
  aciklama?: string;
  mesgul?: boolean;
  kimlik?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      id={kimlik}
      aria-checked={acik}
      aria-busy={mesgul || undefined}
      disabled={mesgul}
      onClick={() => onDegis(!acik)}
      style={{
        width: "100%", display: "flex", alignItems: "center", gap: 14,
        padding: 0, border: 0, background: "none", font: "inherit", color: "inherit",
        cursor: mesgul ? "progress" : "pointer", textAlign: "start",
        /* `.kb-acc button` tek satır + ortalı yapıyor; açıklama uzun dillerde taşmasın */
        whiteSpace: "normal", justifyContent: "flex-start", borderRadius: 0, lineHeight: 1.3,
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 14.5, fontWeight: 700 }}>{baslik}</span>
        {aciklama && (
          <span style={{ display: "block", marginTop: 3, fontSize: 12.5, lineHeight: 1.45, color: "var(--mu)" }}>
            {aciklama}
          </span>
        )}
      </span>
      <span
        aria-hidden
        style={{
          flex: "none", display: "flex", width: 48, height: 29, borderRadius: 999, padding: 3,
          justifyContent: acik ? "flex-end" : "flex-start",
          background: acik ? "var(--ac2)" : "var(--s3)",
          opacity: mesgul ? 0.6 : 1,
          transition: "background .18s",
        }}
      >
        <span style={{
          display: "block", width: 23, height: 23, borderRadius: "50%",
          background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.2)",
        }} />
      </span>
    </button>
  );
}
