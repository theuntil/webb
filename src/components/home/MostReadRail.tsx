import { type Locale, haberYolu} from "@/i18n/config";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Article } from "@/lib/types";
import { pickImage } from "@/lib/media";
import CocukKapak from "@/components/site/CocukKapak";
import Link from "next/link";
import { GoreliZaman } from "@/components/site/ZamanSaglayici";

/**
 * En çok okunanlar. Numaralandırma süs değil: sıra gerçek
 * okunma sayısını taşıyor. Mobilde gizli (data-mob-hide) —
 * prototipteki davranışın aynısı.
 */
export default function MostReadRail({
  articles, locale, dict, hideOnMobile = true,
}: {
  articles: Article[];
  locale: Locale;
  dict: Dictionary;
  /** Ana sayfada mobilde gizli (prototipteki davranış); yan sütunda görünür */
  hideOnMobile?: boolean;
}) {
  if (!articles.length) return null;

  /* 36: tasarım kimliği — "Gündem" modülü: küçük görsel, başlık 3 satır (41: sıra rakamı yok) */
  return (
    <section {...(hideOnMobile ? { "data-mob-hide": "" } : {})} className="kb-modul" aria-label={dict.home.mostRead}>
      <h2 className="kb-modul-baslik">
        <span>{dict.home.mostRead}</span>
        <span style={{ fontSize: 12, fontWeight: 500, color: "var(--mu)" }}>{dict.home.last24h}</span>
      </h2>
      <ol className="kb-gundem">
        {articles.map((a) => {
          const img = pickImage(a.cover, "thumb", a.cover_url);
          return (
            <li key={a.id}>
              <span className="kb-g-gorsel">
                {img ? <img src={img} alt="" loading="lazy" /> : <VarsayilanGorsel />}
                {/* 44: küçük kapak — yalnız simge */}
                <CocukKapak guvenli={a.cocuk_guvenli} kucuk />
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <Link href={haberYolu(locale, a.slug, a.category_slug)}>{a.title}</Link>
                <span className="kb-g-alt" suppressHydrationWarning>
                  {a.category_name ? `${a.category_name} · ` : ""}<GoreliZaman iso={a.published_at} locale={locale} />
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
