import { fetchQuotes } from "@/lib/markets";
import { formatNumber } from "@/lib/format";
import type { SiteSettings } from "@/lib/types";
import type { Dictionary } from "@/i18n/get-dictionary";
import { href, type Locale } from "@/i18n/config";
import Sparkline from "@/components/home/Sparkline";
import Link from "next/link";

/** Yan sütun piyasa kutusu — şeritteki sembollerin tablo hali. */
export default async function MarketsWidget({
  settings, dict, locale, limit = 4,
}: {
  settings: SiteSettings;
  dict: Dictionary;
  locale: Locale;
  limit?: number;
}) {
  if (!settings.markets_enabled) return null;

  /*
   * ⚠ KESME SÜZGEÇTEN SONRA.
   * `slice(0, limit)` önce uygulanıyordu; listenin başındaki
   * semboller bu sağlayıcıda yoksa (XU100, BZ=F) kutu eksik
   * ya da boş çıkıyordu. Artık tüm liste çözülüyor, sonra
   * ilk `limit` tanesi alınıyor.
   */
  const quotes = (await fetchQuotes(settings.ticker_symbols)).slice(0, limit);
  // Sağlayıcı yanıt vermezse kutu yok (uydurma fiyat gösterilmez).
  if (!quotes.length) return null;

  /*
   * 54 · Biçim sınıflarda (globals.css › .kb-piyasa-kutu): kart kendi genişliğine bakıyor —
   * telefonda haberin altında ikişerli dizilimde (≤260 px) mini grafik, "gecikmeli veri" notu
   * gizli, satırlar sıkı; geniş yerde (yan sütun, ana sayfa) eskisiyle aynı.
   */
  return (
    <aside className="kb-piyasa-kutu">
      <div className="kb-piyasa-bas">
        <h3 className="kb-piyasa-baslik">{dict.services.markets}</h3>
        <span className="muted kb-piyasa-gecikme">{dict.services.delayed}</span>
      </div>

      <dl className="kb-piyasa-liste">
        {quotes.map((q) => {
          const up = q.changePercent >= 0;
          return (
            <div key={q.key} className="kb-piyasa-satir">
              <dt className="kb-piyasa-ad">{q.label}</dt>

              {/* mini grafik: yönü ve oynaklığı bir bakışta gösterir */}
              {/* 63: tanım listesinde satırın içinde yalnız dt/dd olabilir — grafik de bir dd (ekran okuyucuya gerek yok) */}
              {q.spark && q.spark.length > 1 && (
                <dd className="kb-piyasa-grafik" aria-hidden="true">
                  <Sparkline points={q.spark} up={up} />
                </dd>
              )}

              <dd className="kb-piyasa-deger">
                {formatNumber(q.value, locale, q.value > 1000 ? 0 : 2)}
                <span className="kb-piyasa-degisim" data-yon={up ? "yukari" : "asagi"}>
                  {up ? "+" : "−"}
                  {formatNumber(Math.abs(q.changePercent), locale, 2)}%
                </span>
              </dd>
            </div>
          );
        })}
      </dl>

      <Link href={href(locale, "services")} className="kb-piyasa-git">
        {dict.services.goToMarkets} →
      </Link>
    </aside>
  );
}
