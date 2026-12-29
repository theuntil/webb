import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { href, type Locale, assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getByCategoryVitrinli, getCategory, getMostRead } from "@/lib/queries";
import { getSiteSettings } from "@/lib/settings";
import ForYou from "@/components/home/ForYou";
import MostReadRail from "@/components/home/MostReadRail";
import Newsletter from "@/components/site/Newsletter";
import AdSlot from "@/components/site/AdSlot";
import { reklamPaketi } from "@/lib/reklam-paketi";
import CategoryExtras from "@/components/category/CategoryExtras";
import TakipDugmesi from "@/components/bildirim/TakipDugmesi";
import { takipIlkDurum } from "@/lib/takip-sunucu";
import { dilEsleri } from "@/lib/dil-esleri";

export const revalidate = 120;

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale);
  const c = await getCategory(slug);
  /* Gerçek 404 (botlarda üst bilgi akıştan önce çözülüyor) */
  if (!c) notFound();
  return {
    title: c.name,
    alternates: dilEsleri(locale, (l) => href(l, "category", slug)),
  };
}

export default async function CategoryPage({ params }: { params: Params }) {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale) as Locale;

  const [dict, s, category, items] = await Promise.all([
    getDictionary(locale),
    getSiteSettings(),
    getCategory(slug),
    /* 74: kategori vitrini listenin başında (akışın devamı aynı birleşik listeden: /api/feed) */
    getByCategoryVitrinli(slug, 40, locale),
  ]);
  if (!category) notFound();

  /* 50: yan sütun reklamı sayfayla birlikte (iskelet ve zıplama yok) */
  const [mostRead, reklam, takipIlk] = await Promise.all([
    getMostRead(5, locale), reklamPaketi(),
    /* 50: takip durumu sayfayla birlikte — düğme ilk çizimde doğru */
    takipIlkDurum("kategori", category.id),
  ]);
  /*
   * ⚠ `cdnBase` ARTIK OKUNMUYOR. Kategori kapağı sayfanın
   *   başından kaldırılınca (aşağıdaki başlık notuna bakın) bu
   *   satırın tek kullanıcısı da gitti; duran bir değişken
   *   bırakmak yerine silindi. Kart görselleri kendi adreslerini
   *   `src/lib/media.ts` üzerinden kuruyor.
   */

  /**
   * Ana sayfayla aynı düzen mantığı: önce manşet, sonra kategoriye
   * özel bölüm, sonra haber ızgarası. Düz liste okuru karşılamıyor.
   */

  return (
    <div style={{ padding: "var(--g) var(--gut) 40px" }}>
      {/* ┌─ SADE BAŞLIK — KAPAK GÖRSELİ KALDIRILDI ⚠️ ──────────────┐
          │ Burada iki ayrı düzen vardı: kapağı olan kategoride     │
          │ başlık 21:9 bir görselin üstüne biniyor, olmayanda sade │
          │ duruyordu.                                                │
          │                                                            │
          │ Banner kaldırıldı. Sebep tasarım kararı: sayfanın ilk    │
          │ ekranını kategoriyle ilgisi olmayan büyük bir fotoğraf   │
          │ kaplıyor, manşet haberinin görseli aşağı itiliyordu.     │
          │ Okurun aradığı şey haberler; kategori adı tek satırda    │
          │ yetiyor.                                                   │
          │                                                            │
          │ ⚠ `cover_key` VERİTABANINDA DURUYOR. Sütun silinmedi,   │
          │   panelden hâlâ yüklenebiliyor ve paylaşım kartında     │
          │   (og:image) kullanılıyor — yalnızca sayfanın başına    │
          │   basılmıyor. Geri istenirse tek iş bu bloğu değiştirmek.│
          └────────────────────────────────────────────────────────────┘ */}
      <header style={{ display: "flex", alignItems: "center", gap: 12, margin: "10px 0 20px" }}>
        <span
          aria-hidden
          style={{ width: 5, height: 30, borderRadius: 3, background: category.color }}
        />
        <h1 style={{ fontSize: "var(--h1)", fontWeight: 800, letterSpacing: "-.03em" }}>
          {category.name}
        </h1>
        {/* 30e: kategori takibi — haberleri "Takip ettiklerim" akışına girer (push yok) */}
        <span style={{ marginInlineStart: "auto" }}>
          <TakipDugmesi tur="kategori" hedefId={category.id} locale={locale} dict={dict} ilk={takipIlk} />
        </span>
      </header>

      {items.length === 0 ? (
        <p className="muted">{dict.search.noResults}</p>
      ) : (
        <>
          {/*
            ┌─ 43: MANŞET ALANI KALDIRILDI, GÖRÜNÜM SEÇİMİ GELDİ ⚠️ ────┐
            │ Okur: "kategori sayfasında başta büyük manşet alanı      │
            │ olmasın" ve "ana sayfadaki 'Sana özel'deki kart görünümü  │
            │ seçimi burada da olsun". İlk dört haber artık manşet       │
            │ rayında değil, akışın başında. Akış ana sayfanınkiyle     │
            │ AYNI bileşen (liste/kart anahtarı, tercih tarayıcıda      │
            │ ortak); kaydırınca bu kategoriden devam ediyor.            │
            └──────────────────────────────────────────────────────────┘
          */}

          {/* ---- kategoriye özel bölüm (spor / ekonomi / sağlık) ----
                 Dış servise bağlı; sayfanın geri kalanını bekletmesin
                 diye Suspense içinde. */}
          <Suspense fallback={null}>
            <CategoryExtras slug={slug} locale={locale} dict={dict} />
          </Suspense>

          <ForYou
            key={slug}
            articles={items}
            locale={locale}
            dict={dict}
            title={dict.home.sonHaberler}
            kaynak={{ kategori: slug }}
            sidebar={
              <>
                <MostReadRail articles={mostRead} locale={locale} dict={dict} hideOnMobile={false} />
                <Newsletter locale={locale} dict={dict} source="category" />
                <AdSlot placement="sidebar" locale={locale} enabled={s.ads_enabled} ilk={reklam.yuva.sidebar ?? null} />
              </>
            }
          />
        </>
      )}
    </div>
  );
}
