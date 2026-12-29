import { type Locale, haberYolu} from "@/i18n/config";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";
import CocukKapak from "@/components/site/CocukKapak";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Article } from "@/lib/types";
import { pickImage, srcSet } from "@/lib/media";
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { GoreliZaman } from "@/components/site/ZamanSaglayici";
import { katRenkDegiskenleri } from "@/lib/renk";

/**
 * 51: "Öne çıkanlar" kartı — ana sayfadaki ızgarada ve kaydırmalı raylarda (öne çıkanlar,
 * kategori ve şehir sıraları) AYNI kart. FeatureGrid'den ayrıldı; görünüm değişmedi.
 */
export default function OneCikanKart({ a, locale, dict }: { a: Article; locale: Locale; dict: Dictionary }) {
// Kartlar en fazla ~264px genişlikte. 800px "card" varyantını
        // basmak boşuna bant genişliği; 400px "thumb" retinada bile yeterli.
        const img = pickImage(a.cover, "thumb", a.cover_url);
        return (
          <Link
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
            {/* 63: kategori rengi okunur tonda (açık ve koyu tema ayrı; lib/renk › katRenkDegiskenleri) */}
            <span
              className={!a.son_dakika && katRenkDegiskenleri(a.category_color) ? "kb-kat-renk" : undefined}
              style={{
                fontSize: 12.5, fontWeight: 600,
                ...(a.son_dakika ? { color: "var(--son-dakika)" } : katRenkDegiskenleri(a.category_color) ?? { color: "var(--kat-haber)" }),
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
}
