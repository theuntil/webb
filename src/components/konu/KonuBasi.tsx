import KonuAciklama from "@/components/konu/KonuAciklama";

/* ══════════════════════════════════════════════════════════════
   KONU BAŞLIĞI (76)

   Yazar ve yayıncı sayfalarının ortak başlığından (ProfilBasi) ayrıldı:
   konunun başlığında "Olay dosyası / Kişi dosyası" rozeti ve "N haber"
   sayısı YOK, kapak ve avatar yalnız gerçekten varsa çizilir.

     kapak + avatar   kapak, üstüne taşan avatar, ad
     yalnız kapak     kapak, altında ad (avatar yeri ayrılmaz)
     yalnız avatar    kapak bandı yok; avatar adın solunda
     hiçbiri          yalnız ad ve takip düğmesi

   Eskiden kapak yokken varsayılan bir şerit görseli, avatar yokken
   baş harfli boş daire basılıyordu: konu sayfası boş bir kullanıcı
   profiline benziyordu.

   Açıklama uzun olabilir (20.000 karakter): paragraflara bölünür,
   uzunsa "Devamını oku" ile açılır (metnin tamamı sayfada — arama
   motoru okur; yalnız görünümü kısaltılır).
   ══════════════════════════════════════════════════════════════ */

export default function KonuBasi({
  ad, altAd, aciklama, avatar, kapak, kisi, eylem, devam, daha,
}: {
  ad: string;
  altAd?: string | null;
  aciklama?: string | null;
  avatar?: string | null;
  kapak?: string | null;
  /** kişi dosyası: avatar daire; olay: yuvarlatılmış kare */
  kisi: boolean;
  eylem?: React.ReactNode;
  /** "Devamını oku" / "Daha az göster" */
  devam: string;
  daha: string;
}) {
  return (
    <header className="kb-kb" data-kapak={kapak ? "1" : "0"} data-avatar={avatar ? "1" : "0"}>
      {kapak && (
        <div className="kb-kb-kapak">
          <img src={kapak} alt="" fetchPriority="high" />
        </div>
      )}
      <div className="kb-kb-satir">
        {avatar && (
          <span className="kb-kb-avatar" data-kisi={kisi ? "1" : "0"}>
            <img src={avatar} alt="" />
          </span>
        )}
        <div className="kb-kb-metin">
          {/* Latin ad Arapça sayfada ters dönmesin (bkz. ProfilBasi: <bdi>) */}
          <h1><bdi>{ad}</bdi></h1>
          {altAd && <span className="kb-kb-alt"><bdi>{altAd}</bdi></span>}
        </div>
        {eylem && <div className="kb-kb-eylem">{eylem}</div>}
      </div>
      {aciklama && aciklama.trim() && <KonuAciklama metin={aciklama} devam={devam} daha={daha} />}
    </header>
  );
}
