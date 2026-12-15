"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import { useSozluk } from "@/i18n/SozlukBaglami";

/*
 * ┌─ TEK TABAKA, HER YERDE ⚠️ ─────────────────────────────────┐
 * │ Şehir seçici, kategori seçici, bülten formu ve başarı      │
 * │ kutusu aynı pencereyi kullanıyor: masaüstünde ekranın      │
 * │ ORTASINDA kart, mobilde ALTTAN kayan tabaka.               │
 * │                                                              │
 * │ Bu dosya çıkarılmadan önce bu kabuk `CityPicker.tsx`       │
 * │ içinde gömülüydü. Yeni pencereler için kopyalansaydı dört  │
 * │ ayrı animasyon, dört ayrı kapanma davranışı ve dört ayrı   │
 * │ güvenli alan hesabı olurdu — biri düzeltilince diğerleri   │
 * │ eski kalırdı. Kabuk burada; içerik çağıranın.              │
 * └────────────────────────────────────────────────────────────┘
 *
 * ┌─ İÇ İÇE TABAKA ⚠️ ──────────────────────────────────────────┐
 * │ Bülten penceresinin üstünde şehir/kategori seçici açılıyor. │
 * │ Esc yalnız EN ÜSTTEKİNİ kapatıyor; önceden ikisi birden     │
 * │ kapanıyor, sayfa kaydırması da kilitli kalabiliyordu (iç    │
 * │ tabaka "hidden"ı geri yazıyordu). Kapanınca odak açan       │
 * │ düğmeye dönüyor.                                             │
 * └────────────────────────────────────────────────────────────┘
 */

let tabakaSayaci = 0;
const acikTabakalar: number[] = [];
/** İlk tabaka açılmadan önceki `body` kaydırması; son tabaka kapanınca geri yazılıyor. */
let kilitOncesi = "";

/*
 * ⚠ AÇANI BULMAK: içinde `autoFocus`lu arama kutusu olan pencerede
 *   (şehir seçici) etki çalıştığında odak çoktan pencerenin içinde
 *   oluyor; açan düğme kayboluyordu. Son odaklar (zamanıyla) tutuluyor,
 *   pencere dışındaki en yeni ve TAZE (1,5 sn) odak açan sayılıyor.
 *   Eski bir odağa dönülmüyor (telefonda klavye açılmasın).
 */
const odakGecmisi: { el: HTMLElement; t: number }[] = [];
let odakDinleniyor = false;
function odakDinle(): void {
  if (odakDinleniyor || typeof document === "undefined") return;
  odakDinleniyor = true;
  document.addEventListener("focusin", (e) => {
    if (!(e.target instanceof HTMLElement)) return;
    odakGecmisi.push({ el: e.target, t: Date.now() });
    if (odakGecmisi.length > 8) odakGecmisi.shift();
  }, true);
}
function acaniBul(pencere: HTMLElement | null): HTMLElement | null {
  const disarida = (el: Element) => el !== document.body && el.isConnected && !(pencere?.contains(el));
  const aktif = document.activeElement;
  if (aktif instanceof HTMLElement && disarida(aktif)) return aktif;
  const sinir = Date.now() - 1500;
  for (let i = odakGecmisi.length - 1; i >= 0; i--) {
    const o = odakGecmisi[i]!;
    if (o.t < sinir) break;
    if (disarida(o.el)) return o.el;
  }
  return null;
}

export default function Tabaka({
  acik, kapat, baslik, children, altlik, rozet, genislik, yukseklik, etiket,
}: {
  acik: boolean;
  kapat: () => void;
  /** Başlık verilmezse üst şerit hiç çizilmiyor (başarı kutusu böyle). */
  baslik?: string;
  /**
   * İçerik. İşlev verilirse animasyonlu kapatma işlevi geçiliyor:
   * kendi kapat düğmesini çizen pencere (bülten) de kayarak kapansın.
   */
  children: ReactNode | ((kapan: () => void) => ReactNode);
  /** Alt şerit: kaydet/tamam düğmeleri. Sabit durur, içerik kayar. */
  altlik?: ReactNode;
  /** Başlığın yanındaki küçük sayaç ("1/1" gibi). */
  rozet?: ReactNode;
  /** Masaüstü genişliği (px). Varsayılan 440. */
  genislik?: number;
  /**
   * Mobil yükseklik. "oto" içeriğe göre büyüyen kısa pencere
   * (form, başarı kutusu); varsayılan uzun liste penceresi.
   */
  yukseklik?: "oto" | "liste";
  /** Ekran okuyucu etiketi; verilmezse başlık kullanılıyor. */
  etiket?: string;
}) {
  const d = useSozluk();
  const [binildi, setBinildi] = useState(false);
  const [kapaniyor, setKapaniyor] = useState(false);
  const [kimlik] = useState(() => ++tabakaSayaci);
  const pencere = useRef<HTMLDivElement>(null);

  useEffect(() => { setBinildi(true); odakDinle(); }, []);

  useEffect(() => {
    if (!acik) return;
    setKapaniyor(false);
    if (acikTabakalar.length === 0) {
      kilitOncesi = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    acikTabakalar.push(kimlik);
    const oncekiOdak = acaniBul(pencere.current);

    const tus = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (acikTabakalar[acikTabakalar.length - 1] !== kimlik) return;
      e.preventDefault();
      kapan();
    };
    document.addEventListener("keydown", tus);
    /* Odak pencereye (içerideki öğe kendi odağını almadıysa) */
    const kare = requestAnimationFrame(() => {
      const p = pencere.current;
      if (p && !p.contains(document.activeElement)) p.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(kare);
      document.removeEventListener("keydown", tus);
      const i = acikTabakalar.lastIndexOf(kimlik);
      if (i >= 0) acikTabakalar.splice(i, 1);
      if (acikTabakalar.length === 0) document.body.style.overflow = kilitOncesi;
      if (oncekiOdak && oncekiOdak.isConnected) oncekiOdak.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acik]);

  /**
   * ⚠ KAPANIŞ ANİMASYONU BİTMEDEN KALDIRILMIYOR.
   *   `onClose` doğrudan çağrılsa pencere bir karede yok oluyor;
   *   mobilde aşağı kayma hiç görünmüyordu.
   */
  function kapan() {
    setKapaniyor(true);
    setTimeout(kapat, 220);
  }

  if (!binildi || !acik) return null;

  const oto = yukseklik === "oto";

  return createPortal(
    <>
      <div
        onClick={kapan}
        style={{
          position: "fixed", inset: 0, zIndex: 300,
          background: "rgba(0,0,0,.5)",
          backdropFilter: "blur(2px)",
          WebkitBackdropFilter: "blur(2px)",
          animation: `${kapaniyor ? "kbFadeOut" : "kbFadeIn"} .22s ease forwards`,
        }}
      />

      <div
        ref={pencere}
        tabIndex={-1}
        className={`kb-tabaka ${oto ? "kb-tabaka-oto" : ""} ${kapaniyor ? "kb-tabaka-out" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={etiket ?? baslik ?? ""}
        style={{ ["--kb-tabaka-en" as string]: `${genislik ?? 440}px` }}
      >
        <div style={{
          display: "flex", justifyContent: "center",
          padding: "10px 0 2px", flexShrink: 0,
        }}>
          <span className="kb-tutamac" />
        </div>

        {baslik && (
          <div style={{
            display: "flex", alignItems: "center", gap: 12,
            padding: "8px 20px 0", flexShrink: 0,
          }}>
            <h2 style={{ fontSize: 17, fontWeight: 800, letterSpacing: "-.02em" }}>
              {baslik}
            </h2>
            {rozet}
            <button
              type="button"
              onClick={kapan}
              aria-label={d.common.close}
              style={{
                marginInlineStart: "auto", width: 32, height: 32, borderRadius: 999,
                background: "var(--s2)", display: "flex",
                alignItems: "center", justifyContent: "center", flexShrink: 0,
              }}
            >
              <Icon name="close" size={15} strokeWidth={1.8} />
            </button>
          </div>
        )}

        <div
          data-hide-sb
          style={{
            flex: oto ? "0 1 auto" : 1,
            minHeight: 0, overflowY: "auto",
          }}
        >
          {typeof children === "function" ? children(kapan) : children}
        </div>

        {altlik && (
          <div style={{
            /*
             * ⚠ GÜVENLİ ALAN BURAYA EKLENMİYOR: `.kb-tabaka`
             *   zaten `padding-bottom: env(safe-area-inset-bottom)`
             *   veriyor; ikisi birden iPhone'da iki kat boşluk eder.
             */
            flexShrink: 0, padding: "10px 20px 14px",
            borderTop: "1px solid var(--bd)", background: "var(--s1)",
          }}>
            {altlik}
          </div>
        )}
      </div>

      <style>{`
        @keyframes kbFadeIn  { from { opacity: 0 } to { opacity: 1 } }
        @keyframes kbFadeOut { from { opacity: 1 } to { opacity: 0 } }
        @keyframes kbUp   { from { transform: translate(-50%, 100%) } to { transform: translate(-50%, 0) } }
        @keyframes kbDown { from { transform: translate(-50%, 0) } to { transform: translate(-50%, 100%) } }
        @keyframes kbPop  { from { transform: translate(-50%, -50%) scale(.97); opacity: 0 }
                            to   { transform: translate(-50%, -50%) scale(1);   opacity: 1 } }

        .kb-tabaka {
          position: fixed; z-index: 301;
          background: var(--s1); border: 1px solid var(--bd);
          display: flex; flex-direction: column; overflow: hidden;
          left: 50%; bottom: 0; width: 100%; height: 65dvh;
          transform: translateX(-50%);
          border-radius: 26px 26px 0 0;
          padding-bottom: env(safe-area-inset-bottom);
          animation: kbUp .28s cubic-bezier(.32,.72,0,1);
          outline: none;
        }
        /* Form ve başarı kutusu: içerik kadar yüksek, ekranı kaplamıyor */
        .kb-tabaka-oto { height: auto; max-height: 88dvh; }
        .kb-tabaka-out { animation: kbDown .22s cubic-bezier(.32,.72,0,1) forwards; }
        .kb-tutamac { width: 38px; height: 5px; border-radius: 99px; background: var(--s3); }

        @media (min-width: 861px) {
          .kb-tabaka {
            left: 50%; top: 50%; bottom: auto;
            width: var(--kb-tabaka-en, 440px); max-width: 92vw;
            height: min(540px, 76dvh);
            transform: translate(-50%, -50%);
            border-radius: 22px;
            animation: kbPop .2s cubic-bezier(.32,.72,0,1);
          }
          .kb-tabaka-oto { height: auto; max-height: 86dvh; }
          .kb-tabaka-out { animation: kbFadeOut .16s ease forwards; }
          .kb-tutamac { display: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .kb-tabaka, .kb-tabaka-out { animation: none }
        }
      `}</style>
    </>,
    document.body,
  );
}
