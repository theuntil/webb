"use client";
import React from "react";

/**
 * 37: PİYASALAR — ÇEVİRİCİ (Wise düzeni). Tutar ve iki birim; ortadaki düğme yönü çevirir. Oranlar sayfayla
 * gelen güncel TL karşılıklarından (birimin 1 adedi kaç TL); hesap tarayıcıda, istek yok.
 */

export interface CeviriciBirimi { kod: string; ad: string; bayrak: string | null; tl: number }
export interface CeviriciEtiketleri { baslik: string; tutar: string; cevir: string; dil: string }

function sayiOku(m: string): number | null {
  const t = m.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!/^\d*\.?\d*$/.test(t) || t === "" || t === ".") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
function yaz(n: number, dil: string): string {
  const m = Math.abs(n);
  const b = m === 0 ? 2 : m >= 100 ? 2 : m >= 1 ? 4 : m >= 0.01 ? 4 : 6;
  return n.toLocaleString(dil, { minimumFractionDigits: 2, maximumFractionDigits: b });
}

function Secici({ deger, birimler, degis, etiket }: { deger: string; birimler: CeviriciBirimi[]; degis: (k: string) => void; etiket: string }) {
  const b = birimler.find((x) => x.kod === deger);
  return (
    <label className="kb-cv-secici">
      {b?.bayrak ? <img src={b.bayrak} alt="" width={24} height={24} /> : <span className="kb-cv-harf" aria-hidden>{deger.slice(0, 2)}</span>}
      <select aria-label={etiket} value={deger} onChange={(e) => degis(e.target.value)}>
        {birimler.map((x) => <option key={x.kod} value={x.kod} title={x.ad}>{x.kod}</option>)}
      </select>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
    </label>
  );
}

export default function Cevirici({ birimler, e, ilk = "USD", ikinci = "TRY" }: { birimler: CeviriciBirimi[]; e: CeviriciEtiketleri; ilk?: string; ikinci?: string }) {
  const var1 = birimler.some((x) => x.kod === ilk) ? ilk : birimler[0]?.kod ?? "";
  const var2 = birimler.some((x) => x.kod === ikinci) && ikinci !== var1 ? ikinci : birimler.find((x) => x.kod !== var1)?.kod ?? "";
  const [kaynak, setKaynak] = React.useState(var1);
  const [hedef, setHedef] = React.useState(var2);
  const [tutar, setTutar] = React.useState("100");
  const [donus, setDonus] = React.useState(0);
  if (birimler.length < 2) return null;
  const a = birimler.find((x) => x.kod === kaynak), b = birimler.find((x) => x.kod === hedef);
  const n = sayiOku(tutar);
  const sonuc = a && b && n !== null && b.tl > 0 ? (n * a.tl) / b.tl : null;
  const oran = a && b && b.tl > 0 ? a.tl / b.tl : null;
  const cevir = () => { setKaynak(hedef); setHedef(kaynak); setDonus((d) => d + 180); };

  return (
    <section className="kb-pz-kart kb-cv" aria-label={e.baslik}>
      <h2 className="kb-pz-baslik">{e.baslik}</h2>
      <div className="kb-cv-satir">
        <label className="kb-cv-tutar">
          <span>{e.tutar}{a ? ` · ${a.ad}` : ""}</span>
          <input inputMode="decimal" autoComplete="off" spellCheck={false} value={tutar} maxLength={18}
            onChange={(ev) => setTutar(ev.target.value.replace(/[^\d.,\s]/g, ""))} />
        </label>
        <Secici deger={kaynak} birimler={birimler} degis={(k) => (k === hedef ? cevir() : setKaynak(k))} etiket={e.tutar} />
      </div>
      <div className="kb-cv-orta">
        <span className="kb-cv-oran">{oran !== null ? `1 ${kaynak} = ${yaz(oran, e.dil)} ${hedef}` : ""}</span>
        <button type="button" className="kb-cv-cevir" onClick={cevir} aria-label={e.cevir} title={e.cevir}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
            style={{ transform: `rotate(${donus}deg)`, transition: "transform .35s var(--gecis, ease)" }} aria-hidden>
            <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
          </svg>
        </button>
      </div>
      <div className="kb-cv-satir kb-cv-sonuc">
        <output className="kb-cv-tutar" aria-live="polite">
          <span>{b?.ad ?? hedef}</span>
          <strong>{sonuc !== null ? yaz(sonuc, e.dil) : "—"}</strong>
        </output>
        <Secici deger={hedef} birimler={birimler} degis={(k) => (k === kaynak ? cevir() : setHedef(k))} etiket={b?.ad ?? hedef} />
      </div>
    </section>
  );
}
