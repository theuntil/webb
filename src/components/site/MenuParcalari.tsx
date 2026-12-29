"use client";
import Icon, { type IconName } from "@/components/ui/Icon";

/**
 * MOBİL MENÜ PARÇALARI (44)
 *
 * Menüdeki anahtar satırı: solda simge, ortada ad ve kısa durum,
 * sağda Wise anahtarı (hesap ayarlarındakiyle aynı `.kb-anahtar`).
 * Tema, çocuk modu ve bildirim anahtarları kendi mantıklarını
 * koruyor; menüde bu satırla çiziliyorlar (`gorunum="satir"`).
 */
export function MenuAnahtarSatiri({
  simge, etiket, alt, acik, degis, devreDisi, mesgul, uyari,
}: {
  simge: IconName;
  etiket: string;
  /** kısa durum ("Bildirimler açık") */
  alt?: string | null;
  acik: boolean;
  degis: () => void;
  devreDisi?: boolean;
  mesgul?: boolean;
  /** basılamadığında nedeni */
  uyari?: string | null;
}) {
  return (
    <div className="kb-mm-satir kb-mm-satir--anahtar">
      <span className="kb-mm-simge" aria-hidden><Icon name={simge} size={20} strokeWidth={1.7} /></span>
      <span className="kb-mm-metin">
        <span className="kb-mm-etiket">{etiket}</span>
        {alt ? <span className="kb-mm-alt">{alt}</span> : null}
        {uyari ? <span className="kb-mm-uyari" role="status">{uyari}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        className="kb-anahtar"
        aria-checked={acik}
        aria-label={etiket}
        aria-busy={mesgul || undefined}
        disabled={devreDisi || mesgul}
        onClick={degis}
      >
        <span aria-hidden />
      </button>
    </div>
  );
}
