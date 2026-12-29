import { Skeleton } from "@/components/ui/Skeleton";

/**
 * 37: sayfa yüklenirken iskelet (Wise düzeni: kenarlıksız kartlar, büyük yarıçap). Gezinmede içerik gelene dek
 * görünür; düzen kaymasın diye gerçek sayfanın oranlarına yakın.
 *   liste  → başlık + manşet + kart ızgarası (kategori, konu, arama)
 *   hizmet → simge ve başlık + büyük kart + satırlar (hizmet sayfaları)
 */
export default function SayfaIskeleti({ tur = "liste" }: { tur?: "liste" | "hizmet" }) {
  const kart = { background: "var(--s1)", borderRadius: 24, padding: 24 } as const;
  return (
    <div style={{ padding: "var(--g) var(--gut) 48px" }} aria-busy="true" aria-live="polite">
      {tur === "hizmet" ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22 }}>
            <Skeleton w={48} h={48} r={999} />
            <Skeleton w={220} h={34} r={12} />
          </div>
          <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}>
            <div style={kart}>
              <Skeleton w="40%" h={18} />
              <Skeleton w="60%" h={44} r={12} style={{ marginTop: 14 }} />
              <Skeleton h={240} r={16} style={{ marginTop: 18 }} />
            </div>
            <div style={kart}>
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0" }}>
                  <Skeleton w={40} h={40} r={999} />
                  <div style={{ flex: 1 }}><Skeleton w="55%" h={15} /><Skeleton w="35%" h={12} style={{ marginTop: 8 }} /></div>
                  <Skeleton w={72} h={16} />
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <Skeleton w={240} h={36} r={12} />
          <Skeleton h={360} r={24} style={{ marginTop: 22 }} />
          <div style={{ display: "grid", gap: "var(--g)", marginTop: 22, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))" }}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i}>
                <Skeleton h={150} r={16} />
                <Skeleton h={14} style={{ marginTop: 12 }} />
                <Skeleton h={14} w="70%" style={{ marginTop: 8 }} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** 37: Piyasalar içeriği gelene dek (başlık ve kabuk zaten çizili): grafik, çevirici, liste */
/** 44: piyasa sayfasının yeni düzeniyle aynı ölçü (grafik+çevirici eşit satır, öne çıkanlar 3×2, tam genişlik bölüm) */
export function PiyasaIskeleti() {
  return (
    <div aria-busy="true" aria-live="polite" className="kb-pz-isk">
      <div className="kb-pz-isk-ust">
        <div className="kb-hz-kart">
          <div style={{ display: "flex", gap: 8 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} w={76} h={40} r={999} />)}</div>
          <Skeleton w="38%" h={44} r={12} style={{ marginTop: 18 }} />
          <Skeleton h={260} r={16} style={{ marginTop: 18 }} />
        </div>
        <div className="kb-hz-kart">
          <Skeleton w="40%" h={22} />
          <Skeleton h={76} r={18} style={{ marginTop: 16 }} />
          <Skeleton h={76} r={18} style={{ marginTop: 44 }} />
        </div>
      </div>
      <div className="kb-pz-isk-one">
        {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} h={150} r={24} />)}
      </div>
      <div className="kb-hz-kart">
        <Skeleton w="30%" h={22} />
        <div className="kb-pz-isk-liste">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} h={44} r={14} />)}
        </div>
      </div>
    </div>
  );
}
