"use client";
import { useCocukModu, ortulmeli, ortuNedeni } from "./CocukModu";
import { useSozluk } from "@/i18n/SozlukBaglami";

/**
 * Haber kartı kapak örtüsü.
 *
 * Çocuk modunda uygun denmemiş haberin kapağı nötr buzlu camla
 * örtülüyor (kırmızı perde "tehlike" hissi veriyordu; bu bir uyarı
 * değil, okurun tercihi). Kart TIKLANABİLİR kalıyor — örtü tıklamayı
 * alttaki bağlantıya geçiriyor; okur haberi açıp nedenini görebiliyor.
 *
 * 44: KÜÇÜK KAPAKTA YALNIZ SİMGE. "En çok okunanlar" gibi küçük
 * görsellerde cümle sığmıyor, kapağı dolduruyordu. Kartın ölçüsü
 * örtünün kendisinden okunuyor (CSS kap sorgusu, globals.css ›
 * .kb-cocuk-kapak): dar ya da alçak kapakta yalnız simge, cümle
 * `title` ve ekran okuyucu etiketinde. Bilinen küçük yerlerde `kucuk`.
 *
 * ⚠ Kart bileşenlerine dokunulmuyor: örtü kapak görselinin üstüne
 *   konumlanıyor; her kart türüyle çalışıyor.
 */
export default function CocukKapak({
  guvenli, kucuk,
}: {
  guvenli: boolean | null | undefined;
  /** her zaman yalnız simge (küçük kapak) */
  kucuk?: boolean;
}) {
  const d = useSozluk();
  const { acik, hazir } = useCocukModu();
  if (!hazir || !ortulmeli(acik, guvenli)) return null;
  const metin = ortuNedeni(guvenli) === "uygun_degil" ? d.article.notKidSafeLong : d.article.kidPendingLong;

  return (
    <span className="kb-cocuk-kapak" data-kucuk={kucuk ? "" : undefined} role="img" aria-label={metin} title={metin}>
      {/* Kapalı göz — "gizli" anlamını taşıyan tek simge */}
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
        <path d="m3 3 18 18" />
      </svg>
      <span className="kb-cocuk-kapak-metin" aria-hidden>{metin}</span>
    </span>
  );
}
