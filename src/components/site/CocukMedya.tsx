"use client";
import type { ReactNode } from "react";
import { useCocukModu, ortulmeli, ortuNedeni } from "./CocukModu";
import { useSozluk } from "@/i18n/SozlukBaglami";

/* ══════════════════════════════════════════════════════════════
   ÇOCUK MODU — HABER MEDYASI (68)

   Kapak, kapak videosu ve haberin altındaki galeri/videolar çocuk
   modunda uygun denmemiş haberde HİÇ BASILMIYOR; yerine nötr bir
   örtü geliyor. Önce yalnız CSS bulanıklığı vardı: video katmanını
   ayrı çizen tarayıcılarda (Safari, bazı Android tarayıcıları)
   üst öğenin `filter`'ı videoya uygulanmıyor, kapak videosu da
   sessiz oynamaya devam ediyordu — medya açıkta kalıyordu.

   • React yüklenmeden: `<html data-cocuk="1">` tema betiğinde ilk
     boyamadan önce yazılıyor; globals.css › .kb-cocuk-medya içi
     görünmez (bulanık değil), yerinde nötr zemin.
   • Yüklenince (`hazir`): medya bileşeni hiç kurulmuyor — görsel
     inmez, video oynamaz; çocuk modu kapanınca yeniden kurulur.
   • `bos`: gösterilecek medya yoksa örtü de yok (yer kaplamaz).
   ══════════════════════════════════════════════════════════════ */
export default function CocukMedya({
  guvenli, bos, ortu = true, children,
}: {
  guvenli: boolean | null | undefined;
  /** gösterilecek medya yok — örtü çizilmez */
  bos?: boolean;
  /** false: kilitliyken örtü de çizilmez (haberin altındaki ek medya; metin zaten örtülü) */
  ortu?: boolean;
  children: ReactNode;
}) {
  const d = useSozluk();
  const { acik, hazir } = useCocukModu();
  const kilitli = hazir && ortulmeli(acik, guvenli);

  if (kilitli) {
    if (bos || !ortu) return null;
    const metin = ortuNedeni(guvenli) === "uygun_degil" ? d.article.notKidSafeLong : d.article.kidPendingLong;
    return (
      <div className="kb-cocuk-medya kb-cocuk-medya--ortu" data-kilitli="" role="img" aria-label={metin} title={metin}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /><path d="m3 3 18 18" />
        </svg>
      </div>
    );
  }

  return (
    <div className="kb-cocuk-medya" data-guvenli={guvenli === true ? "1" : undefined}>
      <div className="kb-cocuk-medya-ic">{children}</div>
    </div>
  );
}
