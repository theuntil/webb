import type { ReactNode } from "react";
import SayfaGecisi from "@/components/site/SayfaGecisi";

/**
 * Şablon her gezinmede yeniden kurulur: sayfanın istemci bileşenleri her sayfada temiz durumla başlar
 * (aynı bileşenli iki haber arasında okuma ilerlemesi, açık pencereler, yorum durumu taşınmaz).
 *
 * 53: saydamlık geçişi kaldırıldı — önceki sayfada görünen görseller yeni sayfa açılırken bir an kaybolup
 * yeniden geliyordu. 54: geçiş tarayıcının View Transitions API'siyle (SayfaGecisi): DOM öğelerinin
 * saydamlığına dokunulmuyor, eski sayfanın görüntüsü yerinde kalıp yenisi üstünde beliriyor.
 */
export default function Gecis({ children }: { children: ReactNode }) {
  return <SayfaGecisi>{children}</SayfaGecisi>;
}
