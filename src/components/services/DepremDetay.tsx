"use client";
import Tabaka from "@/components/ui/Tabaka";
import type { Deprem } from "@/app/api/deprem/route";
import { renk } from "@/lib/deprem-renk";
import { useSozluk } from "@/i18n/SozlukBaglami";

/* ══════════════════════════════════════════════════════════════
   DEPREM AYRINTI PANELİ

   44: masaüstünde ortada, telefonda alttan — sitenin bütün
   pencereleriyle aynı kabuk (`Tabaka`).
   ══════════════════════════════════════════════════════════════ */

export default function DepremDetay({
  deprem, onKapat,
}: {
  deprem: Deprem | null;
  onKapat: () => void;
}) {
  const sz = useSozluk();
  /*
   * 44: kabuk `Tabaka` (öbür pencerelerle aynı görünüm). Kapanış
   * animasyonu kabukta: kapat/dışa tıklama/Esc önce kaydırıp sonra
   * `onKapat`ı çağırıyor, seçim ondan sonra boşalıyor.
   */
  if (!deprem) return null;
  const d = deprem;

  const c = renk(d.buyukluk);
  const tarih = (() => {
    const t = new Date(d.tarih.replace(" ", "T"));
    if (Number.isNaN(t.getTime())) return d.tarih;
    return t.toLocaleString("tr-TR", {
      day: "numeric", month: "long", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  })();

  const satirlar = [
    { ad: sz.srv.magnitude, deger: d.buyukluk.toFixed(1) },
    { ad: sz.srv.depth, deger: `${d.derinlik.toFixed(1)} km` },
    { ad: sz.srv.date, deger: tarih },
    { ad: sz.srv.province, deger: d.il ?? "—" },
    { ad: sz.srv.district, deger: d.ilce ?? "—" },
    { ad: sz.srv.latitude, deger: d.enlem.toFixed(4) },
    { ad: sz.srv.longitude, deger: d.boylam.toFixed(4) },
  ];

  return (
    <Tabaka
      acik={deprem !== null}
      kapat={onKapat}
      baslik={sz.srv.quakeDetail}
      yukseklik="oto"
      altlik={
        /* Harici harita bağlantısı — okur konumu tam olarak görmek isterse */
        <a
          className="kb-pencere-ana kb-pencere-tam"
          href={`https://www.openstreetmap.org/?mlat=${d.enlem}&mlon=${d.boylam}#map=11/${d.enlem}/${d.boylam}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {sz.srv.openInMap}
        </a>
      }
    >
      <div className="kb-pencere-govde kb-deprem-detay">
        <div className="kb-deprem-detay-ust">
          <span className="kb-deprem-detay-mag" style={{ ["--m" as string]: c }}>{d.buyukluk.toFixed(1)}</span>
          <span className="kb-deprem-detay-yer">{d.yer}</span>
        </div>
        <dl className="kb-deprem-detay-liste">
          {satirlar.map((x) => (
            <div key={x.ad}>
              <dt>{x.ad}</dt>
              <dd>{x.deger}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Tabaka>
  );
}
