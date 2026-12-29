"use client";
import React from "react";

/**
 * 37: PİYASALAR — BÜYÜK GRAFİK (Wise düzeni)
 *
 * Seçilen kurun günlük kapanış serisi; aralık (1 hafta … 1 yıl) ve kur hap düğmelerle seçilir. Grafik SVG,
 * çizgi kalınlığı ölçekten bağımsız; üzerine gelince (ya da ok tuşlarıyla) gün ve değer görünür. Dönemin
 * yönüne göre yeşil ya da kırmızı. Veri sunucudan (botun yazdığı seri); tarayıcı dışarıya istek atmaz.
 */

export interface GrafikNokta { tarih: string; deger: number }
export interface GrafikSerisi { kod: string; ad: string; bayrak: string | null; noktalar: GrafikNokta[]; deger: number | null; pct: number | null }
export interface GrafikEtiketleri {
  araliklar: ReadonlyArray<readonly [number, string]>;
  yuksek: string; dusuk: string; donem: string; bos: string; dil: string; secim: string;
}

const G = 640, Y = 240, UST = 12, ALT = 12;

function bicim(n: number, dil: string, basamak = 4): string {
  return n.toLocaleString(dil, { minimumFractionDigits: 2, maximumFractionDigits: basamak });
}
function tarihBicim(t: string, dil: string, yil = false): string {
  const d = new Date(`${t}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return t;
  return d.toLocaleDateString(dil, yil ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" });
}

export default function PiyasaGrafik({ seriler, e }: { seriler: GrafikSerisi[]; e: GrafikEtiketleri }) {
  const kullanilir = seriler.filter((s) => s.noktalar.length > 1);
  const [kod, setKod] = React.useState(kullanilir[0]?.kod ?? "");
  const [gun, setGun] = React.useState<number>(e.araliklar[1]?.[0] ?? 30);
  const [imlec, setImlec] = React.useState<number | null>(null);
  const kutu = React.useRef<SVGSVGElement | null>(null);

  const seri = kullanilir.find((s) => s.kod === kod) ?? kullanilir[0] ?? null;
  const noktalar = React.useMemo(() => {
    if (!seri) return [];
    const son = seri.noktalar[seri.noktalar.length - 1];
    const sinir = new Date(`${son.tarih}T12:00:00Z`).getTime() - gun * 86_400_000;
    const k = seri.noktalar.filter((n) => new Date(`${n.tarih}T12:00:00Z`).getTime() >= sinir);
    return k.length > 1 ? k : seri.noktalar.slice(-2);
  }, [seri, gun]);

  if (!seri || noktalar.length < 2) {
    return <section className="kb-pz-kart kb-pz-grafik" aria-label={e.secim}><p className="kb-pz-bos">{e.bos}</p></section>;
  }

  const degerler = noktalar.map((n) => n.deger);
  const enAz = Math.min(...degerler), enCok = Math.max(...degerler);
  const pay = (enCok - enAz) * 0.08 || enCok * 0.01 || 1;
  const alt = enAz - pay, ust = enCok + pay;
  const x = (i: number) => (i / (noktalar.length - 1)) * G;
  const y = (v: number) => UST + (1 - (v - alt) / (ust - alt)) * (Y - UST - ALT);
  const cizgi = noktalar.map((n, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(n.deger).toFixed(2)}`).join(" ");
  const alan = `${cizgi} L${G},${Y} L0,${Y} Z`;
  const ilk = noktalar[0].deger, son = noktalar[noktalar.length - 1].deger;
  const donemPct = ilk ? ((son - ilk) / ilk) * 100 : 0;
  const artis = donemPct >= 0;
  const renk = artis ? "var(--ac2)" : "var(--dn)";
  const secili = imlec !== null ? noktalar[Math.min(imlec, noktalar.length - 1)] : null;
  const gosterilen = secili?.deger ?? seri.deger ?? son;

  const tasi = (istemciX: number) => {
    const r = kutu.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return;
    const oran = Math.min(1, Math.max(0, (istemciX - r.left) / r.width));
    setImlec(Math.round(oran * (noktalar.length - 1)));
  };
  const tus = (ev: React.KeyboardEvent) => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight" && ev.key !== "Home" && ev.key !== "End") return;
    ev.preventDefault();
    setImlec((i) => {
      const s = noktalar.length - 1;
      if (ev.key === "Home") return 0;
      if (ev.key === "End") return s;
      const b = i ?? s;
      return Math.min(s, Math.max(0, b + (ev.key === "ArrowLeft" ? -1 : 1)));
    });
  };

  return (
    <section className="kb-pz-kart kb-pz-grafik" aria-label={e.secim}>
      <div className="kb-pz-haplar" role="tablist" aria-label={e.secim}>
        {kullanilir.map((s) => (
          <button key={s.kod} type="button" role="tab" aria-selected={s.kod === seri.kod} className="kb-pz-hap"
            onClick={() => { setKod(s.kod); setImlec(null); }}>
            {s.bayrak ? <img src={s.bayrak} alt="" width={20} height={20} /> : null}
            {s.kod}
          </button>
        ))}
      </div>

      <div className="kb-pz-deger">
        <span className="kb-pz-ad">{seri.ad}</span>
        <strong className="kb-pz-buyuk">₺{bicim(gosterilen, e.dil)}</strong>
        <span className="kb-pz-alt">
          {secili ? (
            <span>{tarihBicim(secili.tarih, e.dil, true)}</span>
          ) : (
            <span className="kb-pz-degisim" data-yon={artis ? "artis" : "dusus"}>
              {artis ? "▲" : "▼"} %{Math.abs(donemPct).toLocaleString(e.dil, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          )}
          <span className="kb-pz-soluk">{e.donem}</span>
        </span>
      </div>

      <div className="kb-pz-cizim">
        <svg ref={kutu} viewBox={`0 0 ${G} ${Y}`} preserveAspectRatio="none" role="img" tabIndex={0}
          aria-label={`${seri.ad}: ${tarihBicim(noktalar[0].tarih, e.dil, true)} ₺${bicim(ilk, e.dil)} → ${tarihBicim(noktalar[noktalar.length - 1].tarih, e.dil, true)} ₺${bicim(son, e.dil)}`}
          onPointerMove={(ev) => tasi(ev.clientX)} onPointerDown={(ev) => tasi(ev.clientX)} onPointerLeave={() => setImlec(null)}
          onKeyDown={tus} onBlur={() => setImlec(null)}
          style={{ color: renk }}>
          <defs>
            <linearGradient id={`kb-pz-dolgu-${seri.kod}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity=".22" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={alan} fill={`url(#kb-pz-dolgu-${seri.kod})`} className="kb-pz-yol" />
          <path d={cizgi} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"
            vectorEffect="non-scaling-stroke" className="kb-pz-yol" />
          {secili !== null && imlec !== null ? (
            <line x1={x(imlec)} x2={x(imlec)} y1={0} y2={Y} stroke="var(--tx)" strokeOpacity=".35" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ) : null}
        </svg>
        {secili !== null && imlec !== null ? (
          <span className="kb-pz-nokta" style={{ left: `${(x(imlec) / G) * 100}%`, top: `${(y(secili.deger) / Y) * 100}%`, background: renk }} aria-hidden />
        ) : null}
        <span className="kb-pz-sinir kb-pz-sinir-ust" aria-hidden>{e.yuksek} ₺{bicim(enCok, e.dil)}</span>
        <span className="kb-pz-sinir kb-pz-sinir-alt" aria-hidden>{e.dusuk} ₺{bicim(enAz, e.dil)}</span>
      </div>

      <div className="kb-pz-eksen" aria-hidden>
        <span>{tarihBicim(noktalar[0].tarih, e.dil, gun > 200)}</span>
        <span>{tarihBicim(noktalar[noktalar.length - 1].tarih, e.dil, gun > 200)}</span>
      </div>

      <div className="kb-pz-segment" role="radiogroup" aria-label={e.donem}>
        {e.araliklar.map(([g, ad]) => (
          <button key={g} type="button" role="radio" aria-checked={gun === g} onClick={() => { setGun(g); setImlec(null); }}>{ad}</button>
        ))}
      </div>
    </section>
  );
}
