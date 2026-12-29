import Icon from "@/components/ui/Icon";

/**
 * BEĞENİ / KAYDETME İKONU
 *
 * ┌─ İKİ ÇİZİM ÜST ÜSTE ⚠️ ───────────────────────────────────┐
 * │ Boş ve dolu çizim baştan çiziliyor, üst üste duruyor ve    │
 * │ yalnızca `opacity` değişiyor — basınca geçiş anlık.        │
 * │                                                              │
 * │ ⚠ DOSYA YOK (yama 276 denetimi): önceden `/icon/heart-     │
 * │   regular.svg` gibi dört dosya `<img>` ile çekiliyordu;    │
 * │   hiçbiri depoda yok. Haber sayfasında beğen/kaydet        │
 * │   düğmeleri boş ya da kırık görsel olarak çıkıyor, her     │
 * │   açılışta dört 404 yazıyordu. Artık kütüphane ikonu:      │
 * │   rengi düğmeden (`currentColor`) alıyor, iki temada da    │
 * │   doğru görünüyor. Buraya `<img>` geri KONMAMALI.          │
 * └──────────────────────────────────────────────────────────────┘
 */
export default function AksiyonIkon({
  tur, aktif, size = 18,
}: {
  tur: "heart" | "bookmark";
  aktif: boolean;
  size?: number;
}) {
  const ortak: React.CSSProperties = {
    position: "absolute", inset: 0,
    display: "grid", placeItems: "center",
    transition: "opacity .12s ease, transform .22s cubic-bezier(.34,1.56,.64,1)",
  };

  return (
    <span
      aria-hidden
      style={{
        position: "relative", display: "inline-block",
        width: size, height: size, flexShrink: 0,
      }}
    >
      <span style={{ ...ortak, opacity: aktif ? 0 : 1 }}>
        <Icon name={tur} size={size} />
      </span>
      <span
        data-dolu
        style={{
          ...ortak,
          opacity: aktif ? 1 : 0,
          transform: aktif ? "scale(1)" : "scale(.82)",
        }}
      >
        <Icon name={tur} size={size} dolu />
      </span>
    </span>
  );
}
