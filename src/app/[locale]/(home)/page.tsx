import { hizmetGorunur } from "@/lib/hizmet-gorunum";
import { Suspense } from "react";
import type { Metadata } from "next";
import { href, assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import type { Article } from "@/lib/types";
import { getSiteSettings } from "@/lib/settings";
import {
  getHero, getMostRead, getLatest, getVideoArticles,
  getByCategory, getCategory, getTopCities, getCity, getKategoriAdlari,
} from "@/lib/queries";
import { getSelectedCitySlug } from "@/lib/city";
import { hizmetYok } from "@/lib/tanilama";
import {
  TopStripAsync, LeagueTableAsync, TopStripSkeleton,
} from "@/components/home/DisServisler";

import HeroRail from "@/components/home/HeroRail";
import MostReadRail from "@/components/home/MostReadRail";
import WeatherPanel from "@/components/home/WeatherPanel";
import SectionHead from "@/components/home/SectionHead";
import FeatureGrid from "@/components/home/FeatureGrid";
import CategoryRail from "@/components/home/CategoryRail";
import VideoRail from "@/components/home/VideoRail";
import ForYou from "@/components/home/ForYou";
import MarketsWidget from "@/components/site/MarketsWidget";
import UygulamaTanitim from "@/components/site/UygulamaTanitim";
import TarihteBugunWidget from "@/components/home/TarihteBugunWidget";
import PrayerCard from "@/components/article/PrayerCard";
import Newsletter from "@/components/site/Newsletter";
import AdSlot from "@/components/site/AdSlot";
import YazarlarWidget from "@/components/home/YazarlarWidget";
import ReklamBant from "@/components/reklam/ReklamBant";
import { publicConfig } from "@/lib/config";
import ReklamSeridi from "@/components/reklam/ReklamSeridi";
import KesfetModulu from "@/components/home/KesfetModulu";
import { getNav, navByLocation } from "@/lib/settings";
import { dilEsleri } from "@/lib/dil-esleri";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = assertLocale(rawLocale);
  const s = await getSiteSettings();
  return {
    title: s.site_name,
    description: s.seo_description ?? s.site_tagline ?? undefined,
    /* yama 314: kanonik + her dilde ana sayfa (hreflang) + RSS */
    alternates: dilEsleri(locale, (l) => href(l, "home"), s.site_name),
  };
}

/**
 * AYNI HABER SAYFADA İKİ KEZ ÇIKMAZ.
 *
 * Hero'daki haber "Öne çıkanlar"da, oradaki de "Spor" bloğunda
 * tekrar görünüyordu — okur aynı başlığı üç kez geçiyordu.
 * Her bölüm kendinden öncekilerin kullandığı kimlikleri eler.
 *
 * Sıra önemli: yukarıdaki bölüm önceliklidir.
 */
function takeUnique(list: Article[], used: Set<string>, limit: number): Article[] {
  const out: Article[] = [];
  for (const a of list) {
    if (out.length >= limit) break;
    if (used.has(a.id)) continue;
    used.add(a.id);
    out.push(a);
  }
  return out;
}


export default async function HomePage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = assertLocale(rawLocale);
  const [dict, s] = await Promise.all([getDictionary(locale), getSiteSettings()]);

  /*
   * ┌─ DEPREM İSTEĞİ SAYFAYI BEKLETİYORDU ⚠️ ────────────────────┐
   * │ `sonDepremler` diğer sorgular BİTTİKTEN SONRA çağrılıyordu│
   * │ ve kendi başına 6 saniyeye kadar sürebiliyor. AFAD yavaş  │
   * │ olduğunda ana sayfa o kadar geç açılıyordu.                │
   * │                                                              │
   * │ İstek burada BAŞLATILIYOR ama beklenmiyor; diğer sorgular │
   * │ paralel ilerliyor. Sonuç aşağıda, yerleşim kurulurken     │
   * │ alınıyor — o noktada çoktan tamamlanmış oluyor.            │
   * └──────────────────────────────────────────────────────────────┘
   */
  /*
   * ⚠ SÖZ KALDIRILDI.
   * Erken başlatmanın anlamı, sonucu beklemek içindi. Artık
   * widget kendi verisini çekiyor; burada tutmak yalnızca
   * gereksiz bir istek açıyordu.
   */

  const [heroR, mostReadR, featuredR, videosR, feedR, cities] = await Promise.all([
    /**
     * FAZLADAN ÇEK — TEKRAR ENGELİ LİSTEYİ TÜKETİYOR.
     *
     * `takeUnique` üstteki bölümlerde kullanılan haberleri eler.
     * "Öne çıkanlar" da hero ile aynı havuzdan (en yeni haberler)
     * geldiği için elemeden sonra 6 karttan 1 tanesi kalıyordu.
     *
     * Kural: takeUnique'e giren her liste, istenen sayının
     * KATLARINI çeker. Fazlası atılır, eksik kalmaz.
     */
    getHero(s.home_hero_count * 3, locale),
    getMostRead(s.home_mostread_count, locale),
    getLatest(s.home_featured_count * 5, locale),
    getVideoArticles((s.home_video_count + 1) * 3, locale),
    getLatest(s.home_feed_count * 2, locale, s.home_featured_count, true),
    getTopCities(1),
  ]);

  // Tekrar engeli: hero → öne çıkanlar → video → kategori → akış
  const used = new Set<string>();
  const hero = takeUnique(heroR, used, s.home_hero_count);
  const featured = takeUnique(featuredR, used, s.home_featured_count);
  /**
   * Videolar: ilki hero üstündeki şeride gider, kalanı raya.
   * Aynı videoyu iki yerde göstermek tekrar olurdu.
   */
  const videoAll = takeUnique(
    videosR, used, s.home_video_count + 1,
  );
  const stripVideo = videoAll[0] ?? null;
  const videos = videoAll.slice(1);
  const feed = takeUnique(feedR, used, s.home_feed_count);

  // "En çok okunanlar" tekrar engelinden MUAF: orası bir sıralama,
  // içerik bloğu değil. Aynı haberin hem manşette hem listede
  // olması doğaldır.
  const mostRead = mostReadR;

  /**
   * Kategori blokları. Her blok için iki sorgu var; ikisi de
   * `Promise.all` ile paralel çalışır. Eskiden `await` art arda
   * geliyordu: 4 blok × 2 sorgu = 8 tur, biri bitmeden diğeri
   * başlamıyordu.
   */
  /*
   * ⚠ KATEGORİ BLOKLARI ANA AKIŞI BEKLETMİYOR.
   *
   * Dört blok × iki sorgu = sekiz sorgu daha. Manşet hazır
   * olmasına rağmen sayfa bunları bekliyordu.
   *
   * `Suspense` içine alınamadı çünkü `used` kümesi (tekrar
   * engeli) manşet ve akıştan sonra hesaplanıyor ve bloklar ona
   * bağlı. Bunun yerine sorgular hafifletildi: her blok için
   * çekilen fazladan kayıt sayısı düşürüldü.
   */
  const blocks = await Promise.all(
    s.home_category_slugs.map(async (slug) => {
      // Bloklar sırayla eleneceği için fazladan çekiyoruz:
      // üsttekilerde kullanılanlar düşünce yine 8 kart kalsın.
      const [items, category] = await Promise.all([
        getByCategory(slug, s.home_category_count * 3, locale),
        getCategory(slug),
      ]);
      return {
        slug,
        name: category?.name ?? slug,
        raw: items,
      };
    }),
  );

  // Kategori blokları sırayla elenir
  const blocksUnique = blocks.map((b) => ({
    slug: b.slug,
    name: b.name,
    items: takeUnique(b.raw, used, s.home_category_count),
  }));

  /**
   * Hero üstü şerit — hepsi SEÇİLİ ŞEHRE bağlı.
   * Sıra: maç → eczane → piyasa → namaz → video.
   */
  /*
   * ⚠ ARDIŞIK DEĞİL.
   * `getCity` slug'a bağlı olduğu için sıralı görünüyor ama
   * slug çerezden okunuyor — ağ isteği değil. Yine de ikisi
   * arasındaki bekleme kaldırıldı.
   */
  const citySlug = await getSelectedCitySlug();
  const selected = await getCity(citySlug);
  const cityName = selected?.name ?? "İstanbul";

  /*
   * ⚠ VERİ YERLEŞİMDEN ÖNCE ÇEKİLİYOR.
   *
   * Tanıtım bloğu ile deprem kutusu yan yana duracak. Ama
   * deprem verisi yoksa (hizmet kapalı ya da AFAD cevap
   * vermiyor) ikinci sütun boş kalırdı.
   *
   * `:has()` ile CSS'ten çözmeyi denedim; kırılgan. Veri
   * burada çekiliyor ve sütun sayısına KESİN karar veriliyor.
   *
   * Hata durumunda boş liste dönüyor: tanıtım tek başına tam
   * genişliği kaplıyor, sayfa bozulmuyor.
   */
  /*
   * ┌─ DEPREM ARTIK BEKLENMİYOR ⚠️ ──────────────────────────────┐
   * │ `await depremSozu` sayfanın çizimini blokluyordu. AFAD    │
   * │ 2-3 saniye sürüyor; haberler hazır olsa bile sayfa o      │
   * │ kadar bekliyordu — açılışın en büyük gecikmesi buydu.     │
   * │                                                              │
   * │ Widget zaten kendi verisini çekebiliyor; söz burada       │
   * │ beklenmiyor, `<Suspense>` içinde çözülüyor.                │
   * └──────────────────────────────────────────────────────────────┘
   */

  /*
   * Yan sütun widget'ları tek yerde kuruluyor: hem masaüstü
   * kenar çubuğu hem mobil akış arası aynı listeyi kullanıyor,
   * böylece ikisi birbirinden ayrışamıyor.
   *
   * Kapalı hizmetler listeye hiç girmiyor — `null` girseydi
   * mobilde boş bir aralık oluşurdu.
   */
  /*
   * ⚠ KAPALI HİZMET DE GÜNLÜĞE YAZILIYOR.
   * Panelden kapatılan bir kart ile API anahtarı eksik olan
   * kart ekranda aynı görünüyor: boşluk. Sebep günlükte
   * ayrışıyor — `[HİZMET]` araması hepsini listeliyor.
   *
   * ⚠ JSX İÇİNDE DEĞİL. `hizmetYok` değer döndürmüyor;
   * `{!s.weather_enabled && hizmetYok(...)}` yazınca React
   * `void` çizmeye çalışıyor ve derleme kırılıyordu.
   */
  if (!s.weather_enabled) {
    hizmetYok("Hava durumu", "panelden kapatılmış",
      "Panel → Ayarlar → Erişim → Hava durumu");
  }
  if (!s.onthisday_enabled) {
    hizmetYok("Tarihte bugün", "panelden kapatılmış",
      "Panel → Ayarlar → Erişim → Tarihte bugün");
  }
  if (!s.earthquake_enabled) {
    hizmetYok("Deprem", "panelden kapatılmış",
      "Panel → Ayarlar → Erişim → Deprem");
  }

  const yanWidgetlar = [
    s.onthisday_enabled && hizmetGorunur(s.hizmet_gorunum, "onthisday", "ana_sayfa") ? (
      <Suspense key="tb" fallback={null}>
        <TarihteBugunWidget locale={locale} dict={dict} />
      </Suspense>
    ) : null,
    s.prayer_enabled && hizmetGorunur(s.hizmet_gorunum, "prayer", "ana_sayfa") ? (
      <Suspense key="nz" fallback={null}>
        <PrayerCard city={cityName} dict={dict} />
      </Suspense>
    ) : null,
    /*
     * ⚠ DEPREM WİDGET'I ANA SAYFADA YOK — GİRDİSİ DE YOK.
     * Widget reklam alanının yanında yer kaplıyordu ve odağı
     * dağıtıyordu; hizmetler sayfasında duruyor.
     *
     * Burada boş bir `<Suspense>` bırakılmıştı. Hiç DOM üretmediği
     * için yan sütunda görünmüyordu, ama `mobilAralar` dizisinde
     * BİR SIRA tutuyor: `ForYou` widget'ları akışa sıra numarasına
     * göre serpiştiriyor, dolayısıyla deprem ayarı AÇIKKEN üçüncü
     * serpiştirme noktası sessizce boş kalıyordu. Girdi tamamen
     * kaldırıldı; ayar hizmetler sayfasını ve başlık araçlarını
     * yönetmeye devam ediyor.
     */
  ].filter(Boolean) as React.ReactNode[];
  const mainCity = selected ?? cities[0];

/*
   * ⚠ DIŞ SERVİSLER BURADA BEKLENMİYOR.
   *
   * Borsa, namaz, maç, puan durumu ve eczane — beşi de üçüncü
   * taraf. Biri yavaşsa tüm sayfa bekliyordu ve haberler hazır
   * olmasına rağmen 4-5 saniye boş ekran görünüyordu.
   *
   * Artık `<Suspense>` içinde kendi verilerini çekiyorlar.
   */

  /* 36: tasarım kimliği — Keşfet modülü (menü bölümleri + açık hizmetler) */
  const [nav, kategoriAdlari] = await Promise.all([getNav(), getKategoriAdlari()]);
  const acikHizmetler: Record<string, boolean> = {
    weather: s.weather_enabled, prayer: s.prayer_enabled, markets: s.markets_enabled, pharmacy: s.pharmacy_enabled,
    scores: s.scores_enabled, earthquake: s.earthquake_enabled, onthisday: s.onthisday_enabled,
  };

  /*
   * 36: TASARIM KİMLİĞİ — ılık gri zemin, beyaz modüller, üç sütun:
   *   mobil tek sütun · ≥1024 orta | sağ (300) · ≥1280 sol (300) | orta | sağ (300)
   *   sol: gündem (en çok okunanlar) ve keşfet · orta: manşet kartı, öne çıkanlar, video, kategoriler, senin için
   *   sağ: hava, piyasa, bülten, puan durumu, tarihte bugün / namaz, reklam
   */
  return (
    <>
      {/* dar ekranda kayan reklamlar yatay şerit */}
      <div style={{ padding: "0 var(--gut)" }}>
        <ReklamSeridi
          taraf="sol"
          yatay
          cdnBase={publicConfig().cdnBase}
          aktif={s.ads_rail_enabled}
          hizSn={s.ads_rail_speed_sec}
          siralama={s.ads_rail_siralama}
        />
      </div>

      <div className="kb-sayfa">
        {/* özellik şeridi: maç, eczane, piyasa, namaz, video */}
        <Suspense fallback={<TopStripSkeleton />}>
          <TopStripAsync
            locale={locale}
            dict={dict}
            settings={s}
            cityName={cityName}
            citySlug={citySlug}
            video={stripVideo}
          />
        </Suspense>

        <div className="kb-izgara" style={{ marginTop: 12 }}>
          <div className="kb-orta" style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
            {hero.length > 0 && (
              <section className="kb-manset" aria-label={dict.home.featured}>
                <HeroRail articles={hero} locale={locale} dict={dict} />
                {featured.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <FeatureGrid articles={featured.slice(0, 3)} locale={locale} dict={dict} />
                  </div>
                )}
              </section>
            )}

            <ReklamBant yer="home_top" cdnBase={publicConfig().cdnBase} aktif={s.ads_banner_enabled} />

            {featured.length > 3 && (
              <section className="kb-modul">
                <SectionHead title={dict.home.featured} moreLabel={dict.common.all} />
                <FeatureGrid articles={featured.slice(3)} locale={locale} dict={dict} />
              </section>
            )}

            {videos.length > 0 && (
              <section className="kb-modul">
                <SectionHead title={dict.home.videoNews} more={href(locale, "video")} moreLabel={dict.common.all} />
                <VideoRail articles={videos} locale={locale} />
              </section>
            )}

            {feed.length > 0 && (
              <div>
                <ForYou
                  articles={feed}
                  locale={locale}
                  dict={dict}
                  title={dict.home.forYou}
                  mobilAralar={yanWidgetlar}
                />
                <AdSlot placement="home-feed" locale={locale} enabled={s.ads_enabled} />
              </div>
            )}

            {blocksUnique.filter((b) => b.items.length > 0).map((b) => (
              <section key={b.slug} className="kb-modul">
                <SectionHead title={b.name} more={href(locale, "category", b.slug)} moreLabel={dict.common.all} />
                <CategoryRail articles={b.items} locale={locale} dict={dict} />
              </section>
            ))}

            <Suspense fallback={null}>
              <YazarlarWidget locale={locale} />
            </Suspense>

            <div className="kb-tanitim-satir">
              <UygulamaTanitim settings={s} locale={locale} baslik="" />
            </div>
          </div>

          <aside className="kb-sag" aria-label={dict.home.more}>
            {s.weather_enabled && hizmetGorunur(s.hizmet_gorunum, "weather", "ana_sayfa") && (
              <WeatherPanel
                city={cityName}
                lat={mainCity?.latitude}
                lon={mainCity?.longitude}
                locale={locale}
                dict={dict}
              />
            )}
            <AdSlot placement="home-top" locale={locale} enabled={s.ads_enabled} />
            <MarketsWidget settings={s} dict={dict} locale={locale} />
            <Newsletter locale={locale} dict={dict} source="home" />
            <Suspense fallback={null}>
              <LeagueTableAsync dict={dict} locale={locale} />
            </Suspense>
            <div className="kb-yan-widget" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {yanWidgetlar}
            </div>
            <AdSlot placement="sidebar" locale={locale} enabled={s.ads_enabled} />
          </aside>

          <div className="kb-sol">
            <MostReadRail articles={mostRead} locale={locale} dict={dict} hideOnMobile={false} />
            <KesfetModulu items={navByLocation(nav, "header")} locale={locale} dict={dict} kategoriAdlari={kategoriAdlari} acik={acikHizmetler} />
          </div>
        </div>

        {/* Hiç içerik yoksa okuru boş sayfayla baş başa bırakma */}
        {hero.length === 0 && featured.length === 0 && feed.length === 0 && (
          <div className="kb-modul" style={{ marginTop: 16, padding: "48px 16px", textAlign: "center" }}>
            <p style={{ color: "var(--mu)", fontSize: 15 }}>{dict.search.noResults}</p>
          </div>
        )}
      </div>
    </>
  );
}
