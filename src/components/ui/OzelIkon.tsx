import Icon, { type IconName } from "@/components/ui/Icon";

/**
 * BEĞEN / KAYDET / KAPAT İKONLARI
 *
 * ┌─ NEDEN ARTIK `public/icon/` ALTINDAN OKUNMUYOR ⚠️ ─────────┐
 * │ Bu bileşen `/icon/heart-regular.svg` gibi beş dosyayı     │
 * │ `<img>` ile çekiyor, dosya gelmezse kütüphane ikonuna     │
 * │ düşüyordu. ÖLÇÜM (ağ kaydı, hesap paneli + reels):        │
 * │     404 /icon/bookmark-solid.svg                           │
 * │ Beş dosyanın HİÇBİRİ depoda yok — yani ekranda görünen    │
 * │ her zaman yedek ikon. Dosya denemesi karşılığında:        │
 * │   • her kartta bir başarısız istek + konsol hatası,       │
 * │   • hydration'a kadar süren boş bir kare.                 │
 * │                                                             │
 * │ İKİNCİ ÖLÇÜLEN RİSK: dosyalar eklenseydi `renk` verilmeyen│
 * │ çağrılar (KartCikarButonu) siyah çizimi filtresiz         │
 * │ basacaktı; koyu temada düğme boş görünecekti. `<img>`     │
 * │ `currentColor` miras ALMAZ, dolayısıyla tema uyumu için   │
 * │ tek yol kütüphane ikonudur.                                │
 * │                                                             │
 * │ Bu yüzden dosya yolu kaldırıldı. Çıktı, bugün ekranda     │
 * │ görünenin AYNISI; fark sadece 404'lerin bitmesi.          │
 * │ Marka ikonu istenirse `Icon` içine eklenmeli — buraya     │
 * │ `<img>` geri KONMAMALI.                                    │
 * └─────────────────────────────────────────────────────────────┘
 */
export type OzelIkonAdi =
  | "heart" | "heart-solid"
  | "bookmark" | "bookmark-solid"
  | "close";

const IKON: Record<OzelIkonAdi, IconName> = {
  "heart": "heart",
  "heart-solid": "heart",
  "bookmark": "bookmark",
  "bookmark-solid": "bookmark",
  "close": "close",
};

export default function OzelIkon({
  ad, size = 18, renk,
}: {
  ad: OzelIkonAdi;
  size?: number;
  /** `beyaz`: koyu zemin üstündeki düğmeler. Boş: metin rengini miras alır. */
  renk?: "beyaz" | "miras";
}) {
  /*
   * Dolu biçim kütüphanede yok; kalın çizgiyle ayırt ediliyor.
   * Durum farkı düğmenin `aria-pressed` değerinde ve zemin
   * renginde de duruyor, tek gösterge çizgi kalınlığı değil.
   */
  return (
    <Icon
      name={IKON[ad]}
      size={size}
      strokeWidth={ad.endsWith("-solid") ? 2.4 : 1.7}
      color={renk === "beyaz" ? "#fff" : undefined}
    />
  );
}
