"use client";
import {
  useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject,
} from "react";
import { createPortal } from "react-dom";

/* ══════════════════════════════════════════════════════════════
   BAĞLI AÇILIR KUTU (ANCHORED POPOVER)

   ┌─ NEDEN PORTAL ⚠️ ──────────────────────────────────────────┐
   │ Header'ın açılır menüleri `position: absolute` ile düğmenin │
   │ yanındaki kaba göre konumlanıyordu. O kap header'ın tek     │
   │ satırlık (54px) gövdesinin içinde ve o gövdede bir ara      │
   │ `overflow: hidden` vardı — menü düğmenin 10px altında       │
   │ açıldığı için kırpma kutusunun dışına düşüyor ve görünmez   │
   │ oluyordu. Okur bunu "menü sayfanın altında kalıyor" diye    │
   │ görüyordu; oysa z-index doğruydu, kırpılıyordu.             │
   │                                                              │
   │ `overflow` kırpması z-index'ten BAĞIMSIZ çalışır: hangi     │
   │ değeri verirsen ver kırpma kazanır. Tek kalıcı çözüm        │
   │ kutuyu kırpan atadan çıkarmak — yani `body`ye portal.       │
   │                                                              │
   │ Böylece header'a ileride kim `overflow` eklerse eklesin     │
   │ menüler bir daha kırılmıyor.                                 │
   └──────────────────────────────────────────────────────────────┘

   ┌─ KONUM NASIL BULUNUYOR ⚠️ ────────────────────────────────┐
   │ Portal `body`de duruyor, yani artık düğmenin kabına göre   │
   │ konumlanamaz. Düğmenin ekrandaki yeri ölçülüp kutu         │
   │ `position: fixed` ile oraya konuyor.                        │
   │                                                              │
   │ `fixed` seçildi, `absolute` değil: header yapışkan          │
   │ (`position: sticky`) ve sayfa kaydırılınca düğme ekranda    │
   │ aynı yerde kalıyor. `absolute` olsaydı kutu sayfayla        │
   │ birlikte yukarı kayıp düğmeden kopacaktı.                   │
   └──────────────────────────────────────────────────────────────┘

   ┌─ ÖLÇÜM `useLayoutEffect` İÇİNDE ⚠️ ───────────────────────┐
   │ `useEffect` ile ölçerken kutu bir kare (frame) boyunca     │
   │ ekranın sol üst köşesinde görünüp sonra yerine zıplıyordu. │
   │ `useLayoutEffect` boyamadan ÖNCE çalışıyor; kutu ilk       │
   │ göründüğü anda doğru yerde oluyor.                          │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/** Kutunun ekran kenarına bırakacağı en küçük boşluk */
const KENAR = 10;

export default function AcilirKutu({
  open, onClose, capRef, genislik, children,
  etiket, kacisDesen,
}: {
  open: boolean;
  onClose: () => void;
  /** Kutunun hizalanacağı düğme (ya da düğmeyi saran öğe) */
  capRef: RefObject<HTMLElement | null>;
  /** Kutu genişliği — ekrana sığmazsa kendiliğinden kısalıyor */
  genislik: number;
  children: ReactNode;
  /** Ekran okuyucu için kutunun adı */
  etiket: string;
  /**
   * Dışarı tıklama bu seçiciyi TAŞIYAN öğeyi yok sayıyor.
   *
   * ⚠ Açma düğmesi hariç tutulmalı. Yoksa düğmeye basmak hem
   * `onClick` ile kapatma hem dışarı-tıklama ile kapatma
   * tetikliyor; iki kapatma üst üste gelince menü hiç
   * açılmıyormuş gibi davranıyordu.
   */
  kacisDesen?: string;
}) {
  const kutu = useRef<HTMLDivElement>(null);
  const [bagli, setBagli] = useState(false);

  /*
   * `yer` null iken kutu çizilmiyor: ölçülmeden çizmek yanlış
   * konumda bir kare görünmesine yol açıyordu.
   */
  const [yer, setYer] = useState<{ top: number; left: number; en: number } | null>(null);

  useEffect(() => setBagli(true), []);

  /** Düğmeyi ölç, kutuyu altına ve sağa hizalı yerleştir */
  const olc = useCallback(() => {
    const d = capRef.current;
    if (!d) return;
    const r = d.getBoundingClientRect();

    /*
     * ⚠ EKRANA SIĞMA.
     * Dar pencerede 330px'lik kutu sağa hizalanınca sol kenardan
     * taşıyordu. Genişlik pencereye göre kısalıyor.
     */
    const en = Math.min(genislik, window.innerWidth - KENAR * 2);

    /*
     * Sağa hizalı: kutunun sağ kenarı düğmenin sağ kenarıyla
     * aynı. Taşarsa kenardan içeri çekiliyor.
     */
    let left = r.right - en;
    if (left < KENAR) left = KENAR;
    if (left + en > window.innerWidth - KENAR) left = window.innerWidth - KENAR - en;

    setYer({ top: r.bottom + 10, left, en });
  }, [capRef, genislik]);

  useLayoutEffect(() => {
    if (!open) { setYer(null); return; }
    olc();
  }, [open, olc]);

  /*
   * Kaydırma, yeniden boyutlandırma ve header'ın daralması
   * düğmeyi oynatıyor; kutu onu takip ediyor.
   *
   * ⚠ `capture: true` ŞART. Kaydırma iç bir kapta olabilir ve
   * `scroll` olayı kabarmaz; yakalama evresinde dinlemek
   * hepsini görüyor.
   */
  useEffect(() => {
    if (!open) return;
    const g = () => olc();
    window.addEventListener("resize", g);
    window.addEventListener("scroll", g, { passive: true, capture: true });
    return () => {
      window.removeEventListener("resize", g);
      window.removeEventListener("scroll", g, { capture: true } as EventListenerOptions);
    };
  }, [open, olc]);

  /*
   * Dışarı tıklama ve Esc kapatıyor.
   *
   * ⚠ `mousedown` KULLANILIYOR, `click` DEĞİL.
   * `click` ile dinlerken düğmeye basıp menüyü açan aynı olay
   * kabararak buraya ulaşıyor ve menü açılır açılmaz kapanıyordu.
   */
  useEffect(() => {
    if (!open) return;

    function disari(e: MouseEvent) {
      const hedef = e.target as Node | null;
      if (!hedef) return;
      if (kutu.current?.contains(hedef)) return;
      if (capRef.current?.contains(hedef)) return;
      if (kacisDesen && (hedef as HTMLElement).closest?.(kacisDesen)) return;
      onClose();
    }

    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }

    document.addEventListener("mousedown", disari);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", disari);
      window.removeEventListener("keydown", esc);
    };
  }, [open, onClose, capRef, kacisDesen]);

  if (!bagli || !open || !yer) return null;

  return createPortal(
    <div
      ref={kutu}
      role="menu"
      aria-label={etiket}
      style={{
        position: "fixed",
        top: yer.top,
        left: yer.left,
        width: yer.en,
        /*
         * ⚠ HEADER'DAN YÜKSEK.
         * Header 60, hizmet panelleri 190, tabaka örtüsü 300.
         * Menü header'ın üstünde ama tabakanın altında kalmalı:
         * bir tabaka açıkken menü onun önüne geçmemeli.
         */
        zIndex: 240,
        /*
         * Çok öğeli menü uzun ekranlarda taşabiliyor; kendi
         * içinde kayıyor.
         */
        maxHeight: `calc(100dvh - ${yer.top + KENAR}px)`,
        overflowY: "auto",
        padding: 12,
        borderRadius: 22,
        background: "var(--s1)",
        border: "1px solid var(--bd-kart)",
        boxShadow: "0 18px 50px rgba(0,0,0,.32)",
        animation: "kb-dropdown .16s cubic-bezier(.2,.9,.25,1.05)",
        transformOrigin: "top right",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
