"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cerezKimlikleri } from "@/lib/hesap-ayar";

/**
 * ÇEREZ ONAYI + ÖLÇÜM (yama 312)
 *
 * Panel › Ayarlar › SEO ve analiz: Google Analytics kimliği ve Meta
 * Pixel kimliği. İkisi de okurun cihazına çerez bırakır; KVKK ve
 * GDPR gereği AÇIK ONAY olmadan yüklenmez:
 *   • kimlik boşsa bant hiç görünmez, betik yüklenmez
 *   • karar cihazda saklanır (`kb_cerez`); "Çerez tercihleri"
 *     bağlantısı bandı yeniden açar
 *   • onay geri alınırsa sayfa yenilenir (yüklenmiş betik bellekten
 *     ancak böyle çıkar)
 * ⚠ Kimlik biçimi burada da denetleniyor (veritabanında da kısıt
 *   var): betik adresine ham değer yazılmıyor.
 */
type Karar = { v: 1; analiz: boolean; pazarlama: boolean; t: number };
type Metin = {
  baslik: string; metin: string; kabul: string; reddet: string; ayarlar: string; kaydet: string;
  analiz: string; analizAcik: string; pazarlama: string; pazarlamaAcik: string;
  zorunlu: string; zorunluAcik: string; politika: string;
};

const ANAHTAR = "kb_cerez";
export const CEREZ_AC_OLAYI = "kb-cerez-ac";

function oku(): Karar | null {
  try {
    const j = JSON.parse(localStorage.getItem(ANAHTAR) ?? "null");
    return j && j.v === 1 ? (j as Karar) : null;
  } catch {
    return null;
  }
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...a: unknown[]) => void;
    fbq?: ((...a: unknown[]) => void) & { callMethod?: unknown; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };
    _fbq?: unknown;
  }
}

function betikEkle(src: string, id: string) {
  if (document.getElementById(id)) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  s.id = id;
  document.head.appendChild(s);
}

function gaYukle(id: string) {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", id, { anonymize_ip: true });
  betikEkle(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`, "kb-ga");
}

function pikselYukle(id: string) {
  if (window.fbq) return;
  const f = function fbq(...a: unknown[]) {
    const self = f as unknown as { callMethod?: (...x: unknown[]) => void; queue: unknown[] };
    if (self.callMethod) self.callMethod(...a);
    else self.queue.push(a);
  } as unknown as NonNullable<Window["fbq"]>;
  (f as unknown as { queue: unknown[] }).queue = [];
  f.loaded = true;
  f.version = "2.0";
  f.push = f;
  window.fbq = f;
  window._fbq = f;
  betikEkle("https://connect.facebook.net/en_US/fbevents.js", "kb-pixel");
  window.fbq("init", id);
  window.fbq("track", "PageView");
}

export default function CerezBandi({
  gaId, pikselId, metin, politikaYolu,
}: { gaId: string | null; pikselId: string | null; metin: Metin; politikaYolu: string }) {
  /* 43: kural tek yerde (hesap ayarlarındaki "Çerez tercihleri" satırı da aynısını kullanıyor) */
  const { ga, piksel } = cerezKimlikleri(gaId, pikselId);
  const [acik, setAcik] = useState(false);
  const [ayrinti, setAyrinti] = useState(false);
  const [secim, setSecim] = useState({ analiz: true, pazarlama: true });
  const yol = usePathname();

  const uygula = useCallback((k: Karar | null) => {
    if (!k) return;
    if (ga && k.analiz) gaYukle(ga);
    if (piksel && k.pazarlama) pikselYukle(piksel);
  }, [ga, piksel]);

  useEffect(() => {
    if (!ga && !piksel) return;
    const k = oku();
    if (k) uygula(k);
    else setAcik(true);
    const ac = () => {
      const m = oku();
      setSecim({ analiz: m ? m.analiz : true, pazarlama: m ? m.pazarlama : true });
      setAyrinti(true);
      setAcik(true);
    };
    window.addEventListener(CEREZ_AC_OLAYI, ac);
    return () => window.removeEventListener(CEREZ_AC_OLAYI, ac);
  }, [ga, piksel, uygula]);

  /* sayfa geçişleri: Pixel tek sayfalı uygulamada kendi saymıyor (GA4 sayıyor) */
  useEffect(() => {
    if (window.fbq && oku()?.pazarlama) window.fbq("track", "PageView");
  }, [yol]);

  if ((!ga && !piksel) || !acik) return null;

  const kaydet = (analiz: boolean, pazarlama: boolean) => {
    const once = oku();
    const k: Karar = { v: 1, analiz, pazarlama, t: Date.now() };
    try { localStorage.setItem(ANAHTAR, JSON.stringify(k)); } catch { /* gizli sekme: yalnız bu oturum */ }
    setAcik(false);
    setAyrinti(false);
    if (once && ((once.analiz && !analiz) || (once.pazarlama && !pazarlama))) {
      window.location.reload();
      return;
    }
    uygula(k);
  };

  const satir = (ad: string, acikl: string, deger: boolean | null, degis?: (v: boolean) => void) => (
    <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", cursor: degis ? "pointer" : "default" }}>
      <input
        type="checkbox"
        checked={deger ?? true}
        disabled={!degis}
        onChange={(e) => degis?.(e.target.checked)}
        style={{ marginTop: 3, accentColor: "var(--ac)" }}
      />
      <span>
        <span style={{ display: "block", fontWeight: 700, fontSize: 14 }}>{ad}</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--mu)" }}>{acikl}</span>
      </span>
    </label>
  );

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={metin.baslik}
      style={{
        position: "fixed", insetInline: 12, bottom: 12, zIndex: 2147483000,
        maxWidth: 560, marginInline: "auto", background: "var(--bg)", color: "var(--tx)",
        border: "1px solid var(--bd-kart)", borderRadius: 20, padding: 16,
        boxShadow: "0 12px 40px rgba(0,0,0,.18)",
      }}
    >
      <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 6 }}>{metin.baslik}</div>
      <p style={{ margin: "0 0 10px", fontSize: 14, lineHeight: 1.5, color: "var(--mu)" }}>
        {metin.metin}{" "}
        <a href={politikaYolu} style={{ color: "var(--ac-yazi)", fontWeight: 600 }}>{metin.politika}</a>
      </p>
      {ayrinti && (
        <div style={{ borderTop: "1px solid var(--bd)", marginBottom: 10 }}>
          {satir(metin.zorunlu, metin.zorunluAcik, null)}
          {ga && satir(metin.analiz, metin.analizAcik, secim.analiz, (v) => setSecim((s) => ({ ...s, analiz: v })))}
          {piksel && satir(metin.pazarlama, metin.pazarlamaAcik, secim.pazarlama, (v) => setSecim((s) => ({ ...s, pazarlama: v })))}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {ayrinti ? (
          <button type="button" className="btn" onClick={() => kaydet(!!ga && secim.analiz, !!piksel && secim.pazarlama)}
            style={dugme(true)}>{metin.kaydet}</button>
        ) : (
          <button type="button" onClick={() => setAyrinti(true)} style={dugme(false)}>{metin.ayarlar}</button>
        )}
        <button type="button" onClick={() => kaydet(false, false)} style={dugme(false)}>{metin.reddet}</button>
        <button type="button" onClick={() => kaydet(!!ga, !!piksel)} style={dugme(true)}>{metin.kabul}</button>
      </div>
    </div>
  );
}

function dugme(ana: boolean): React.CSSProperties {
  return {
    flex: "1 1 auto", minHeight: 40, padding: "0 14px", borderRadius: 999, fontWeight: 700, fontSize: 14,
    cursor: "pointer", border: ana ? "none" : "1px solid var(--bd)",
    background: ana ? "var(--ac)" : "transparent", color: ana ? "#fff" : "var(--tx)",
  };
}

/** Altbilgideki "Çerez tercihleri" bağlantısı */
export function CerezTercihDugmesi({ etiket }: { etiket: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CEREZ_AC_OLAYI))}
      style={{ background: "none", border: 0, padding: 0, color: "inherit", font: "inherit", cursor: "pointer", textDecoration: "underline" }}
    >
      {etiket}
    </button>
  );
}
