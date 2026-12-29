import { publicConfig } from "@/lib/config";
import type { SiteSettings } from "@/lib/types";
import type { ReklamPaketi } from "@/lib/reklam-turleri";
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
export default function ReklamRaylari({ ayar, reklam, ust = "0px", alt = "0px", children }: {
  ayar: Pick<SiteSettings, "ads_rail_enabled" | "ads_rail_speed_sec" | "ads_rail_siralama">;
  /** Sayfayla birlikte sunucuda okunan reklamlar (lib/reklam-paketi.ts) */
  reklam: ReklamPaketi;
  /** Şeridin üstü ve altı: sayfanın ilk ve son görünen öğesiyle hizalansın (iç boşluklar kadar) */
  ust?: string;
  alt?: string;
  children: React.ReactNode;
}) {
  const cdn = publicConfig().cdnBase;
  const hiza = { "--serit-ust": ust, "--serit-alt": alt } as React.CSSProperties;
  /*
   * ⚠ YER YALNIZ ŞERİT AÇIK VE REKLAM VARSA AÇILIYOR.
   *   kapali → panelde kapalı; içerik daralmıyor
   *   bos    → açık ama gösterilecek reklam yok; içerik daralmıyor
   *   acik   → iki yanda şerit; içerik ilk çizimden itibaren dar
   * 50: karar sunucuda (liste sayfayla geliyor). Önce tarayıcı listeyi
   * okuyup "bos" yazıyordu: reklamsız sitede içerik önce daralıp sonra
   * genişliyor, sayfa yana zıplıyordu.
   */
  const durum = !ayar.ads_rail_enabled ? "kapali" : reklam.serit.length > 0 ? "acik" : "bos";
  return (
    <div className="kb-rayli" style={hiza} data-serit={durum}>
      {children}
      {/* Belgede içerikten SONRA: ekran okuyucu ve klavye önce haberi okur */}
      {durum === "acik" && (
        <>
          <ReklamSeridi taraf="sol" cdnBase={cdn} liste={reklam.serit} tohum={reklam.tohum}
            hizSn={ayar.ads_rail_speed_sec} siralama={ayar.ads_rail_siralama} />
          <ReklamSeridi taraf="sag" cdnBase={cdn} liste={reklam.serit} tohum={reklam.tohum}
            hizSn={ayar.ads_rail_speed_sec} siralama={ayar.ads_rail_siralama} />
        </>
      )}
    </div>
  );
}
