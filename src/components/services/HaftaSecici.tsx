"use client";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";

/* ══════════════════════════════════════════════════════════════
   SKORLAR — HAFTA ŞERİDİ (54)

   ┌─ SEÇİLİ HAFTA GÖRÜNMÜYORDU ⚠️ ─────────────────────────────┐
   │ Şerit 1'den başlıyordu; içinde bulunulan hafta (ör. 16)    │
   │ sağda, ekranın dışında kalıyordu — görmek için kaydırmak   │
   │ gerekiyordu. Şerit artık açılışta seçili haftaya kayıyor:  │
   │ bir önceki hafta solda, seçili hafta hemen yanında.        │
   └──────────────────────────────────────────────────────────────┘

   İlk çizim (sunucudan gelen sayfa): şeridin hemen ardındaki satır
   içi küçük betik (Scores.tsx › HAFTA_ILK_CIZIM; sunucu bileşeninde —
   istemci bileşeninde <script> çizilmez) şerit ekrana çizilmeden önce
   konumu ayarlıyor: sayfa açılınca kayma görünmüyor. Uygulama içi
   gezinmede ve hafta değişince aynı hesap çizimden önce
   (useLayoutEffect); seçilen hafta zaten tam görünüyorsa şerit yerinde
   kalıyor (tıklanan düğme kaçmıyor).
   ══════════════════════════════════════════════════════════════ */

function tamGorunur(n: HTMLElement, e: HTMLElement): boolean {
  const k = n.getBoundingClientRect(), b = e.getBoundingClientRect();
  return b.left >= k.left - 1 && b.right <= k.right + 1;
}

function basaKaydir(n: HTMLElement): void {
  const e = n.querySelector<HTMLElement>('[aria-current="page"]');
  if (!e) return;
  const o = (e.previousElementSibling as HTMLElement | null) ?? e;
  const s = getComputedStyle(n);
  const p = parseFloat(s.scrollPaddingInlineStart) || 0;
  const k = n.getBoundingClientRect(), b = o.getBoundingClientRect();
  n.scrollLeft += s.direction === "rtl" ? b.right - (k.right - p) : b.left - (k.left + p);
}

export default function HaftaSecici({
  haftalar, secili, etiket,
}: {
  haftalar: readonly number[];
  secili: number;
  etiket: string;
}) {
  const nav = useRef<HTMLElement | null>(null);
  const ilk = useRef(true);

  useLayoutEffect(() => {
    const n = nav.current;
    if (!n) return;
    const e = n.querySelector<HTMLElement>('[aria-current="page"]');
    if (!e) return;
    /* ilk açılışta (betik çalışmadıysa da) hizala; sonra yalnız seçilen görünmüyorsa */
    if (ilk.current || !tamGorunur(n, e)) basaKaydir(n);
    ilk.current = false;
  }, [secili]);

  return (
    <nav ref={nav} data-hide-sb className="kb-skor-haftalar" aria-label={etiket}>
      {haftalar.map((w) => (
        <Link key={w} href={`?week=${w}`} aria-current={w === secili ? "page" : undefined} className="kb-skor-hafta" scroll={false}>
          {w}
        </Link>
      ))}
    </nav>
  );
}
