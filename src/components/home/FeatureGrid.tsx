import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Article } from "@/lib/types";
import OneCikanKart from "./OneCikanKart";

/**
 * 3 sütunlu kart ızgarası (öne çıkanlar ve kategori blokları).
 * `data-feat` mobilde CSS ile yatay kaydırmaya döner —
 * prototipteki applyDevice davranışının karşılığı.
 */
export default function FeatureGrid({
  articles, locale, dict, wrap = false,
}: {
  articles: Article[];
  locale: Locale;
  dict: Dictionary;
  /**
   * true: uzun listeler (kategori, arama) — satır sonunda alta sarar.
   * false: ana sayfa blokları — mobilde yatay kaydırmaya döner.
   */
  wrap?: boolean;
}) {
  return (
    <div
      {...(wrap ? {} : { "data-feat": "", "data-hide-sb": "" })}
      style={
        wrap
          ? {
              display: "grid",
              gap: "var(--g)",
              gridTemplateColumns: "repeat(auto-fill, minmax(min(var(--card), 100%), 1fr))",
            }
          : { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "var(--g)" }
      }
    >
      {articles.map((a) => <OneCikanKart key={a.id} a={a} locale={locale} dict={dict} />)}
    </div>
  );
}
