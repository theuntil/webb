/* ══════════════════════════════════════════════════════════════
   MAĞAZALARIN KENDİ LOGOLARI (54)

   App Store → App Store simgesi (mavi "A"), Google Play → Google
   Play'in dört renkli üçgeni, AppGallery → Huawei AppGallery simgesi.
   Panelde kullanılan logolarla aynı kaynak (panel public/assets/logos;
   sitede küçültülmüş kopya: public/magaza/).

   ⚠ APPLE LOGOSU YOK. App Store düğmesinde elma çiziliydi — mağazanın
   logosu değil, şirketin logosu. Yansız simgeler (ızgara, telefon,
   çanta) de kalktı: okur mağazayı logosundan tanıyor.

   Panelden rozet görseli yüklenmişse çağıran yer onu basıyor; bu
   bileşen yalnız rozet yokken.
   ══════════════════════════════════════════════════════════════ */

export type MagazaKodu = "ios" | "android" | "huawei";

const GORSEL: Record<Exclude<MagazaKodu, "android">, string> = {
  ios: "/magaza/app-store.webp",
  huawei: "/magaza/appgallery.webp",
};

export default function MagazaLogosu({ tur, boyut }: { tur: MagazaKodu; boyut: number }) {
  if (tur === "android") {
    return (
      <svg width={boyut} height={boyut} viewBox="0 0 24 24" aria-hidden style={{ display: "block", flexShrink: 0 }}>
        <path fill="#00D7FE" d="M3.6 1.8c-.3.3-.5.8-.5 1.4v17.6c0 .6.2 1.1.5 1.4l.1.1 9.9-9.9v-.2L3.6 1.8z" />
        <path fill="#FFBC00" d="m16.8 15.7-3.2-3.3v-.2l3.2-3.3.1.1 3.9 2.2c1.1.6 1.1 1.6 0 2.3l-4 2.2z" />
        <path fill="#FF3A44" d="m16.9 15.6-3.3-3.3-10 10c.4.4 1 .4 1.7.1l11.6-6.8z" />
        <path fill="#00F076" d="M16.9 8.9 5.3 2.2c-.7-.4-1.3-.4-1.7.1l10 10 3.3-3.4z" />
      </svg>
    );
  }
  return (
    <img
      src={GORSEL[tur]}
      alt=""
      width={boyut}
      height={boyut}
      decoding="async"
      style={{ display: "block", width: boyut, height: boyut, flexShrink: 0 }}
    />
  );
}
