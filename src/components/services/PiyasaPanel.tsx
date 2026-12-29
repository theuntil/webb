import {
  piyasaHepsi, birimTl, kriptoBasamak, dovizSerisiTarihli, mcTeklifler, piyasaKaynakOzeti,
  type Kur, type Maden, type Kripto, type PiyasaKaynak,
} from "@/lib/piyasa/client";
import { fetchQuotes } from "@/lib/markets";
import { fiyatBasamak } from "@/lib/piyasa/sembol";
import { getSiteSettings } from "@/lib/settings";
import { t } from "@/lib/format";
import { varsayilanDil, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/get-dictionary";
import PiyasaGrafik, { type GrafikSerisi } from "@/components/services/piyasa/PiyasaGrafik";
import Cevirici, { type CeviriciBirimi } from "@/components/services/piyasa/Cevirici";

/* ══════════════════════════════════════════════════════════════
   PİYASALAR SAYFASI (37: Wise düzeni)

   Üstte büyük kur grafiği (1 hafta … 1 yıl, üzerine gelince gün ve
   değer) ve çevirici; altında öne çıkanlar ve bütün değerler kenarlıksız
   listelerde (bayrak, ad, değer, değişim hapı).

   ⚠ BÖLÜMLER BAĞIMSIZ: biri alınamazsa diğerleri yine görünür; boş
     bölüm basılmaz. Bayat veri açıkça söylenir.
   ══════════════════════════════════════════════════════════════ */

const MADEN_ANAHTAR = {
  altin: "gold", gumus: "silver", platin: "platinum", paladyum: "palladium",
} as const satisfies Record<string, keyof Dictionary["srv"]>;

function madenAdi(id: string, sz: Dictionary): string {
  const a = MADEN_ANAHTAR[id as keyof typeof MADEN_ANAHTAR];
  return a ? sz.srv[a] : id;
}

function tl(n: number, basamak = 2) {
  return n.toLocaleString("tr-TR", { minimumFractionDigits: basamak, maximumFractionDigits: basamak });
}

/** Para birimi → bayrak (public/assets/flags) */
const BAYRAK: Record<string, string> = {
  USD: "us", EUR: "eu", GBP: "gb", CHF: "ch", JPY: "jp", SAR: "sa", AUD: "au", CAD: "ca", CNY: "cn", RUB: "ru", AZN: "az",
  KWD: "kw", QAR: "qa", AED: "ae", DKK: "dk", SEK: "se", NOK: "no", BGN: "bg", RON: "ro", PKR: "pk", KRW: "kr", TRY: "tr",
};
function bayrak(kod: string): string | null {
  const k = kod.toUpperCase();
  /* "USDTRY=X", "EURUSD" gibi parite sembollerinde ilk para birimi */
  const b = BAYRAK[k] ?? (/^[A-Z]{6}(=X)?$/.test(k) ? BAYRAK[k.slice(0, 3)] : undefined);
  return b ? `/assets/flags/${b}.svg` : null;
}

/** Bayrağı olmayan değerlerin simgesi */
const SIMGE: Record<string, string> = { altin: "Au", gumus: "Ag", platin: "Pt", paladyum: "Pd", BTC: "₿", ETH: "Ξ" };

function Degisim({ pct }: { pct: number | null | undefined }) {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return <span className="kb-pz-degisim" data-yon="yok">—</span>;
  const artis = pct >= 0;
  return (
    <span className="kb-pz-degisim" data-yon={artis ? "artis" : "dusus"}>
      {artis ? "▲" : "▼"} %{Math.abs(pct).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
    </span>
  );
}

function Avatar({ kod, simge }: { kod: string; simge?: string }) {
  const b = bayrak(kod);
  if (b) return <img className="kb-pz-avatar" src={b} alt="" width={40} height={40} loading="lazy" decoding="async" />;
  const m = simge ?? kod.slice(0, 3).toUpperCase();
  return <span className="kb-pz-avatar" aria-hidden data-uzun={m.length > 2 ? "1" : undefined}>{m}</span>;
}

function Satir({ kod, ad, alt, deger, pct, simge }: { kod: string; ad: string; alt?: string | null; deger: string; pct?: number | null; simge?: string }) {
  return (
    <li className="kb-pz-satir">
      <Avatar kod={kod} simge={simge} />
      <span className="kb-pz-satir-ad">
        <strong>{ad}</strong>
        {alt ? <span>{alt}</span> : null}
      </span>
      <span className="kb-pz-satir-deger">
        <strong>{deger}</strong>
        <Degisim pct={pct} />
      </span>
    </li>
  );
}

function Bolum({ baslik, alt, children }: { baslik: string; alt?: string; children: React.ReactNode }) {
  return (
    <section className="kb-pz-kart kb-pz-bolum">
      <h2 className="kb-pz-baslik">{baslik}</h2>
      {alt ? <p className="kb-pz-not">{alt}</p> : null}
      <ul className="kb-pz-liste">{children}</ul>
    </section>
  );
}

/** Öne çıkan küçük kart (dönem değişimi ve kısa çizgi) */
function OneCikan({ kod, etiket, ad, deger, pct, simge, noktalar }: { kod: string; etiket?: string; ad: string; deger: string; pct?: number | null; simge?: string; noktalar?: number[] }) {
  const artis = (pct ?? 0) >= 0;
  let yol: string | null = null;
  if (noktalar && noktalar.length > 1) {
    const az = Math.min(...noktalar), cok = Math.max(...noktalar), ar = cok - az || 1;
    yol = noktalar.map((v, i) => `${i ? "L" : "M"}${((i / (noktalar.length - 1)) * 100).toFixed(1)},${(28 - ((v - az) / ar) * 26 - 1).toFixed(1)}`).join(" ");
  }
  return (
    <li className="kb-pz-one">
      <span className="kb-pz-one-ust"><Avatar kod={kod} simge={simge} /><span><strong>{etiket ?? kod}</strong><span>{ad}</span></span></span>
      <strong className="kb-pz-one-deger">{deger}</strong>
      <Degisim pct={pct} />
      {yol ? (
        <svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden className="kb-pz-one-cizgi" style={{ color: artis ? "var(--ac2)" : "var(--dn)" }}>
          <path d={yol} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
      ) : null}
    </li>
  );
}

/* 36: MarketCore varlık sınıflarının adları (panelde seçilen sınıflar sitede bu başlıklarla) */
const SINIF_ADI: Record<string, [string, string]> = {
  forex: ["Döviz", "Currencies"], crypto: ["Kripto", "Crypto"], metal: ["Madenler", "Metals"], bist: ["Borsa İstanbul", "Borsa Istanbul"],
  stock: ["Hisseler", "Stocks"], index: ["Endeksler", "Indices"], commodity: ["Emtia", "Commodities"], bond: ["Tahvil", "Bonds"],
  macro: ["Makro", "Macro"], fund: ["Fonlar", "Funds"], etf: ["ETF", "ETF"],
};

/** Büyük grafikteki kurlar (botun günlük serisi olanlar) */
const GRAFIK_KURLARI = ["USD", "EUR", "GBP", "CHF"];

export default async function PiyasaPanel({ locale }: { locale?: Locale } = {}) {
  const dil = locale ?? varsayilanDil();
  const sz = await getDictionary(dil);
  const tr = dil === "tr";
  const [veri, mc, kaynakOz, secilen] = await Promise.all([
    piyasaHepsi(), mcTeklifler().catch(() => null), piyasaKaynakOzeti().catch(() => null),
    getSiteSettings().then((a) => fetchQuotes(a.ticker_symbols, { grafik: false })).catch(() => []),
  ]);
  /* 78: panelde seçilen pariteler (EUR/USD) — başka hiçbir bölümde yer almıyordu */
  const pariteler = secilen.filter((q) => !q.sinif && /^[A-Z]{6}$/.test(q.kod ?? ""));
  /*
   * 73: bölümün altındaki not: panelde eklenen servisin adı ve verinin alındığı an ("Kaynak: MarketCore · 21:14").
   * Önceden sabit yazıyordu ("TCMB kur bülteni", "Borsa İstanbul · günlük kapanış"): veri başka servisten gelse de.
   * Kaynak bilinmiyorsa (yedek yol) yalnız tarih; yanlış ad yazılmaz.
   */
  const saat = (iso: string | null | undefined) => {
    if (!iso) return "";
    const z = new Date(iso);
    return Number.isNaN(z.getTime()) ? "" : z.toLocaleTimeString(tr ? "tr-TR" : dil, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  };
  const kaynakNotu = (k: PiyasaKaynak | null | undefined, tarih?: string | null) =>
    [k ? t(sz.srv.marketSource, { name: k.ad }) : "", tarih || saat(k?.alindi)].filter(Boolean).join(" · ") || undefined;

  /* panelde seçilen MarketCore değerleri, seçilen sınıfların başlıkları altında */
  const mcBolumler = mc ? (() => {
    const sira: string[] = [];
    for (const x of mc.data) { const s = x.sinif ?? "diger"; if (!sira.includes(s)) sira.push(s); }
    const izinli = mc.siniflar && mc.siniflar.length ? sira.filter((s) => mc.siniflar!.includes(s) || s === "diger") : sira;
    return izinli.map((s) => ({ sinif: s, ad: SINIF_ADI[s]?.[tr ? 0 : 1] ?? (tr ? "Diğer" : "Other"), satirlar: mc.data.filter((x) => (x.sinif ?? "diger") === s) }));
  })() : [];

  if (!veri && !mcBolumler.length && !pariteler.length) {
    return <p className="kb-pz-kart kb-pz-bos">{sz.srv.marketsUnavailable}</p>;
  }

  const kurlar: Kur[] = veri?.currencies?.data ?? [];
  const madenler: Maden[] = (veri?.metals?.data ?? []).filter((m) => !m.noData && typeof m.spot?.tryPerGram === "number");
  const kriptolar: Kripto[] = veri?.crypto?.data ?? [];
  const kurTl = (kod: string) => { const k = kurlar.find((x) => x.code?.toUpperCase() === kod); return k ? birimTl(k) : null; };

  /* büyük grafik: yıllık günlük seri (en çok 1,5 sn beklenir; gelmeyen kur listede yine görünür) */
  const seriler = new Map<string, { tarih: string; deger: number }[]>();
  await Promise.race([
    Promise.all(GRAFIK_KURLARI.map(async (kod) => {
      const s = await dovizSerisiTarihli(kod, 366).catch(() => []);
      if (s.length > 1) seriler.set(kod, s);
    })),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  const grafik: GrafikSerisi[] = GRAFIK_KURLARI.flatMap((kod) => {
    const n = seriler.get(kod);
    if (!n) return [];
    const k = kurlar.find((x) => x.code?.toUpperCase() === kod);
    return [{ kod, ad: k?.name ?? kod, bayrak: bayrak(kod), noktalar: n, deger: kurTl(kod), pct: k?.change?.pct ?? null }];
  });

  /* çevirici: TL karşılığı bilinen her birim */
  const birimler: CeviriciBirimi[] = [{ kod: "TRY", ad: sz.srv.turkishLira, bayrak: bayrak("TRY"), tl: 1 }];
  for (const k of kurlar) {
    const d = birimTl(k);
    if (d !== null && d > 0 && k.code) birimler.push({ kod: k.code.toUpperCase(), ad: k.name ?? k.code, bayrak: bayrak(k.code), tl: d });
  }
  const altin = madenler.find((m) => m.id === "altin");
  if (altin?.spot?.tryPerGram) birimler.push({ kod: "XAU", ad: sz.srv.gramGold, bayrak: null, tl: altin.spot.tryPerGram });
  for (const sym of ["BTC", "ETH"]) {
    const c = kriptolar.find((x) => x.symbol?.toUpperCase() === sym);
    if (c && typeof c.try === "number" && c.try > 0) birimler.push({ kod: sym, ad: c.name ?? sym, bayrak: null, tl: c.try });
  }

  /* öne çıkanlar: dolar, euro, sterlin, gram altın, popüler kripto */
  const oneCikan: React.ReactNode[] = [];
  for (const kod of ["USD", "EUR", "GBP"]) {
    const k = kurlar.find((x) => x.code?.toUpperCase() === kod);
    const d = k ? birimTl(k) : null;
    if (k && d !== null) {
      oneCikan.push(<OneCikan key={kod} kod={kod} ad={k.name ?? kod} deger={`₺${tl(d, d < 1 ? 4 : 2)}`} pct={k.change?.pct}
        noktalar={seriler.get(kod)?.slice(-30).map((n) => n.deger)} />);
    }
  }
  if (altin?.spot?.tryPerGram) {
    oneCikan.push(<OneCikan key="altin" kod="altin" etiket={sz.srv.gold} ad={sz.srv.gramGold} simge="Au" deger={`₺${tl(altin.spot.tryPerGram)}`} pct={altin.spot.changePct} />);
  }
  for (const sym of ["BTC", "ETH"]) {
    const c = kriptolar.find((x) => x.symbol?.toUpperCase() === sym);
    if (c && typeof c.try === "number") {
      oneCikan.push(<OneCikan key={sym} kod={sym} ad={c.name ?? sym} simge={SIMGE[sym]} deger={`₺${tl(c.try, kriptoBasamak(c.try))}`} pct={c.changePct24h} />);
    }
  }

  return (
    <div className="kb-pz">
      {veri?.stale ? <p className="kb-pz-uyari" role="status">{sz.srv.staleNotice}</p> : null}

      {grafik.length || birimler.length > 1 ? (
        <div className="kb-pz-ust">
          {grafik.length ? (
            <PiyasaGrafik seriler={grafik} e={{
              araliklar: [[7, sz.srv.chartRange1w], [30, sz.srv.chartRange1m], [90, sz.srv.chartRange3m], [365, sz.srv.chartRange1y]],
              yuksek: sz.srv.chartHigh, dusuk: sz.srv.chartLow, donem: sz.srv.chartPeriod, bos: sz.srv.chartEmpty, secim: sz.srv.chartPick,
              dil: tr ? "tr-TR" : dil,
            }} />
          ) : null}
          {birimler.length > 1 ? (
            <Cevirici birimler={birimler} e={{ baslik: sz.srv.converter, tutar: sz.srv.converterAmount, cevir: sz.srv.converterSwap, dil: tr ? "tr-TR" : dil }} />
          ) : null}
        </div>
      ) : null}

      {oneCikan.length ? (
        <section className="kb-pz-blok" aria-label={sz.home.featured}>
          <h2 className="kb-pz-baslik">{sz.home.featured}</h2>
          {/* 44: kutu sayısına göre simetrik ızgara (6 → 3×2, 4 → 2×2, 5 → 3+2 eşit genişlikte) */}
          <ul className="kb-pz-oneler" data-adet={oneCikan.length}>{oneCikan}</ul>
        </section>
      ) : null}

      <div className="kb-pz-izgara">
        {mcBolumler.length || pariteler.length ? (
          <Bolum baslik={sz.srv.watchlist} alt={mcBolumler.length ? kaynakNotu(kaynakOz?.watchlist) : undefined}>
            {pariteler.map((x) => (
              <Satir key={`pr-${x.kod}`} kod={x.kod!} ad={x.label} alt={`${x.kod!.slice(0, 3)}/${x.kod!.slice(3)}`} deger={tl(x.value, fiyatBasamak(x.value))} pct={x.changePercent} />
            ))}
            {mcBolumler.flatMap((b) => b.satirlar.map((x) => (
              <Satir key={`mc-${x.symbol}`} kod={x.symbol} ad={x.label} alt={`${b.ad} · ${x.symbol}`} deger={tl(x.price, Math.abs(x.price) < 1 ? 4 : 2)} pct={x.changePercent} />
            )))}
          </Bolum>
        ) : null}

        {kurlar.length > 0 ? (
          <Bolum baslik={sz.srv.currencies} alt={kaynakNotu(veri?.kaynaklar?.currencies, veri?.currencies?.date)}>
            {kurlar.map((k) => {
              const d = birimTl(k);
              if (d === null || !k.code) return null;
              return <Satir key={k.code} kod={k.code} ad={k.code.toUpperCase()} alt={k.name} deger={`₺${tl(d, d < 1 ? 4 : 2)}`} pct={k.change?.pct} />;
            })}
          </Bolum>
        ) : null}

        {madenler.length > 0 ? (
          <Bolum baslik={sz.srv.metals} alt={kaynakNotu(veri?.kaynaklar?.metals)}>
            {madenler.map((m) => (
              <Satir key={m.id} kod={m.id} simge={SIMGE[m.id]} ad={madenAdi(m.id, sz)} alt="gram" deger={`₺${tl(m.spot!.tryPerGram!)}`} pct={m.spot?.changePct} />
            ))}
          </Bolum>
        ) : null}

        {kriptolar.length > 0 ? (
          <Bolum baslik={sz.srv.crypto} alt={kaynakNotu(veri?.kaynaklar?.crypto)}>
            {kriptolar.map((c) => {
              const t = c.try;
              if (typeof t !== "number") return null;
              return <Satir key={c.symbol} kod={c.symbol} simge={SIMGE[c.symbol.toUpperCase()]} ad={c.symbol} alt={c.name} deger={`₺${tl(t, kriptoBasamak(t))}`} pct={c.changePct24h} />;
            })}
          </Bolum>
        ) : null}
      </div>

      <style>{PIYASA_BICEM}</style>
    </div>
  );
}

const PIYASA_BICEM = `
.kb-pz { display: flex; flex-direction: column; gap: 20px; }
.kb-pz-kart { background: var(--s1); border-radius: 28px; padding: 28px; min-width: 0; }
.kb-pz-baslik { margin: 0 0 16px; font-size: 20px; font-weight: 800; letter-spacing: -.02em; }
.kb-pz-not { margin: -10px 0 12px; font-size: 13.5px; color: var(--mu); }
.kb-pz-bos { color: var(--tx2); font-size: 15px; margin: 0; }
.kb-pz-uyari { margin: 0; padding: 14px 18px; border-radius: 16px; background: var(--s3); font-size: 14px; color: var(--tx2); }
/* 44: grafik ve çevirici aynı yükseklikte biter (simetrik satır) */
.kb-pz-ust { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 1000px) { .kb-pz-ust { grid-template-columns: minmax(0, 1.6fr) minmax(320px, 1fr); align-items: stretch; } }
@media (min-width: 1000px) { .kb-pz-ust > .kb-cv > h2 + * { margin-top: auto; } .kb-pz-ust > .kb-cv > :last-child { margin-bottom: auto; } }

.kb-pz-haplar { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: -2px -2px 18px; padding: 2px; }
.kb-pz-haplar::-webkit-scrollbar { display: none; }
.kb-pz-hap { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px 0 10px; border-radius: 999px; background: var(--s2); color: var(--tx); font-size: 14px; font-weight: 700; white-space: nowrap; flex: none; }
.kb-pz-hap img { width: 22px; height: 22px; border-radius: 999px; object-fit: cover; }
.kb-pz-hap:hover { background: var(--s3); }
.kb-pz-hap[aria-selected="true"] { background: var(--ac); color: var(--ac-fg); }
.kb-pz-deger { display: flex; flex-direction: column; gap: 4px; }
.kb-pz-ad { font-size: 14px; color: var(--tx2); font-weight: 600; }
.kb-pz-buyuk { font-size: clamp(34px, 5vw, 48px); line-height: 1.02; font-weight: 800; letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
.kb-pz-alt { display: flex; align-items: center; gap: 10px; min-height: 26px; font-size: 14px; color: var(--tx2); }
.kb-pz-soluk { color: var(--mu); }
.kb-pz-degisim { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 10px; border-radius: 999px; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
.kb-pz-degisim[data-yon="artis"] { background: color-mix(in srgb, var(--ac2) 14%, transparent); color: var(--ac2); }
.kb-pz-degisim[data-yon="dusus"] { background: color-mix(in srgb, var(--dn) 12%, transparent); color: var(--dn); }
.kb-pz-degisim[data-yon="yok"] { color: var(--mu); padding: 0; }
.kb-pz-cizim { position: relative; margin-top: 18px; height: clamp(220px, 30vw, 300px); }
.kb-pz-cizim svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; cursor: crosshair; touch-action: pan-y; border-radius: 12px; }
.kb-pz-cizim svg:focus-visible { outline-offset: 4px; }
.kb-pz-yol { transition: d .35s var(--gecis, ease); }
.kb-pz-nokta { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 999px; box-shadow: 0 0 0 3px var(--s1); pointer-events: none; }
.kb-pz-sinir { position: absolute; inset-inline-start: 0; font-size: 12px; font-weight: 600; color: var(--mu); background: color-mix(in srgb, var(--s1) 80%, transparent); padding: 2px 6px; border-radius: 8px; pointer-events: none; font-variant-numeric: tabular-nums; }
.kb-pz-sinir-ust { top: -4px; }
.kb-pz-sinir-alt { bottom: -4px; }
.kb-pz-eksen { display: flex; justify-content: space-between; margin-top: 10px; font-size: 12.5px; color: var(--mu); }
.kb-pz-segment { display: flex; gap: 4px; margin-top: 16px; padding: 4px; border-radius: 999px; background: var(--s2); width: fit-content; max-width: 100%; }
.kb-pz-segment button { height: 36px; min-width: 56px; padding: 0 14px; border-radius: 999px; font-size: 14px; font-weight: 700; color: var(--tx2); }
.kb-pz-segment button[aria-checked="true"] { background: var(--s1); color: var(--tx); box-shadow: 0 1px 3px rgb(0 0 0 / .12); }

.kb-cv { display: flex; flex-direction: column; gap: 6px; }
.kb-cv-satir { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 18px; border-radius: 18px; border: 1px solid var(--bd-alan); background: var(--s1); transition: border-color .15s ease, box-shadow .15s ease; }
.kb-cv-satir:focus-within { border-color: var(--tx); box-shadow: 0 0 0 1px var(--tx); }
.kb-cv-sonuc { background: var(--s2); border-color: transparent; }
.kb-cv-tutar { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.kb-cv-tutar > span { font-size: 13px; font-weight: 600; color: var(--tx2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kb-cv-tutar input, .kb-cv-tutar strong { width: 100%; min-width: 0; border: 0; outline: none; background: transparent; padding: 0; color: var(--tx); font: inherit; font-size: 28px; font-weight: 800; letter-spacing: -.03em; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-cv-secici { position: relative; display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 12px 0 10px; border-radius: 999px; background: var(--s3); flex: none; cursor: pointer; }
.kb-cv-secici img, .kb-cv-harf { width: 26px; height: 26px; border-radius: 999px; object-fit: cover; flex: none; }
.kb-cv-harf { display: grid; place-items: center; background: var(--s1); font-size: 11px; font-weight: 800; }
.kb-cv-secici select { appearance: none; -webkit-appearance: none; border: 0; background: transparent; color: var(--tx); font: inherit; font-size: 15px; font-weight: 700; padding: 0 22px 0 0; margin-inline-end: -20px; cursor: pointer; max-width: 92px; }
.kb-cv-secici select option { font-weight: 500; }
.kb-cv-secici svg { pointer-events: none; }
.kb-cv-orta { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 4px 6px; }
.kb-cv-oran { font-size: 13.5px; color: var(--tx2); font-weight: 600; font-variant-numeric: tabular-nums; }
.kb-cv-cevir { width: 44px; height: 44px; border-radius: 999px; display: grid; place-items: center; background: var(--ac); color: var(--ac-fg); flex: none; }

/* 44: öne çıkanlar 6 sütunlu ızgarada; kutu sayısına göre eşit paylaşım, artık kutu kalmaz */
.kb-pz-oneler { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; grid-template-columns: repeat(6, minmax(0, 1fr)); }
.kb-pz-oneler > li { grid-column: span 2; }
.kb-pz-oneler[data-adet="1"] > li { grid-column: 1 / -1; }
.kb-pz-oneler[data-adet="2"] > li, .kb-pz-oneler[data-adet="4"] > li { grid-column: span 3; }
.kb-pz-oneler[data-adet="5"] > li:nth-child(n + 4) { grid-column: span 3; }
@media (min-width: 701px) and (max-width: 999px) {
  .kb-pz-oneler > li, .kb-pz-oneler[data-adet] > li { grid-column: span 3; }
  .kb-pz-oneler[data-adet="1"] > li, .kb-pz-oneler[data-adet="3"] > li:last-child, .kb-pz-oneler[data-adet="5"] > li:last-child { grid-column: 1 / -1; }
}
@media (max-width: 700px) {
  .kb-pz-oneler, .kb-pz-oneler[data-adet] { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: 70%; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; margin-inline: calc(-1 * var(--gut)); padding-inline: var(--gut); scroll-padding-inline: var(--gut); gap: 12px; }
  .kb-pz-oneler > li, .kb-pz-oneler[data-adet] > li { grid-column: auto; }
  .kb-pz-oneler::-webkit-scrollbar { display: none; }
  .kb-pz-one { scroll-snap-align: start; }
}
.kb-pz-one { background: var(--s1); border-radius: 24px; padding: 22px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.kb-pz-one-ust { display: flex; align-items: center; gap: 12px; min-width: 0; }
.kb-pz-one-ust > span { display: flex; flex-direction: column; min-width: 0; }
.kb-pz-one-ust strong { font-size: 15.5px; }
.kb-pz-one-ust span span { font-size: 13px; color: var(--mu); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kb-pz-one-deger { font-size: 26px; font-weight: 800; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.kb-pz-one .kb-pz-degisim { align-self: flex-start; }
.kb-pz-one-cizgi { width: 100%; height: 36px; display: block; margin-top: auto; }

/* 44: bölümler tam genişlik, satırlar iki sütunda — yan yana farklı boyda kart kalmıyor */
.kb-pz-izgara { display: flex; flex-direction: column; gap: 20px; }
.kb-pz-liste { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); column-gap: 32px; }
@media (min-width: 760px) { .kb-pz-liste { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.kb-pz-satir { display: flex; align-items: center; gap: 14px; padding: 12px 10px; margin: 0 -10px; border-radius: 16px; transition: background-color .15s ease; }
@media (hover: hover) { .kb-pz-satir:hover { background: var(--s2); } }
.kb-pz-avatar { width: 40px; height: 40px; border-radius: 999px; flex: none; object-fit: cover; display: grid; place-items: center; background: var(--s3); color: var(--tx); font-size: 14px; font-weight: 800; }
.kb-pz-avatar[data-uzun] { font-size: 11px; }
.kb-pz-satir-ad { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.kb-pz-satir-ad strong { font-size: 15.5px; font-weight: 700; }
.kb-pz-satir-ad span { font-size: 13px; color: var(--mu); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kb-pz-satir-deger { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex: none; }
.kb-pz-satir-deger strong { font-size: 15.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
.kb-pz-satir-deger .kb-pz-degisim { height: 22px; padding: 0 8px; font-size: 12px; }
@media (max-width: 639px) {
  .kb-pz-kart { padding: 20px; border-radius: 24px; }
  .kb-pz-one { padding: 18px; border-radius: 20px; }
  .kb-cv-tutar input, .kb-cv-tutar strong { font-size: 24px; }
}
@media (max-width: 899px) { .kb-pz, .kb-pz-ust, .kb-pz-izgara { gap: 14px; } }
@media (prefers-reduced-motion: reduce) { .kb-pz-yol { transition: none; } }
`;
