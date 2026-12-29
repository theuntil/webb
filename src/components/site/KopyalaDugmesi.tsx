"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";

/**
 * 60 · KOPYALA DÜĞMESİ (İletişim: e-posta, telefon, adres)
 *
 * Basınca değer panoya yazılır; simge 1,8 sn tik olur ve ekran okuyucuya "Kopyalandı" söylenir.
 * ⚠ Pano izni yoksa (güvensiz bağlam, tarayıcı reddetti) hiçbir şey olmuyor — "kopyalandı" yalanı yok.
 * Metin sözlükten gelir (sunucu bileşeni verir); düğme yalnız simgeyse adı `etiket`.
 */
export default function KopyalaDugmesi({
  deger, etiket, tamam, yazili = false,
}: {
  deger: string;
  etiket: string;
  tamam: string;
  /** true: simge + yazı ("Kopyala"); false: yalnız simge */
  yazili?: boolean;
}) {
  const [kopyalandi, setKopyalandi] = useState(false);
  const zaman = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (zaman.current) clearTimeout(zaman.current); }, []);

  const kopyala = async () => {
    try {
      await navigator.clipboard.writeText(deger);
    } catch {
      return;
    }
    setKopyalandi(true);
    if (zaman.current) clearTimeout(zaman.current);
    zaman.current = setTimeout(() => setKopyalandi(false), 1800);
  };

  return (
    <>
      <button
        type="button"
        className={yazili ? "kb-kr-dugme" : "kb-kr-dugme kb-kr-ikon-dugme"}
        data-tur="ikincil"
        data-durum={kopyalandi ? "tamam" : undefined}
        onClick={kopyala}
        aria-label={yazili ? undefined : etiket}
        title={yazili ? undefined : etiket}
      >
        <Icon name={kopyalandi ? "check" : "copy"} size={18} />
        {yazili ? <span>{kopyalandi ? tamam : etiket}</span> : null}
      </button>
      <span className="kb-kx-gizli" role="status" aria-live="polite">{kopyalandi ? tamam : ""}</span>
    </>
  );
}
