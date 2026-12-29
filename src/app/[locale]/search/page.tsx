import type { Metadata } from "next";
import { assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { searchArticles } from "@/lib/queries";
import { t } from "@/lib/format";
import FeatureGrid from "@/components/home/FeatureGrid";
import type { Locale } from "@/i18n/config";
import AramaEkrani from "@/components/search/AramaEkrani";
import { getMostRead, getLatest } from "@/lib/queries";
import { pickImage } from "@/lib/media";

// Arama sorgusu her seferinde farklı; önbelleklemenin anlamı yok.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = assertLocale(rawLocale);
  const dict = await getDictionary(locale);
  return { title: dict.search.title, robots: { index: false } };
}

/**
 * Gündemdeki aramalar.
 *
 * Arama sorguları saklanmıyor (kişisel veri); terimler son
 * günlerin en çok okunan haber başlıklarından türetiliyor.
 * 41: yanlarındaki "+312%" gibi artış oranları sabit, uydurma
 * sayılardı — kaldırıldı.
 */
async function trendAramalar(locale: Locale) {
  const enCok = await getMostRead(5, locale).catch(() => []);
  const terimler = enCok.map((a) => a.title.split(/\s+/).slice(0, 4).join(" ").toLocaleLowerCase("tr"));
  return [...new Set(terimler)].map((terim) => ({ terim }));
}

export default async function SearchPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ locale: rawLocale }, { q }] = await Promise.all([params, searchParams]);
  const locale = assertLocale(rawLocale);
  const dict = await getDictionary(locale);
  const query = (q ?? "").trim();
  /*
   * Sonuç, trend ve öneriler paralel çekiliyor: sorgu boşken
   * arama hiç çalışmıyor, dolduğunda alt bölümler zaten
   * gizleniyor ama veri hazır bekliyor.
   */
  const [results, trendler, oneriler] = await Promise.all([
    query ? searchArticles(query, 30, locale) : Promise.resolve([]),
    query ? Promise.resolve([]) : trendAramalar(locale),
    query ? Promise.resolve([]) : getLatest(4, locale).catch(() => []),
  ]);

  return (
    <div className="kb-arama-sayfa">
      <AramaEkrani
        locale={locale}
        ilkSorgu={query}
        sonucVar={results.length > 0}
        trendler={trendler}
        oneriler={oneriler.map((a) => ({
          slug: a.slug,
          baslik: a.title,
          gorsel: pickImage(a.cover, "card") ?? pickImage(a.cover, "thumb"),
          guvenli: a.cocuk_guvenli ?? null,
        }))}
      />

      {/*
        Sonuçlar yalnızca arama yapıldığında. Boş sorguda
        `AramaEkrani` trend ve önerileri gösteriyor.
      */}
      {query && (
        results.length > 0
          ? (
            <section className="kb-arama-sonuc" aria-label={dict.search.title}>
              <FeatureGrid articles={results} locale={locale} dict={dict} wrap />
            </section>
          )
          : (
            <p className="kb-arama-yok">
              {t(dict.search.noResults, { q: query })}
            </p>
          )
      )}
    </div>
  );
}
