/* Takip düğmesi ile sunucu arasında ortak türler (50) — sunucuya özgü değil */

export type TakipTuru = "yazar" | "kaynak" | "kategori" | "sehir" | "konu";

/** Sayfa çizilirken okunan takip durumu */
export interface TakipIlk {
  takip: boolean;
  takipci: number;
  /** Sunucunun çizim anı (ms) — tarayıcıdaki son bilgiyle karşılaştırmak için */
  an: number;
}
