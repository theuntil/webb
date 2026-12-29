"use client";
/**
 * 73 — Haber metnindeki ses kaydı (MP3, M4A…): sade oynatıcı kartı. Oynat/duraklat, adı, süre, konum çubuğu.
 *   • Tarayıcının kendi oynatıcısı her tarayıcıda farklı görünüyordu; kart sitenin diliyle aynı.
 *   • Aynı anda tek ses: başka bir ses kaydı ya da video başlayınca bu duraklar (belge düzeyinde "play" olayı).
 *   • Dosya ancak oynatılınca iner (preload="none"); süre sunucudan bilinir.
 */
import React from "react";
import { sureMetni } from "@/lib/haber-govde";

export default function GovdeSesOynatici({ src, ad, sure, mime, etiket }: {
  src: string; ad: string; sure?: number; mime?: string;
  etiket: { oynat: string; duraklat: string; konum: string; ses: string };
}) {
  const ses = React.useRef<HTMLAudioElement | null>(null);
  const [caliyor, setCaliyor] = React.useState(false);
  const [an, setAn] = React.useState(0);
  const [toplam, setToplam] = React.useState(sure && sure > 0 ? sure : 0);
  const [hata, setHata] = React.useState(false);

  React.useEffect(() => {
    /* başka bir ses ya da video başlayınca bu duraklar */
    const baskasi = (e: Event) => {
      const a = ses.current;
      if (a && e.target !== a && e.target instanceof HTMLMediaElement && !a.paused) a.pause();
    };
    document.addEventListener("play", baskasi, true);
    return () => document.removeEventListener("play", baskasi, true);
  }, []);

  const degistir = () => {
    const a = ses.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => setHata(true));
    else a.pause();
  };

  const oran = toplam > 0 ? Math.min(1, an / toplam) : 0;
  return (
    <div className={`kb-govde-ses${caliyor ? " caliyor" : ""}`}>
      <button type="button" className="kb-govde-ses-dugme" onClick={degistir} aria-label={`${caliyor ? etiket.duraklat : etiket.oynat}: ${ad}`}
        aria-pressed={caliyor} disabled={hata}>
        {caliyor ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" /></svg>
        )}
      </button>
      <div className="kb-govde-ses-metin">
        <span className="kb-govde-ses-ad">{ad}</span>
        <div className="kb-govde-ses-cubuk">
          <input type="range" min={0} max={toplam || 1} step={0.1} value={Math.min(an, toplam || 1)} disabled={!toplam || hata}
            aria-label={etiket.konum} aria-valuetext={`${sureMetni(an) || "0:00"} / ${sureMetni(toplam) || "0:00"}`}
            style={{ ["--oran" as string]: `${oran * 100}%` }}
            onChange={(e) => {
              const a = ses.current;
              const v = Number(e.target.value);
              if (a && Number.isFinite(v)) { a.currentTime = v; setAn(v); }
            }} />
          <span className="kb-govde-ses-sure">{caliyor || an > 0 ? `${sureMetni(an) || "0:00"} / ` : ""}{sureMetni(toplam) || etiket.ses}</span>
        </div>
      </div>
      <audio ref={ses} preload="none" onPlay={() => setCaliyor(true)} onPause={() => setCaliyor(false)} onEnded={() => { setCaliyor(false); setAn(0); }}
        onTimeUpdate={(e) => setAn(e.currentTarget.currentTime)} onError={() => { setHata(true); setCaliyor(false); }}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setToplam(d); }}>
        <source src={src} type={mime} />
      </audio>
    </div>
  );
}
