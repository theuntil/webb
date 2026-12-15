import Chevron from "./Chevron";

/** Prototipteki bölüm başlığı: h2 + ok, gap 10, alt boşluk 14 */
export default function SectionHead({
  title, more, moreLabel,
}: {
  title: string;
  more?: string;
  moreLabel?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
      <h2 style={{ overflowWrap: "anywhere", fontSize: 20, lineHeight: "24px", fontWeight: 700 }}>
        {title}
      </h2>
      <Chevron href={more} title={moreLabel} />
    </div>
  );
}
