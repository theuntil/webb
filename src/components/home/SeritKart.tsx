"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import Tabaka from "@/components/ui/Tabaka";

/**
 * ÜST ŞERİT KARTI + AYRINTI PANELİ (43)
 *
 * ┌─ OKUR: "tek bir veri gösterilmesin; kartın üstüne gelince alta ⚠️ ┐
 * │ doğru panel açılsın (Yahoo'daki gibi), namaz vakitleri de"        │
 * │                                                                    │
 * │ • Fareyle: kartın üstüne gelince (kısa bir beklemeyle, yanlışlıkla │
 * │   geçerken açılmasın) altta ayrıntı paneli; fare panele geçebilir, │
 * │   ayrılınca kısa gecikmeyle kapanır. Klavye odağında da açılır,    │
 * │   Esc kapatır. Kart tıklanınca hizmet sayfasına gider (eskisi gibi)│
 * │ • Dokunmatikte üzerine gelme yok: dokununca aynı ayrıntı alttan    │
 * │   tabakada; "tümü" bağlantısı hizmet sayfasına.                    │
 * └────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ PANEL BELGE KÖKÜNDE (portal): şerit yatay kaydırmalı; içine konan
 *   panel kaydırma kutusunda kırpılıyordu. Konum kartın ekrandaki
 *   yerinden; sayfa kayınca ya da pencere boyu değişince panel kapanır.
 * ⚠ Yalnız transform/opacity canlanıyor; hareket azaltıldıysa anında.
 *
 * 44: panel kartla AYNI GENİŞLİKTE ve kartın tam altında (okur isteği);
 *   içerik bu genişliğe göre dizildi (iki satırlı satırlar). Fare
 *   ayrılınca daha çabuk kapanıyor (170+130 ms → 80+100 ms).
 */
export default function SeritKart({
  href, etiket, panel, tumuEtiket, tumuHref, children,
}: {
  href: string;
  /**
   * 51: alttaki "Tümü" bağlantısının adresi (verilmezse kartınki). Video kartında kart en
   * yeni videolu habere, "Tüm videolar" ise video sayfasına gider — ikisi aynı adres olunca
   * "Tüm videolar" okuru ilk haberin sayfasına götürüyordu.
   */
  tumuHref?: string;
  /** Tabaka başlığı ve panelin ekran okuyucu adı */
  etiket: string;
  /** Ayrıntı (sunucuda çizilmiş içerik) */
  panel: ReactNode;
  /** Hizmet sayfasına giden alt bağlantının metni */
  tumuEtiket: string;
  /** Kartın kendisi (şeritteki görünüm) */
  children: ReactNode;
}) {
  const kartRef = useRef<HTMLAnchorElement>(null);
  const [acik, setAcik] = useState(false);
  const [kapaniyor, setKapaniyor] = useState(false);
  const [konum, setKonum] = useState<{ top: number; left: number; width: number } | null>(null);
  const [tabaka, setTabaka] = useState(false);
  /* fare kartta ya da panelde mi (odak kaybı paneli yalnız fare dışarıdaysa kapatır) */
  const fareUstte = useRef(false);
  const acZ = useRef<number | undefined>(undefined);
  const kapaZ = useRef<number | undefined>(undefined);
  const id = useId();

  const fareVar = () => {
    try { return window.matchMedia("(hover: hover) and (pointer: fine)").matches; } catch { return false; }
  };

  function zamanlayicilariSil() {
    if (acZ.current !== undefined) window.clearTimeout(acZ.current);
    if (kapaZ.current !== undefined) window.clearTimeout(kapaZ.current);
    acZ.current = undefined;
    kapaZ.current = undefined;
  }

  function konumHesapla() {
    const r = kartRef.current?.getBoundingClientRect();
    if (!r) return;
    /* kartla aynı genişlik; ekrandan taşmasın */
    const en = Math.min(r.width, window.innerWidth - 24);
    const sol = Math.min(Math.max(12, r.left), window.innerWidth - en - 12);
    setKonum({ top: r.bottom + 8, left: sol, width: en });
  }

  function ac(gecikme: number) {
    zamanlayicilariSil();
    if (acik && !kapaniyor) return;
    acZ.current = window.setTimeout(() => {
      konumHesapla();
      setKapaniyor(false);
      setAcik(true);
    }, gecikme);
  }

  function kapat(gecikme: number) {
    zamanlayicilariSil();
    kapaZ.current = window.setTimeout(() => {
      setKapaniyor(true);
      kapaZ.current = window.setTimeout(() => {
        setAcik(false);
        setKapaniyor(false);
      }, 100);
    }, gecikme);
  }

  /* Açıkken: kaydırma, boyut ve Esc paneli kapatır */
  useEffect(() => {
    if (!acik) return;
    const hemen = () => { zamanlayicilariSil(); setAcik(false); setKapaniyor(false); };
    const tus = (e: KeyboardEvent) => { if (e.key === "Escape") hemen(); };
    /*
     * ⚠ YALNIZ SAYFA (ya da kartı taşıyan şerit) KAYINCA.
     * Yakalama aşamasında her kaydırma geliyordu: manşet kaydırıcısı ve
     * kayan şeritler kendiliğinden kaydıkça açık panel birkaç saniyede bir
     * kendi kendine kapanıyordu (ölçüldü: piyasalar → namaz geçişinde panel
     * hiç görünmüyordu). Panel sabit konumlu; ancak kartı taşıyan şey
     * kayınca yeri değişir.
     */
    const kaydirma = (e: Event) => {
      const h = e.target;
      if (h === document || h === document.documentElement || h === document.body
        || (h instanceof Node && kartRef.current !== null && h.contains(kartRef.current))) hemen();
    };
    window.addEventListener("scroll", kaydirma, { passive: true, capture: true });
    window.addEventListener("resize", hemen);
    document.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("scroll", kaydirma, { capture: true });
      window.removeEventListener("resize", hemen);
      document.removeEventListener("keydown", tus);
    };
  }, [acik]);

  useEffect(() => () => zamanlayicilariSil(), []);

  return (
    <>
      <Link
        ref={kartRef}
        href={href}
        className="kb-serit-kart"
        data-acik={acik && !kapaniyor ? "" : undefined}
        aria-describedby={acik ? id : undefined}
        onMouseEnter={() => { fareUstte.current = true; if (fareVar()) ac(110); }}
        onMouseLeave={() => { fareUstte.current = false; if (fareVar()) kapat(80); }}
        onFocus={() => { if (fareVar()) ac(0); }}
        onBlur={() => { if (!fareUstte.current) kapat(0); }}
        onClick={(e) => {
          /* dokunmatik: önce ayrıntı (tabaka); hizmet sayfası tabakadaki bağlantıdan */
          if (!fareVar()) { e.preventDefault(); setTabaka(true); }
        }}
      >
        {children}
        <span className="kb-serit-ok" aria-hidden><Icon name="chevronDown" size={14} strokeWidth={2} /></span>
      </Link>

      {acik && konum && createPortal(
        <div
          id={id}
          role="group"
          aria-label={etiket}
          className="kb-serit-panel"
          data-kapaniyor={kapaniyor ? "" : undefined}
          style={{ top: konum.top, left: konum.left, width: konum.width }}
          onMouseEnter={() => { fareUstte.current = true; zamanlayicilariSil(); setKapaniyor(false); }}
          onMouseLeave={() => { fareUstte.current = false; kapat(80); }}
        >
          {panel}
          <Link href={tumuHref ?? href} className="kb-serit-tumu" tabIndex={-1}>
            {tumuEtiket}
            <Icon name="chevronRight" size={15} strokeWidth={2} />
          </Link>
        </div>,
        document.body,
      )}

      <Tabaka acik={tabaka} kapat={() => setTabaka(false)} baslik={etiket} yukseklik="oto">
        <div className="kb-serit-tabaka">
          {panel}
          <Link href={tumuHref ?? href} className="kb-serit-tumu kb-serit-tumu--tabaka">
            {tumuEtiket}
            <Icon name="chevronRight" size={15} strokeWidth={2} />
          </Link>
        </div>
      </Tabaka>
    </>
  );
}
