import KurulumEkrani from "./KurulumEkrani";
import { kip } from "@/lib/yapilandirma/sunucu";
import { webDurumu } from "@/lib/yapilandirma/paket";

/**
 * 30m · SİTEYİ YÖNETİM PANELİNE BAĞLAMA
 *
 * Web konteynerinde ortam değişkeni yok. Site ilk açıldığında (ya da
 * bağlantısı panelden kesildiğinde) bütün sayfalar buraya düşer
 * (middleware). Yönetici panelde Ayarlar › Altyapı › "Bağlantı kodu
 * oluştur" der, kodu buraya girer; site ayarlarını dakikada bir
 * yönetimden almaya başlar.
 */
export const dynamic = "force-dynamic";

export default function KurulumSayfasi() {
  const k = kip();
  const d = webDurumu();
  return (
    <KurulumEkrani
      ilk={{
        kip: k,
        iptal: d.iptal,
        bagliBekliyor: k === "kurulum" && d.bagli && !d.iptal,
      }}
    />
  );
}
