/* ══════════════════════════════════════════════════════════════
   ALAN GRAFİĞİ (mini) — 44

   Şeritteki piyasa kartı için: yumuşak çizgi, altında yönün renginde
   solan dolgu ve son değerde nokta (Wise kur grafiği gibi). Veri
   sağlayıcının günlük kapanış serisi; uydurma ara değer yok — çizgi
   yalnız noktalar arasında yumuşatılıyor (Catmull-Rom → Bézier).
   Renk günün yönünü izliyor (kartın yüzdesiyle aynı şeyi söylesin).
   ══════════════════════════════════════════════════════════════ */

/** Bu ölçekte okunabilir kalan en fazla nokta */
const EN_FAZLA = 30;

export default function AlanGrafik({
  points, yukari, width = 88, height = 40, kimlik,
}: {
  /** Günlük kapanış serisi (eskiden yeniye) */
  points: number[];
  /** Günün yönü: renk (yeşil/kırmızı) */
  yukari: boolean;
  width?: number;
  height?: number;
  /** Aynı sayfada birden çok grafik olursa dolgu tanımları karışmasın */
  kimlik: string;
}) {
  const seri = (points ?? []).filter((v) => Number.isFinite(v)).slice(-EN_FAZLA);
  if (seri.length < 2) return null;

  const az = Math.min(...seri);
  const cok = Math.max(...seri);
  const aralik = cok - az || 1;
  /* üstte ve altta nefes payı: nokta ve çizgi kenara yapışmasın */
  const ust = 4, alt = 3;
  const x = (i: number) => (i / (seri.length - 1)) * width;
  const y = (v: number) => ust + (1 - (v - az) / aralik) * (height - ust - alt);
  const p = seri.map((v, i) => [x(i), y(v)] as const);

  let cizgi = `M${p[0][0].toFixed(2)},${p[0][1].toFixed(2)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const k1x = b[0] + (c[0] - a[0]) / 6, k1y = b[1] + (c[1] - a[1]) / 6;
    const k2x = c[0] - (d[0] - b[0]) / 6, k2y = c[1] - (d[1] - b[1]) / 6;
    cizgi += ` C${k1x.toFixed(2)},${k1y.toFixed(2)} ${k2x.toFixed(2)},${k2y.toFixed(2)} ${c[0].toFixed(2)},${c[1].toFixed(2)}`;
  }
  const dolgu = `${cizgi} L${width},${height} L0,${height} Z`;
  const son = p[p.length - 1];
  const renk = yukari ? "var(--ac2)" : "var(--dn)";
  const gid = `kb-alan-${kimlik}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      focusable="false"
      className="kb-alan-grafik"
      style={{ color: renk, overflow: "visible" }}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={dolgu} fill={`url(#${gid})`} />
      <path d={cizgi} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={son[0]} cy={son[1]} r="3" fill="currentColor" stroke="var(--s1)" strokeWidth="1.5" />
    </svg>
  );
}
