/**
 * 76 · KONU SAYFASI İSKELETİ — başlık (kapak bandı, ad, takip), medya arşivi ızgarası ve haber listesi.
 * Konu sayfası konu, medya, belgeler, takip durumu ve haberleri birlikte çekiyor; iskelet olmadan tıklamayla içerik
 * arasında boş ekran kalıyordu. Biçim sayfanın kendisiyle aynı (yerleşim zıplamaz).
 */
export default function Loading() {
  return (
    <div className="kb-kb-iskelet" aria-busy="true">
      <span className="kb-skeleton kb-kb-iskelet-kapak" />
      <div className="kb-kb-iskelet-satir">
        <span className="kb-skeleton kb-kb-iskelet-ad" />
        <span className="kb-skeleton kb-kb-iskelet-dugme" />
      </div>
      <span className="kb-skeleton kb-kb-iskelet-metin" />
      <span className="kb-skeleton kb-kb-iskelet-metin" data-kisa="1" />
      <div className="kb-kb-iskelet-izgara">
        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="kb-skeleton" />)}
      </div>
      <div className="kb-kb-iskelet-liste">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="kb-kb-iskelet-haber">
            <span className="kb-skeleton" />
            <span className="kb-skeleton" />
            <span className="kb-skeleton" data-kisa="1" />
          </div>
        ))}
      </div>
    </div>
  );
}
