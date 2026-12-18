import { Skeleton } from "@/components/ui/Skeleton";

/* ══════════════════════════════════════════════════════════════
   BOŞ İSKELET (41) — haber yokken ana sayfanın yerleşimi

   Henüz yayında haber yoksa (yeni kurulum, bot ilk turunu
   bitirmemiş) bölümler kaybolup altta "Yükleniyor… Sonuç
   bulunamadı" yazıyordu: sayfa yarım ve kırık görünüyordu.
   Artık her bölüm kendi ölçüsünde iskeletle duruyor; haber
   gelince aynı yere oturuyor (sayfa zıplamıyor).
   ══════════════════════════════════════════════════════════════ */

/** Manşet: aynı oran (kb-manset-iz), altta iki satır başlık */
export function HeroIskelet() {
  return (
    <div aria-hidden style={{ position: "relative", borderRadius: 16, overflow: "hidden" }}>
      <div className="kb-manset-iz kb-skel" style={{ background: "var(--s3)", borderRadius: 16 }} />
      <div style={{ position: "absolute", insetInline: 24, bottom: 24, display: "grid", gap: 10 }}>
        <Skeleton w="38%" h={14} r={999} style={{ background: "var(--s2)" }} />
        <Skeleton w="72%" h={26} r={10} style={{ background: "var(--s2)" }} />
        <Skeleton w="54%" h={26} r={10} style={{ background: "var(--s2)" }} />
      </div>
    </div>
  );
}

/** Haber kartı (FeatureGrid ile aynı oran ve satırlar) */
function KartIskeleti() {
  return (
    <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
      <Skeleton h="auto" r={12} style={{ aspectRatio: "267/152" }} />
      <Skeleton w="34%" h={12} style={{ marginTop: 12 }} />
      <Skeleton h={15} style={{ marginTop: 8 }} />
      <Skeleton w="78%" h={15} style={{ marginTop: 6 }} />
      <Skeleton w="28%" h={11} style={{ marginTop: 12 }} />
    </div>
  );
}

/** Öne çıkanlar ızgarası: masaüstünde üç sütun, dar ekranda kayar (FeatureGrid gibi) */
export function KartIskeletleri({ adet = 3 }: { adet?: number }) {
  return (
    <div aria-hidden data-feat="" data-hide-sb="" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "var(--g)" }}>
      {Array.from({ length: adet }, (_, i) => <KartIskeleti key={i} />)}
    </div>
  );
}

/** Kategori rayı: yatay kartlar (CategoryRail genişliğinde) */
export function RayIskeleti({ adet = 4 }: { adet?: number }) {
  return (
    <div aria-hidden data-hide-sb style={{ display: "flex", gap: "var(--g)", overflow: "hidden" }}>
      {Array.from({ length: adet }, (_, i) => (
        <div key={i} style={{ flex: "0 0 auto", width: "var(--cat-w)" }}><KartIskeleti /></div>
      ))}
    </div>
  );
}

/** "Gündem" modülü: başlık ve beş satır (küçük görsel + iki satır) */
export function GundemIskeleti({ baslik }: { baslik: string }) {
  return (
    <section className="kb-modul" aria-label={baslik}>
      <h2 className="kb-modul-baslik"><span>{baslik}</span></h2>
      <div aria-hidden style={{ display: "grid", gap: 14 }}>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Skeleton w={56} h={56} r={14} style={{ flex: "none" }} />
            <div style={{ flex: 1, minWidth: 0, display: "grid", gap: 7 }}>
              <Skeleton h={13} />
              <Skeleton w="64%" h={13} />
              <Skeleton w="36%" h={10} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** "Sana özel" akışı: görsel solda, metin sağda (kb-akis-kart ölçüsü) */
export function AkisIskeleti({ baslik, adet = 4 }: { baslik: string; adet?: number }) {
  return (
    <section aria-label={baslik}>
      <h2 style={{ margin: "0 0 16px", fontSize: 20, lineHeight: "24px", fontWeight: 700 }}>{baslik}</h2>
      <div aria-hidden className="kb-akis">
        {Array.from({ length: adet }, (_, i) => (
          <div key={i} className="kb-akis-kart">
            <span className="kb-a-gorsel kb-skel" />
            <div style={{ display: "grid", gap: 8, alignContent: "start", paddingTop: 2 }}>
              <Skeleton w="30%" h={12} />
              <Skeleton h={17} />
              <Skeleton w="82%" h={17} />
              <Skeleton w="40%" h={11} style={{ marginTop: 4 }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
