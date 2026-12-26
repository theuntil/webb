"use client";
import { useSyncExternalStore } from "react";
import { useSimdi } from "@/components/site/ZamanSaglayici";
import { ramazanDurumu, sayacMetni } from "@/lib/ramazan";

/**
 * NAMAZ VAKTİ — ŞERİT KARTI VE AYRINTI PANELİ (43)
 *
 * ⚠ SIRADAKİ VAKİT TARAYICIDA HESAPLANIYOR.
 *   Sunucu sıradakini çizim anında buluyordu; sayfa önbellekli
 *   olduğundan geçmiş bir vakit "sıradaki" kalabiliyordu ve yatsıdan
 *   sonra kart hiç görünmüyordu. Artık sayfanın "şimdi"siyle
 *   (hidrasyonda sunucunun anı → aynı metin; sonra gerçek saat)
 *   hesaplanıyor; yatsıdan sonra yarının imsakı.
 * ⚠ Saat dilimi Europe/Istanbul: vakitler Türkiye saatiyle geliyor.
 */
interface Vakit { key: string; time: string }

const SAAT = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Istanbul" });

export function dakika(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((x) => Number(x));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** Sıradaki vakit ve kalan dakika; yatsıdan sonra yarının imsakı */
export function siradaki(times: Vakit[], simdi: number, yarinImsak: string | null): { vakit: Vakit; yarin: boolean; kalanDk: number } | null {
  if (times.length === 0) return null;
  const su = dakika(SAAT.format(simdi));
  const bugun = times.find((t) => dakika(t.time) > su);
  if (bugun) return { vakit: bugun, yarin: false, kalanDk: dakika(bugun.time) - su };
  const imsak = times.find((t) => t.key === "imsak") ?? times[0];
  const saat = yarinImsak ?? imsak.time;
  return { vakit: { key: imsak.key, time: saat }, yarin: true, kalanDk: 24 * 60 - su + dakika(saat) };
}

export function kalanMetin(dk: number, t: { kalanSaat: string; kalanDk: string }): string {
  const s = Math.floor(dk / 60);
  const d = dk % 60;
  return s > 0 ? t.kalanSaat.replace("{s}", String(s)).replace("{d}", String(d)) : t.kalanDk.replace("{d}", String(Math.max(1, d)));
}

export interface NamazMetinleri {
  baslik: string;
  sehir: string;
  etiketler: Record<string, string>;
  yarin: string;
  siradaki: string;
  kalanSaat: string;
  kalanDk: string;
}

/** Şeritteki kart içeriği: "Namaz vakitleri · Edirne" / "Akşam 16:42" */
export function NamazKartIcerik({ times, yarinImsak, m }: { times: Vakit[]; yarinImsak: string | null; m: NamazMetinleri }) {
  const simdi = useSimdi();
  const s = siradaki(times, simdi, yarinImsak);
  return (
    <span className="kb-serit-govde">
      <span className="kb-serit-ust">{m.baslik} · {m.sehir}</span>
      {s ? (
        <span className="kb-serit-satir">
          <span className="kb-serit-ad">{m.etiketler[s.vakit.key] ?? s.vakit.key}{s.yarin ? ` · ${m.yarin}` : ""}</span>
          <b className="kb-serit-deger">{s.vakit.time}</b>
        </span>
      ) : null}
      {s ? <span className="kb-serit-not">{kalanMetin(s.kalanDk, m)}</span> : null}
    </span>
  );
}

/** Ayrıntı: altı vakit, sıradaki vurgulu */
export function NamazPanel({ times, yarinImsak, dil, m }: { times: Vakit[]; yarinImsak: string | null; dil: string; m: NamazMetinleri }) {
  const simdi = useSimdi();
  const s = siradaki(times, simdi, yarinImsak);
  /* tarih okurun dilinde (sağlayıcının "17 Dec 2026" metni değil), Türkiye saatine göre bugün */
  const tarih = new Intl.DateTimeFormat(dil, { day: "numeric", month: "long", weekday: "long", timeZone: "Europe/Istanbul" }).format(simdi);
  return (
    <div className="kb-sp">
      <div className="kb-sp-bas">
        <span className="kb-sp-baslik">{m.sehir}</span>
        <span className="kb-sp-alt">{tarih}</span>
      </div>
      <ul className="kb-sp-liste kb-sp-liste--namaz">
        {times.map((t) => {
          const sira = s !== null && !s.yarin && s.vakit.key === t.key;
          const gecti = s !== null && (s.yarin || dakika(t.time) < dakika(s.vakit.time)) && !sira;
          return (
            <li key={t.key} className="kb-sp-satir" data-sira={sira ? "" : undefined} data-gecti={gecti ? "" : undefined}>
              <span className="kb-sp-ad">{m.etiketler[t.key] ?? t.key}</span>
              {sira ? <span className="kb-sp-rozet">{kalanMetin(s.kalanDk, m)}</span> : null}
              <span className="kb-sp-deger">{t.time}</span>
            </li>
          );
        })}
      </ul>
      {s?.yarin ? (
        <p className="kb-sp-dipnot">{m.siradaki}: {m.etiketler[s.vakit.key] ?? s.vakit.key} · {m.yarin} {s.vakit.time} · {kalanMetin(s.kalanDk, m)}</p>
      ) : null}
    </div>
  );
}

/* ═════════════════════════════════════════════════════════════════
   51 · RAMAZAN MODU (panel › Servisler › Namaz vakti › Ayarlar)
   Şeridin başındaki kart: imsaktan akşama "İftara kalan", akşamdan
   ertesi imsaka "Sahura kalan" — saniyesiyle geri sayım. Vakitler
   Türkiye saatiyle; akşamdan sonra yarının imsakı (yoksa bugünkü).
   ⚠ Saniye sayacı yalnız bu kartta (sayfanın ortak saati 30 sn'de
     bir); hidrasyonda sunucunun anı → aynı metin, sonra canlı.
   ═════════════════════════════════════════════════════════════════ */
/* saniyede bir tazelenen ortak an (yalnız abone varken) */
let saniyeAni = 0;
let saniyeSayaci: number | null = null;
const saniyeDinleyiciler = new Set<() => void>();
function saniyeAbone(f: () => void) {
  saniyeDinleyiciler.add(f);
  if (saniyeSayaci === null) {
    saniyeAni = Date.now();
    saniyeSayaci = window.setInterval(() => {
      saniyeAni = Date.now();
      for (const g of saniyeDinleyiciler) g();
    }, 1000);
  }
  return () => {
    saniyeDinleyiciler.delete(f);
    if (saniyeDinleyiciler.size === 0 && saniyeSayaci !== null) {
      window.clearInterval(saniyeSayaci);
      saniyeSayaci = null;
    }
  };
}
const saniyeOku = () => (saniyeAni === 0 ? (saniyeAni = Date.now()) : saniyeAni);

export interface RamazanMetinleri { sehir: string; iftaraKalan: string; sahuraKalan: string; iftar: string; sahur: string }

/** Şeritteki ramazan kartı: "İftara kalan · İstanbul" / 02:14:05 / "İftar 17:42" */
export function RamazanKartIcerik({ times, yarinImsak, m }: { times: Vakit[]; yarinImsak: string | null; m: RamazanMetinleri }) {
  const sunucuAni = useSimdi();
  const an = useSyncExternalStore(saniyeAbone, saniyeOku, () => sunucuAni);
  const d = ramazanDurumu(times, an, yarinImsak);
  if (!d) return null;
  return (
    <span className="kb-serit-govde">
      <span className="kb-serit-ust">{d.tur === "iftar" ? m.iftaraKalan : m.sahuraKalan} · {m.sehir}</span>
      <span className="kb-serit-satir">
        <b className="kb-serit-sayac" role="timer" aria-live="off">{sayacMetni(d.kalanSn)}</b>
      </span>
      <span className="kb-serit-not">{d.tur === "iftar" ? m.iftar : m.sahur} {d.saat}</span>
    </span>
  );
}
