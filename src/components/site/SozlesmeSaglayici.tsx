"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Sozlesme } from "@/lib/settings";
import { PLATFORM_SINIR } from "./PlatformScript";

/* ══════════════════════════════════════════════════════════════
   SÖZLEŞME BAĞLAMI

   Sunucu iki sözleşmeyi de gömüyor (web ve webmobil); burada
   hangisinin geçerli olduğu seçiliyor. Seçim `<html
   data-platform>` işaretinden okunuyor — o işaret sayfa
   boyanmadan önce konuyor, dolayısıyla ilk çizimde de doğru.

   ┌─ EKRAN DÖNDÜRÜLÜRSE ⚠️ ────────────────────────────────────┐
   │ Tablet yatay/dikey çevrildiğinde ya da pencere             │
   │ sürüklendiğinde sınır aşılabiliyor. `matchMedia`           │
   │ dinleniyor; işaret ve bağlam birlikte güncelleniyor.       │
   │ Dinlenmeseydi, dönmüş bir tablette eski platformun         │
   │ değerleri kalırdı.                                           │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

type Ikili = { web: Sozlesme; webmobil: Sozlesme };

const Baglam = createContext<Sozlesme | null>(null);

export function SozlesmeSaglayici({
  sozlesmeler, children,
}: { sozlesmeler: Ikili; children: React.ReactNode }) {
  /*
   * ⚠ İLK DEĞER 'web'.
   *   Sunucuda `matchMedia` yok; sunucu çizimi ile ilk istemci
   *   çizimi aynı olmazsa React hidrasyon uyarısı veriyor ve
   *   ağacı yeniden kuruyor. İkisi de 'web' ile başlıyor,
   *   gerçek değere ilk etkide geçiliyor — ama görsel fark
   *   `data-platform` üzerinden CSS ile zaten kapanmış oluyor.
   */
  const [mobil, setMobil] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(`(max-width:${PLATFORM_SINIR}px)`);
    const uygula = () => {
      setMobil(mq.matches);
      document.documentElement.setAttribute(
        "data-platform", mq.matches ? "webmobil" : "web");
    };
    uygula();
    mq.addEventListener("change", uygula);
    return () => mq.removeEventListener("change", uygula);
  }, []);

  const deger = useMemo(
    () => (mobil ? sozlesmeler.webmobil : sozlesmeler.web),
    [mobil, sozlesmeler],
  );

  return <Baglam.Provider value={deger}>{children}</Baglam.Provider>;
}

/**
 * Geçerli sözleşme.
 *
 * ⚠ SAĞLAYICI YOKSA PATLAMIYOR. Bazı küçük bileşenler
 *   (e-posta şablonu önizlemesi gibi) ağacın dışında
 *   çiziliyor; orada `null` dönüp çağıranın kendi
 *   varsayılanını kullanmasına izin veriliyor.
 */
export function useSozlesme(): Sozlesme | null {
  return useContext(Baglam);
}

/** Tek bir özelliğin açık olup olmadığı — sağlayıcı yoksa açık sayılıyor */
export function useOzellik(ad: keyof Sozlesme["ozellik"]): boolean {
  const s = useContext(Baglam);
  /* bilinmeyen/eksik bayrak açık sayılır (eski sunucu yeni anahtarı göndermeyebilir) */
  return s ? s.ozellik[ad] !== false : true;
}
