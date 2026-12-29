"use client";

import { usePathname } from "next/navigation";
import { ciplakMi, panelMi } from "@/lib/sayfa-turu";

/* ══════════════════════════════════════════════════════════════
   İÇERİK ALANI

   ┌─ GENİŞLİK GEZİNMEDE TAKILI KALIYORDU ⚠️ ──────────────────┐
   │ Düzen bir sunucu bileşeni ve genişliği istek başlığından   │
   │ (`x-kb-bare`, `x-kb-panel`) okuyordu. Next.js düzeni       │
   │ istemci tarafı gezinmede yeniden çalıştırmıyor: ilk        │
   │ açtığın sayfanın değeri sabit kalıyordu.                    │
   │                                                              │
   │ Giriş ya da hesap sayfasından bir habere geçince genişlik │
   │ %100'de kalıyor, içerik yan reklam şeritlerinin ALTINA     │
   │ giriyordu. Sayfa yenilenince düzelmesinin sebebi buydu.    │
   │                                                              │
   │ Artık adres istemcide okunuyor; her gezinmede yeniden      │
   │ hesaplanıyor.                                                │
   └──────────────────────────────────────────────────────────────┘

   ⚠ KURAL TEK YERDE.
   Listeler `src/lib/sayfa-turu.ts` içinde. Önce burada da ayrı
   bir kopya vardı; ikisi ayrışınca sunucu ve istemci farklı
   karar veriyor ve React uyumsuzluk hatası (#418) çıkıyordu.

   ⚠ İLK ÇİZİMDE SUNUCUNUN DEĞERİ KULLANILIYOR.
   Sunucu ile istemci aynı sonucu üretmezse React uyumsuzluk
   hatası veriyor. İlk yüklemede ikisi zaten aynı adrese
   baktığı için değerler örtüşüyor.
   ══════════════════════════════════════════════════════════════ */

export default function IcerikAlani({
  sunucuTamGenislik, children,
}: {
  /** Sunucunun ilk çizimde hesapladığı değer */
  sunucuTamGenislik: boolean;
  children: React.ReactNode;
}) {
  const yol = usePathname();

  /*
   * Adres henüz okunamadıysa (ilk kare) sunucunun kararı
   * kullanılıyor; böylece uyumsuzluk oluşmuyor.
   */
  const tamGenislik = yol
    ? ciplakMi(yol) || panelMi(yol)
    : sunucuTamGenislik;

  return (
    <main
      id="content"
      style={{
        maxWidth: tamGenislik ? "100%" : "var(--max)",
        marginInline: "auto",
        width: "100%",
        position: "relative",
      }}
    >
      {children}
    </main>
  );
}
