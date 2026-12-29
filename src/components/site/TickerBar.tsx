import type { Quote } from "@/lib/types";
import { formatNumber } from "@/lib/format";
import { fiyatBasamak } from "@/lib/piyasa/sembol";
import type { Locale } from "@/i18n/config";

/** Şeritte akan en çok değer (panel: lib/piyasa-gosterim.ts › SERIT_EN_FAZLA ile aynı) */
export const SERIT_EN_FAZLA = 40;

/**
 * Kayan piyasa şeridi. Sonsuz akış için liste iki kez basılıp
 * -%50 ötelenir; ikinci kopya ekran okuyucudan gizlenir.
 */
export default function TickerBar({
  quotes, speedSec, locale,
}: {
  quotes: Quote[];
  speedSec: number;
  locale: Locale;
}) {
  /*
   * ┌─ ŞERİTTE BOŞLUK OLUŞUYORDU ⚠️ ────────────────────────────┐
   * │ Kaydırma tekniği doğruydu: aynı liste iki kez basılıp    │
   * │ %50 kaydırılıyor — bu kusursuz bir döngü verir.           │
   * │                                                              │
   * │ Ama YALNIZCA liste ekrandan genişse. Altı sembolle iki    │
   * │ kopya bile geniş ekranı dolduramıyor; içerik bitiyor,     │
   * │ boşluk görünüyor, sonra baştan başlıyor.                   │
   * │                                                              │
   * │ Liste yeterince uzun olana kadar çoğaltılıyor. Böylece    │
   * │ tek sembol bile olsa şerit dolu akıyor.                     │
   * └──────────────────────────────────────────────────────────────┘
   */
  const HEDEF_ADET = 18;
  /* 64: panelde seçilebilen değer sayısı arttı (tavan 500); şeritte ilk 40 akar — her sayfanın başlığı şişmesin */
  const liste = quotes.slice(0, SERIT_EN_FAZLA);
  const kopya = liste.length
    ? Math.max(1, Math.ceil(HEDEF_ADET / liste.length))
    : 1;

  const uzunListe = Array.from({ length: kopya }, () => liste).flat();

  const Row = ({ hidden = false }: { hidden?: boolean }) => (
    <div
      aria-hidden={hidden || undefined}
      style={{
        display: "flex", gap: 22, paddingInlineEnd: 22,
        fontSize: 11, fontWeight: 600, whiteSpace: "nowrap", color: "var(--mu)",
      }}
    >
      {uzunListe.map((q, i) => {
        const up = q.changePercent >= 0;
        return (
          <span key={`${q.key}-${i}-${hidden ? "b" : "a"}`}>
            {q.label}{" "}
            <b style={{ color: up ? "var(--ac2)" : "var(--dn)" }}>
              {formatNumber(q.value, locale, fiyatBasamak(q.value))}{" "}
              {up ? "+" : "−"}
              {formatNumber(Math.abs(q.changePercent), locale, 2)}%
            </b>
          </span>
        );
      })}
    </div>
  );

  return (
    <div data-ticker-bar data-hide-sb style={{ overflow: "hidden", padding: "6px 0", maxHeight: 40 }}>
      <div
        data-ticker
        style={{
          display: "flex", width: "max-content",
          /*
           * ┌─ ŞERİT ÇOK HIZLI AKIYORDU ⚠️ ────────────────────────┐
           * │ Liste ekranı doldursun diye çoğaltılıyor (bkz.      │
           * │ `kopya`). Ama süre sabit kaldığı için AYNI SÜREDE   │
           * │ daha uzun bir şerit kaydırılıyor — hız kopya sayısı │
           * │ kadar artıyordu.                                      │
           * │                                                        │
           * │ Süre kopya sayısıyla çarpılıyor: şerit ne kadar     │
           * │ uzarsa uzasın okuma hızı sabit kalıyor.              │
           * └────────────────────────────────────────────────────────┘
           */
          /* 64: 18'den uzun listede süre öğe sayısıyla uzar — hız 18 öğedeki hızda kalır (kısa listede eskisi gibi) */
          animation: `tick ${Math.round(speedSec * Math.max(kopya, uzunListe.length / HEDEF_ADET) * 10) / 10}s linear infinite`,
        }}
      >
        <Row />
        <Row hidden />
      </div>
    </div>
  );
}
