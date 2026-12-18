import { Suspense } from "react";

import { publicConfig } from "@/lib/config";
import type { SiteSettings } from "@/lib/types";
import ReklamSeridi from "./ReklamSeridi";

/* ══════════════════════════════════════════════════════════════
   YAN REKLAM RAYLARI (49)

   Yalnız ana sayfada ve haber sayfasında. Sayfanın içerik kabını
   sarar; iki dikey şerit kabın SOLUNA ve SAĞINA, sayfa düzeninin
   parçası olarak yerleşir (simetrik, aynı genişlik, aynı yükseklik).

   ┌─ SABİT DEĞİL ⚠️ ──────────────────────────────────────────────┐
   │ Eskiden şeritler kök düzende ve `position: fixed` idi:       │
   │ ekranın kenarına yapışıyor, içerik genişleyince ÜSTÜNE      │
   │ biniyordu; her sayfada görünüyordu.                           │
   │                                                                │
   │ Artık bu kabın içinde (`.kb-rayli`, konumlu) ve içerik       │
   │ kolonunun DIŞINDA duruyorlar; sayfayla birlikte kayıyorlar.  │
   │ Kolonun dışındaki boşluk `--max` kuralıyla ayrılıyor         │
   │ (globals.css, 1180 piksel ve üstü). Dar ekranda şerit yok;   │
   │ aynı reklamlar sayfanın üstündeki yatay şeritte akıyor.      │
   └────────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
export default function ReklamRaylari({ ayar, ust = "0px", alt = "0px", children }: {
  ayar: Pick<SiteSettings, "ads_rail_enabled" | "ads_rail_speed_sec" | "ads_rail_siralama">;
  /** Şeridin üstü ve altı: sayfanın ilk ve son görünen öğesiyle hizalansın (iç boşluklar kadar) */
  ust?: string;
  alt?: string;
  children: React.ReactNode;
}) {
  const cdn = publicConfig().cdnBase;
  const hiza = { "--serit-ust": ust, "--serit-alt": alt } as React.CSSProperties;
  /*
   * ⚠ YER YALNIZ ŞERİT AÇIKSA AÇILIYOR. Panelde kapalıysa içerik daralmıyor
   * (`data-serit="kapali"`). Açık ama gösterilecek reklam yoksa ya da liste
   * okunamazsa şerit bileşeni bunu "bos" yapıyor ve içerik eski genişliğine dönüyor.
   * Varsayılan "acik": reklamlı sayfada ilk çizimden itibaren yer hazır, içerik zıplamıyor.
   */
  return (
    <div className="kb-rayli" style={hiza} data-serit={ayar.ads_rail_enabled ? "acik" : "kapali"}>
      {children}
      {/* Belgede içerikten SONRA: ekran okuyucu ve klavye önce haberi okur */}
      <Suspense fallback={null}>
        <ReklamSeridi taraf="sol" cdnBase={cdn} aktif={ayar.ads_rail_enabled}
          hizSn={ayar.ads_rail_speed_sec} siralama={ayar.ads_rail_siralama} />
        <ReklamSeridi taraf="sag" cdnBase={cdn} aktif={ayar.ads_rail_enabled}
          hizSn={ayar.ads_rail_speed_sec} siralama={ayar.ads_rail_siralama} />
      </Suspense>
    </div>
  );
}
