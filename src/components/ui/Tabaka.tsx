"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
 * │                                                              │
 * │ 42: bülten penceresi şehir/kategori listesini artık kendi    │
 * │ içinde ikinci sayfa olarak açıyor (pencere üstüne pencere    │
 * │ yok). Orada Esc önce forma dönüyor: `kacis`.                 │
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

/*
 * ┌─ 44: TEK GÖRÜNÜM ⚠️ ────────────────────────────────────────┐
 * │ Hesap ayarlarındaki pencereler (ad, kullanıcı adı, şehir,    │
 * │ şifre, doğrulama, e-posta, fotoğraf, hesap silme, onay)      │
 * │ dört ayrı kabukta çiziliyordu: genişlikler 400–520, köşeler  │
 * │ 22–28, iç boşluklar 20–40 arası. Hepsi artık bu kabukta:     │
 * │ aynı genişlik (480), aynı köşe (32), aynı başlık ve aynı     │
 * │ yatay boşluk (`--kb-tabaka-x`: telefonda 24, masaüstünde    │
 * │ 32). Görünüm globals.css'te (`.kb-tabaka*`), tek yerde.      │
 * └────────────────────────────────────────────────────────────┘
 */
export const TABAKA_GENISLIK = 480;

export default function Tabaka({
  acik, kapat, baslik, children, altlik, rozet, genislik, yukseklik, etiket, kacis, kilitli, rol,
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
  /** Alt şerit; işlevse kayarak kapanan `kapan`ı alıyor (Vazgeç/Tamam düğmeleri için). Sabit durur, içerik kayar. */
  altlik?: ReactNode | ((kapan: () => void) => ReactNode);
  /** Başlığın yanındaki küçük sayaç ("1/1" gibi). */
  rozet?: ReactNode;
  /** Masaüstü genişliği (px). Varsayılan 480 — bütün pencerelerde aynı kalsın diye yalnız zorunluysa verilir. */
  genislik?: number;
  /**
   * Mobil yükseklik. "oto" içeriğe göre büyüyen kısa pencere
   * (form, başarı kutusu); varsayılan uzun liste penceresi.
   */
  yukseklik?: "oto" | "liste";
  /** Ekran okuyucu etiketi; verilmezse başlık kullanılıyor. */
  etiket?: string;
  /**
   * Esc'e basılınca ÖNCE bu soruluyor; `true` dönerse pencere
   * kapanmıyor (içerik kendi iç sayfasından geri döndü).
   */
  kacis?: () => boolean;
  /**
   * Geri alınamaz bir istek yoldayken (hesap silme) pencere
   * kapatılamaz: Esc, dışa tıklama ve kapat düğmesi çalışmaz.
   */
  kilitli?: boolean;
  /** Onay pencereleri "alertdialog" */
  rol?: "dialog" | "alertdialog";
}) {
  const d = useSozluk();
  const [binildi, setBinildi] = useState(false);
  const [kapaniyor, setKapaniyor] = useState(false);
  const [kimlik] = useState(() => ++tabakaSayaci);
  const pencere = useRef<HTMLDivElement>(null);
  /*
   * ⚠ GÜNCEL İŞLEVLER REF'TE: tuş dinleyicisi pencere açılırken bir
   *   kez kuruluyor; çağıranın her çizimde yeni verdiği `kapat` ve
   *   `kacis` dinleyiciyi yeniden kurdurmasın, eskisi de çağrılmasın.
   */
  const kapatRef = useRef(kapat);
  const kacisRef = useRef(kacis);
  const kilitRef = useRef(kilitli);
  useEffect(() => {
    kapatRef.current = kapat;
    kacisRef.current = kacis;
    kilitRef.current = kilitli;
  });

  useEffect(() => { setBinildi(true); odakDinle(); }, []);

  /**
   * ⚠ KAPANIŞ ANİMASYONU BİTMEDEN KALDIRILMIYOR.
   *   `onClose` doğrudan çağrılsa pencere bir karede yok oluyor;
   *   mobilde aşağı kayma hiç görünmüyordu.
   */
  const kapan = useCallback(() => {
    if (kilitRef.current) return;
    setKapaniyor(true);
    window.setTimeout(() => kapatRef.current(), 220);
  }, []);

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
      if (kacisRef.current?.()) return;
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
  }, [acik, kimlik, kapan]);

  if (!binildi || !acik) return null;

  const oto = yukseklik === "oto";
  const baslikKimligi = `kb-tabaka-${kimlik}`;

  return createPortal(
    <>
      <div className="kb-tabaka-perde" data-kapaniyor={kapaniyor ? "" : undefined} onClick={kapan} />

      <div
        ref={pencere}
        tabIndex={-1}
        className={`kb-tabaka${oto ? " kb-tabaka-oto" : ""}${kapaniyor ? " kb-tabaka-out" : ""}`}
        role={rol ?? "dialog"}
        aria-modal="true"
        aria-labelledby={baslik && !etiket ? baslikKimligi : undefined}
        aria-label={etiket ?? (baslik ? undefined : "")}
        style={genislik && genislik !== TABAKA_GENISLIK ? { ["--kb-tabaka-en" as string]: `${genislik}px` } : undefined}
      >
        <div className="kb-tabaka-tutamac" aria-hidden><span className="kb-tutamac" /></div>

        {baslik ? (
          <div className="kb-tabaka-bas">
            <h2 id={baslikKimligi} className="kb-tabaka-baslik">{baslik}</h2>
            {rozet}
            <button type="button" className="kb-tabaka-kapat" onClick={kapan} aria-label={d.common.close} disabled={kilitli}>
              <Icon name="close" size={16} strokeWidth={1.9} />
            </button>
          </div>
        ) : null}

        <div data-hide-sb className="kb-tabaka-govde">
          {typeof children === "function" ? children(kapan) : children}
        </div>

        {altlik ? (
          /* ⚠ GÜVENLİ ALAN BURAYA EKLENMİYOR: `.kb-tabaka` zaten veriyor; ikisi birden iPhone'da iki kat boşluk eder. */
          <div className="kb-tabaka-alt">
            {typeof altlik === "function" ? altlik(kapan) : altlik}
          </div>
        ) : null}
      </div>
    </>,
    document.body,
  );
}
