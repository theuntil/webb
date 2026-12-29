"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  bildirimAc, bildirimKapat, bildirimDurumu, izinDegisinceIzle, DURUM_OLAYI, type BildirimDurumu,
} from "@/lib/bildirim";
import { useSozluk } from "@/i18n/SozlukBaglami";
import { sebepMetni } from "@/components/site/BildirimSwitch";
import { AyarAnahtari, AyarSatiri } from "./AyarParcalari";

/**
 * ANLIK BİLDİRİMLER — TEK ANAHTAR (44)
 *
 * Önceden iki ayrı satır vardı: "Telefona/tarayıcıya gönder" (hesabın push
 * ana anahtarı, kaydet düğmesiyle) ve "Bu cihazda bildirimler" (bu
 * tarayıcının aboneliği, hemen). Biri açık öteki kapalıyken bildirim
 * gelmiyordu ve okur hangisinin işe yaradığını anlamıyordu.
 *
 * Artık tek anahtar ve hemen geçerli:
 *   açınca  → bu tarayıcı abone olur (izin istenir) VE hesabın anlık
 *             bildirimleri açılır;
 *   kapatınca → bu tarayıcının aboneliği kalkar VE hesabın anlık
 *             bildirimleri kapanır (telefon uygulaması dahil).
 * Bu cihaz bildirim alamıyorsa (tarayıcı desteklemiyor, izin engelli,
 * iPhone'da ana ekrana eklenmemiş) anahtar yalnız hesabın anahtarıdır ve
 * nedeni satırda yazar. Hesap durumu verilmediyse kendisi okur.
 */
export default function AnlikBildirim({
  sehir, pushAcik, degisti,
}: {
  sehir: string | null;
  /** hesabın push ana anahtarı (bildirim_tercihlerim); verilmezse burada okunur */
  pushAcik?: boolean;
  degisti?: (acik: boolean) => void;
}) {
  const d = useSozluk();
  const [hesap, setHesap] = useState<boolean | null>(pushAcik ?? null);
  const [cihaz, setCihaz] = useState<BildirimDurumu | null>(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [uyari, setUyari] = useState<string | null>(null);

  useEffect(() => {
    if (pushAcik !== undefined) return;
    let iptal = false;
    void (async () => {
      const { data } = await supabaseBrowser().rpc("bildirim_tercihlerim");
      if (!iptal) setHesap(Boolean((data as { push_acik?: boolean } | null)?.push_acik ?? true));
    })();
    return () => { iptal = true; };
  }, [pushAcik]);

  /* cihaz durumu sunucuda bilinmiyor: ilk çizimde ölçülmüyor (hidrasyon uyumsuzluğu olmasın) */
  useEffect(() => {
    let iptal = false;
    const olc = () => { void bildirimDurumu().then((x) => { if (!iptal) setCihaz(x); }); };
    olc();
    window.addEventListener(DURUM_OLAYI, olc);
    const birak = izinDegisinceIzle(olc);
    return () => { iptal = true; window.removeEventListener(DURUM_OLAYI, olc); birak(); };
  }, []);

  const cihazUygun = cihaz === "kapali" || cihaz === "acik";
  const acik = hesap === true && (cihazUygun ? cihaz === "acik" : true);

  const kaydet = useCallback(async (v: boolean): Promise<boolean> => {
    const { error } = await supabaseBrowser().rpc("bildirim_tercih_kaydet", { p: { push_acik: v } });
    if (error) return false;
    setHesap(v);
    degisti?.(v);
    return true;
  }, [degisti]);

  const degistir = useCallback((ac: boolean) => {
    if (calisiyor || hesap === null || cihaz === null) return;
    setCalisiyor(true);
    setUyari(null);
    void (async () => {
      if (ac) {
        if (cihazUygun && cihaz !== "acik") {
          const s = await bildirimAc({ sehir: sehir || null, dil: document.documentElement.lang || "tr" });
          setCihaz(s.durum);
          if (!s.ok) {
            if (s.sebepKodu) setUyari(sebepMetni(s.sebepKodu, d));
            setCalisiyor(false);
            return;
          }
        }
        /* bildirimAc hesabı da açıyor; burada yeniden yazmak kaydın sonucunu ekrana kesin olarak getiriyor */
        if (hesap !== true && !(await kaydet(true))) setUyari(d.bildirim.hata);
      } else {
        if (cihaz === "acik") {
          const ok = await bildirimKapat();
          setCihaz(ok ? "kapali" : "acik");
          if (!ok) setUyari(d.common.notifTurnOffFailed);
        }
        if (hesap !== false && !(await kaydet(false))) setUyari(d.bildirim.hata);
      }
      setCalisiyor(false);
    })();
  }, [calisiyor, hesap, cihaz, cihazUygun, sehir, d, kaydet]);

  /*
   * Bu cihaz bildirim alamıyorsa nedeni (anahtar yine hesabın anahtarı: telefon
   * uygulaması için geçerli). Sunucuda tarayıcı bildirimi kurulmamışsa "kapalı"
   * demek, açık duran anahtarla çelişiyordu: yerine ne olduğunu söyleyen cümle.
   */
  const cihazNedeni: Partial<Record<BildirimDurumu, string>> = {
    desteklenmiyor: d.common.notifUnsupported,
    "anaekrana-ekle": d.common.notifAddToHome,
    yapilandirilmadi: d.hesapAyar.anlikCihazYok,
    engellendi: d.common.notifNeedPermission,
  };

  return (
    <AyarSatiri
      simge="bell"
      etiket={d.hesapAyar.anlik}
      deger={hesap === null || cihaz === null ? d.common.loading : acik ? d.hesapAyar.acik : d.hesapAyar.anlikKapali}
      not={uyari ?? (cihaz && !cihazUygun ? cihazNedeni[cihaz] ?? null : null)}
      eylem={
        <AyarAnahtari
          acik={acik}
          degis={degistir}
          etiket={d.hesapAyar.anlik}
          mesgul={calisiyor}
          devreDisi={hesap === null || cihaz === null}
        />
      }
    />
  );
}
