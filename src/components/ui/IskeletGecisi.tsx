import { ViewTransition, type ReactNode } from "react";

/**
 * 54 · İSKELETTEN İÇERİĞE YUMUŞAK GEÇİŞ.
 *
 * Bekleme iskeleti (loading.tsx) içerik gelince bir anda kayboluyordu. İskelet bu sınırla sarılı: içerik
 * hazır olunca tarayıcı iskeletin görüntüsünü içeriğin ÜSTÜNDE 160 ms'de siliyor (kimlik.css › kbIskeletCik).
 * İçeriğin kendisine dokunulmuyor (saydamlık, konum aynı) — görseller kaybolup yeniden gelmez.
 * Belirirken animasyon yok: iskelet sayfa geçişiyle birlikte geliyor (SayfaGecisi).
 */
export default function IskeletGecisi({ children }: { children: ReactNode }) {
  return (
    /* ad, iskeletin kendi kök öğesine veriliyor (ek sarmalayıcı yok: yerleşim aynı) */
    <ViewTransition exit="kb-iskelet-cik" default="none">
      {children}
    </ViewTransition>
  );
}
