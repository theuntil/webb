/* Hesabım listeleri (bildirimler, takip) yüklenirken gösterilen iskelet. */
export default function ListeIskeleti({ satir = 3 }: { satir?: number }) {
  return (
    <div aria-busy="true" style={{ display: "grid", gap: 14, padding: "14px 10px" }}>
      {Array.from({ length: satir }, (_, i) => (
        <div key={i} style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="kb-iskelet" style={{ width: 40, height: 40, borderRadius: 999, flexShrink: 0 }} />
          <span style={{ display: "grid", gap: 8, flex: 1 }}>
            <span className="kb-iskelet" style={{ display: "block", height: 12, width: "70%" }} />
            <span className="kb-iskelet" style={{ display: "block", height: 10, width: "40%" }} />
          </span>
        </div>
      ))}
    </div>
  );
}
