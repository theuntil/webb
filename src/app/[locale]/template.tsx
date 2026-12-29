import type { ReactNode } from "react";
import { cizimBitinceBirak } from "@/lib/cizim-bellek";

/**
 * Şablon her gezinmede yeniden kurulur: sayfanın istemci bileşenleri her sayfada temiz durumla başlar
 * (aynı bileşenli iki haber arasında okuma ilerlemesi, açık pencereler, yorum durumu taşınmaz).
 *
 * 57: SAYFA GEÇİŞİ YOK. 54'teki yumuşak geçiş (React <ViewTransition>: eski sayfanın görüntüsü yenisinin altında
 * ~220 ms kalıyordu) yeni sayfaya geçerken önceki sayfanın parçaları duruyormuş gibi görünüyordu; kaldırıldı.
 * Yeni sayfa hazır olduğu anda doğrudan çizilir (iskeleti olan sayfada önce iskelet). 53'teki saydamlık
 * geçişi de yok: önceki sayfada görünen görseller kaybolup yeniden gelmez.
 */
export default function Sablon({ children }: { children: ReactNode }) {
  /* 65: gezinmede yerleşim yeniden çizilmez, şablon çizilir — bkz. lib/cizim-bellek.ts */
  cizimBitinceBirak();
  return <>{children}</>;
}
