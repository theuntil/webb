"use client";
import { useCocukModu, ortulmeli, ortuNedeni } from "./CocukModu";
import { useSozluk } from "@/i18n/SozlukBaglami";

/**
 * ÇOCUK MODU AÇIKLAMASI (44) — haber sayfasında bir kez, başlığın
 * altında: neden bulanık ve tek dokunuşla çocuk modunu kapatma.
 * Parçaların kendisi `CocukParca` ile bulanıklaşıyor.
 *
 * ⚠ "YİNE DE GÖSTER" DEĞİL: tek tek açmak, kalan parçalar kapalıyken
 *   haberi okunamaz kılıyordu; düğme doğrudan çocuk modunu kapatıyor.
 */
export default function CocukUyari({ guvenli }: { guvenli: boolean | null | undefined }) {
  const d = useSozluk();
  const { acik, hazir, degistir } = useCocukModu();
  if (!hazir || !ortulmeli(acik, guvenli)) return null;

  return (
    <div className="kb-cocuk-uyari" role="status">
      <span className="kb-cocuk-uyari-simge" aria-hidden>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /><path d="m3 3 18 18" />
        </svg>
      </span>
      <span className="kb-cocuk-uyari-metin">
        {ortuNedeni(guvenli) === "uygun_degil" ? d.article.notKidSafeLong : d.article.kidPendingLong}
      </span>
      <button type="button" className="kb-cocuk-uyari-dugme" onClick={degistir}>{d.article.kidModeOff}</button>
    </div>
  );
}
