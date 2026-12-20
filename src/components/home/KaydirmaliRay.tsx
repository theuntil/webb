"use client";
/**
 * 51 · KAYDIRMALI RAY — ana sayfadaki yana kaydırılan sıralar (öne çıkanlar, videolu haberler,
 * kategori ve şehir sıraları). Dokunmatikte parmakla, masaüstünde iki yandaki yuvarlak düğmeyle
 * (fare tekerleği/izleme dörtgeni de çalışır). Düğme yalnız o yönde kaydırılacak kart varken görünür;
 * ölçülmeden önce gizli (ilk çizimde yanıp sönmez). Sağdan sola dillerde yönler kendiliğinden döner.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";

export default function KaydirmaliRay({
  children, onceki, sonraki, className, etiket,
}: {
  children: ReactNode;
  /** düğmelerin ekran okuyucu adı */
  onceki: string;
  sonraki: string;
  /** iç şeridin ek sınıfı (kart genişliği bundan) */
  className?: string;
  /** şeridin adı (bölüm başlığı) */
  etiket?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [kenar, setKenar] = useState<{ bas: boolean; son: boolean } | null>(null);

  const olc = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const sol = Math.abs(el.scrollLeft);
    const tasma = el.scrollWidth - el.clientWidth;
    setKenar({ bas: sol <= 2, son: tasma - sol <= 2 });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    olc();
    el.addEventListener("scroll", olc, { passive: true });
    const ro = new ResizeObserver(olc);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", olc); ro.disconnect(); };
  }, [olc]);

  const kaydir = (yon: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: yon * (rtl ? -1 : 1) * Math.max(160, el.clientWidth * 0.9), behavior: "smooth" });
  };

  return (
    <div className="kb-ray" data-olculdu={kenar ? "" : undefined}>
      <div ref={ref} className={`kb-ray-ic${className ? ` ${className}` : ""}`} data-hide-sb role="group" aria-label={etiket}>
        {children}
      </div>
      <button type="button" className="kb-ray-dugme kb-ray-dugme--onceki" aria-label={onceki}
        hidden={!kenar || kenar.bas} onClick={() => kaydir(-1)}>
        <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
      </button>
      <button type="button" className="kb-ray-dugme kb-ray-dugme--sonraki" aria-label={sonraki}
        hidden={!kenar || kenar.son} onClick={() => kaydir(1)}>
        <Icon name="chevronRight" size={18} strokeWidth={2.2} />
      </button>
    </div>
  );
}
