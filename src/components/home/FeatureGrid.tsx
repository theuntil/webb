import { type Locale, haberYolu} from "@/i18n/config";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";
import CocukKapak from "@/components/site/CocukKapak";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Article } from "@/lib/types";
import { pickImage, srcSet } from "@/lib/media";
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { GoreliZaman } from "@/components/site/ZamanSaglayici";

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
      {articles.map((a) => {
// Kartlar en fazla ~264px genişlikte. 800px "card" varyantını
        // basmak boşuna bant genişliği; 400px "thumb" retinada bile yeterli.
        const img = pickImage(a.cover, "thumb", a.cover_url);
        return (
          <Link
            key={a.id}
            href={haberYolu(locale, a.slug, a.category_slug)}
            style={{ display: "flex", flexDirection: "column", minWidth: 0, color: "var(--tx)" }}
          >
            <span
              style={{
                position: "relative", aspectRatio: "267/152", borderRadius: 12,
                overflow: "hidden", background: "var(--s3)",
              }}
            >
              {img && (
                <img
                  src={img}
                  srcSet={srcSet(a.cover)}
                  sizes="(max-width: 860px) 220px, 300px"
                  alt=""
                  loading="lazy"
                />
              )}
              {!img && <VarsayilanGorsel />}
              <CocukKapak guvenli={a.cocuk_guvenli} />
            </span>
            <span
              style={{
                fontSize: 12.5, fontWeight: 600, color: a.son_dakika ? "var(--son-dakika)" : a.category_color ?? "var(--kat-haber)",
                marginTop: 10,
              }}
            >
              {a.son_dakika ? dict.home.breaking : a.category_name ?? a.city_name ?? ""}
            </span>
            <span
              style={{
                fontSize: 15, fontWeight: 600, lineHeight: "19px",
                marginTop: 4, textWrap: "pretty",
              }}
            >
              {a.title}
            </span>
            <span
              style={{
                display: "flex", alignItems: "center", gap: 10,
                fontSize: 12, color: "var(--mu)", fontWeight: 600,
                marginTop: "auto", paddingTop: 8,
              }}
            >
              <span><GoreliZaman iso={a.published_at} locale={locale} /></span>
              <span style={{ display: "flex", alignItems: "center", gap: 9, marginInlineStart: "auto" }}>
                {(a.stats?.like_count ?? 0) > 0 && (
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Icon name="heart" size={13} />{a.stats!.like_count}
                  </span>
                )}
                {(a.stats?.comment_count ?? 0) > 0 && (
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <Icon name="comment" size={13} />{a.stats!.comment_count}
                  </span>
                )}
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
