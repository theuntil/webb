"use client";

import { usePathname } from "next/navigation";
import { ciplakMi, panelMi } from "@/lib/sayfa-turu";

/* ══════════════════════════════════════════════════════════════
   ÇIPLAK DEĞİLSE GÖSTER

   ┌─ GEZİNMEDE TAKILI KALIYORDU ⚠️ ─────────────────────────────┐
   │ Düzen bir sunucu bileşeni ve sayfa türünü istek başlığından│
   │ okuyordu. Next.js düzeni istemci gezinmesinde yeniden      │
   │ çalıştırmıyor: ilk açılan sayfanın kararı sabit kalıyordu. │
   │                                                              │
   │ Sonuçları:                                                   │
   │   • Reels'ten bir habere geçince header gelmiyordu          │
   │   • Reklam şeritleri bir daha çizilmiyordu                   │
   │   • Okuma istatistiği kaydedilmiyordu                        │
   │                                                              │
   │ Hepsi sayfa yenilenince düzeliyordu; sebebi buydu.         │
   └──────────────────────────────────────────────────────────────┘

   ⚠ İLK ÇİZİMDE SUNUCUNUN KARARI KULLANILIYOR.
   Sunucu ile istemci farklı sonuç üretirse React uyumsuzluk
   hatası veriyor. İlk yüklemede ikisi aynı adrese baktığı için
   değerler örtüşüyor.
   ══════════════════════════════════════════════════════════════ */

export default function CiplakDegilse({
  sunucuCiplak, panelDeDahil = false, children,
}: {
  /** Sunucunun ilk çizimde hesapladığı değer */
  sunucuCiplak: boolean;
  /** Panel ekranlarında da gizlensin mi (footer için) */
  panelDeDahil?: boolean;
  children: React.ReactNode;
}) {
  const yol = usePathname();

  const gizle = yol
    ? ciplakMi(yol) || (panelDeDahil && panelMi(yol))
    : sunucuCiplak;

  if (gizle) return null;

  return <>{children}</>;
}
