"use client";
import { useRef } from "react";
import { useSozluk } from "@/i18n/SozlukBaglami";
import Tabaka from "./Tabaka";

/* ══════════════════════════════════════════════════════════════
   ONAY PENCERESİ

   Tarayıcının `confirm()` kutusu yerine.

   ⚠ NEDEN KENDİ PENCEREMİZ?
   `confirm()` işletim sisteminin kutusunu açıyor: siteyle
   hiç uyuşmayan bir görünüm, koyu temayı bilmiyor, metni
   biçimlendirilemiyor ve mobilde adres çubuğunun altında
   garip duruyor. Ayrıca ana iş parçacığını kilitliyor.

   44: kendi kabuğu kalktı — öbür pencerelerle aynı `Tabaka`
   (aynı genişlik, başlık, iç boşluk, düğmeler). Onay da vazgeç
   de pencere kayarak kapandıktan sonra bildiriliyor.
   ══════════════════════════════════════════════════════════════ */

export default function OnayPenceresi({
  acik, baslik, aciklama, onayYazi = "Sil", tehlike = true,
  onOnay, onIptal,
}: {
  acik: boolean;
  baslik: string;
  aciklama?: string;
  onayYazi?: string;
  tehlike?: boolean;
  onOnay: () => void;
  onIptal: () => void;
}) {
  const d = useSozluk();
  /* Kapanış animasyonu bitince hangisinin seçildiği */
  const onaylandi = useRef(false);

  return (
    <Tabaka
      acik={acik}
      rol="alertdialog"
      baslik={baslik}
      yukseklik="oto"
      kapat={() => {
        const onay = onaylandi.current;
        onaylandi.current = false;
        if (onay) onOnay(); else onIptal();
      }}
      altlik={(kapan) => (
        <div className="kb-pencere-alt">
          <button type="button" className="kb-pencere-vazgec" onClick={kapan}>{d.common.cancel}</button>
          <button
            type="button"
            className={tehlike ? "kb-pencere-tehlike" : "kb-pencere-ana"}
            onClick={() => { onaylandi.current = true; kapan(); }}
          >
            {onayYazi}
          </button>
        </div>
      )}
    >
      {aciklama ? (
        <div className="kb-pencere-govde">
          <p className="kb-pencere-metin">{aciklama}</p>
        </div>
      ) : null}
    </Tabaka>
  );
}
