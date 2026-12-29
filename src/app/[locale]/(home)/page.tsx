import { hizmetGorunur } from "@/lib/hizmet-gorunum";
import { hizmetAyarOku } from "@/lib/hizmet-ayar";
import { Suspense } from "react";
import type { Metadata } from "next";
import { href, assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import type { Article } from "@/lib/types";
import { getSiteSettings } from "@/lib/settings";
import {
  getHero, getMostRead, getLatest, getVideoArticles,
  getByCategory, getCategory, getTopCities, getCity,
  getByCity, getByKonum, getCityKonumYolu, getKonum, getKategoriAdlari, kategoriAdi, getVitrin,
} from "@/lib/queries";
import HaberRayi from "@/components/home/HaberRayi";
import { sehirAdresi } from "@/components/site/sehir-adresi";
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
import VideoRail from "@/components/home/VideoRail";
import ForYou from "@/components/home/ForYou";
import MarketsWidget from "@/components/site/MarketsWidget";
import UygulamaTanitim from "@/components/site/UygulamaTanitim";
import TarihteBugunWidget from "@/components/home/TarihteBugunWidget";
import PrayerCard from "@/components/article/PrayerCard";
import Newsletter from "@/components/site/Newsletter";
import AdSlot from "@/components/site/AdSlot";
import YazarlarWidget from "@/components/home/YazarlarWidget";
import { AkisIskeleti, GundemIskeleti, HeroIskelet, KartIskeletleri } from "@/components/home/BosIskelet";
import ReklamBant from "@/components/reklam/ReklamBant";
import { publicConfig } from "@/lib/config";
import ReklamSeridi from "@/components/reklam/ReklamSeridi";
import ReklamRaylari from "@/components/reklam/ReklamRaylari";
import { reklamPaketi } from "@/lib/reklam-paketi";
import { pharmacyConfigured } from "@/lib/pharmacy";
import { sportsConfigured } from "@/lib/sports";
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

/**
 * 74: kategori ve şehir sırası — o kategorinin/şehrin VİTRİNİ en başta. Vitrin haberi tekrar engelinden muaf
 * (manşette de olsa sırasının başında durur: editör onu oraya koydu); kalan yer tekrar engeliyle dolar.
 */
function vitrinliSira(vitrin: Article[], list: Article[], used: Set<string>, limit: number): Article[] {
  const onde = vitrin.slice(0, limit);
  const vitrinde = new Set(onde.map((a) => a.id));
  for (const a of onde) used.add(a.id);
  return [...onde, ...takeUnique(list.filter((a) => !vitrinde.has(a.id)), used, limit - onde.length)];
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

  const [heroR, mostReadR, featuredR, videosR, feedR, cities, reklam] = await Promise.all([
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
    /* 50: reklamlar sayfayla birlikte — alanlar ilk çizimde yerinde, iskelet ve zıplama yok */
    reklamPaketi(),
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
      const [items, category, vitrin] = await Promise.all([
        getByCategory(slug, s.home_category_count * 3, locale),
        getCategory(slug),
        getVitrin("kategori", slug, locale),
      ]);
      return {
        slug,
        name: category?.name ?? slug,
        raw: items,
        vitrin,
      };
    }),
  );

  // Kategori blokları sırayla elenir
  const kategoriAdlari = await getKategoriAdlari();
  const blocksUnique = blocks.map((b) => ({
    slug: b.slug,
    name: kategoriAdi(kategoriAdlari, b.slug, locale, b.name),
    items: vitrinliSira(b.vitrin, b.raw, used, s.home_category_count),
  }));
  /*
   * 51 · ŞEHİR SIRALARI (Ankara, İstanbul…) — kategori sıralarının altında, aynı kartlarla.
   * Haberler şehrin KONUM sayfasındakiyle aynı (ilçeleri dahil: konum_idleri); şehrin konumu
   * eşlenmemişse birincil şehri o olan haberler. "Tümü" şehrin sayfasına gider.
   */
  const sehirBloklari = await Promise.all(
    (s.home_city_slugs ?? []).slice(0, 8).map(async (slug) => {
      const [sehir, konumYolu] = await Promise.all([getCity(slug), getCityKonumYolu(slug)]);
      if (!sehir) return null;
      const konum = konumYolu?.konum_yol ? await getKonum(konumYolu.konum_yol) : null;
      const [raw, vitrin] = await Promise.all([
        konum
          ? getByKonum(konum.id, s.home_category_count * 3, locale)
          : getByCity(slug, s.home_category_count * 3, locale),
        getVitrin("sehir", slug, locale),
      ]);
      return { slug, name: sehir.name, more: sehirAdresi(locale, { slug, konum_yol: konumYolu?.konum_yol ?? null }), raw, vitrin };
    }),
  );
  const sehirlerUnique = sehirBloklari
    .filter((b): b is NonNullable<typeof b> => b != null)
    .map((b) => ({ ...b, items: vitrinliSira(b.vitrin, b.raw, used, s.home_category_count) }))
    .filter((b) => b.items.length > 0);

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

  /* 50: hizmet şeridinde en az bir kart çıkabilir mi (iskelet kararı; bkz. TopStripAsync) */
  const seritOlasi = videoAll.length > 0
    || s.markets_enabled
    || (s.prayer_enabled && (hizmetGorunur(s.hizmet_gorunum, "prayer", "ana_sayfa") || hizmetAyarOku(s.hizmet_ayar).prayer.ramazan))
    || pharmacyConfigured()
    || sportsConfigured();

/*
   * ⚠ DIŞ SERVİSLER BURADA BEKLENMİYOR.
   *
   * Borsa, namaz, maç, puan durumu ve eczane — beşi de üçüncü
   * taraf. Biri yavaşsa tüm sayfa bekliyordu ve haberler hazır
   * olmasına rağmen 4-5 saniye boş ekran görünüyordu.
   *
   * Artık `<Suspense>` içinde kendi verilerini çekiyorlar.
   */

  return (
    /* şeridin üstü ilk şeritle (üst boşluk --g), altı son boşluktan (40) önce hizalı */
    <ReklamRaylari ayar={s} reklam={reklam} ust="var(--g)" alt="40px">
      {/*
        ⚠ SAYFANIN EN ÜSTÜ.
        Dar ekranda dikey sütunlar yok; kayan reklamlar burada
        yatay şerit olarak akıyor. Mini widget şeridinin de
        üstünde — istenen konum bu.
      */}
      <div style={{ padding: "0 var(--gut)" }}>
        <ReklamSeridi
          taraf="sol"
          yatay
          cdnBase={publicConfig().cdnBase}
          liste={reklam.serit}
          tohum={reklam.tohum}
          aktif={s.ads_rail_enabled}
          hizSn={s.ads_rail_speed_sec}
          siralama={s.ads_rail_siralama}
        />
      </div>

      {/* ---- hero üstü hizmet şeridi ---- */}
      <div style={{ padding: "var(--g) var(--gut) 0" }}>
        {/*
          50: iskelet yalnız şeritte kart çıkabilecekse. Kart çıkması kesin
          değilse (hiçbir hizmet açık değil, video yok) iskelet sonradan
          kapanıp sayfayı yukarı çekerdi.
        */}
        <Suspense fallback={seritOlasi ? <TopStripSkeleton /> : null}>
          <TopStripAsync
            locale={locale}
            dict={dict}
            settings={s}
            cityName={cityName}
            citySlug={citySlug}
            videolar={videoAll.slice(0, 3)}
          />
        </Suspense>
      </div>

      {/* ---- hero + hava paneli ---- */}
      <div
        style={{
          display: "flex", flexWrap: "wrap", gap: "var(--g)",
          padding: "var(--g) var(--gut) 0", alignItems: "flex-start",
        }}
      >
        <div style={{ flex: "3 1 var(--main)", minWidth: 0 }}>
          {/* 41: haber yokken iskelet (bölümler kaybolup sayfa kırık görünmesin) */}
          {hero.length > 0 ? <HeroRail articles={hero} locale={locale} dict={dict} /> : <HeroIskelet />}

          {/*
            Ana sayfa reklam bandı — öne çıkanların hemen
            üstünde, vitrinin altında.
          */}
          <ReklamBant yer="home_top" cdnBase={publicConfig().cdnBase}
            reklam={reklam.bant.home_top ?? null} aktif={s.ads_banner_enabled} />

          {/* hero altı: üç kart */}
          <div style={{ marginTop: "var(--g)" }}>
            {featured.length > 0
              ? <FeatureGrid articles={featured.slice(0, 3)} locale={locale} dict={dict} />
              : <KartIskeletleri adet={3} />}
          </div>
        </div>

        <div
          style={{
            flex: "1 1 var(--side)", minWidth: 0,
            display: "flex", flexDirection: "column", gap: "var(--g)",
          }}
        >
          {s.weather_enabled && hizmetGorunur(s.hizmet_gorunum, "weather", "ana_sayfa") && (
            <WeatherPanel
              city={cityName}
              lat={mainCity?.latitude}
              lon={mainCity?.longitude}
              locale={locale}
              dict={dict}
            />
          )}
          <AdSlot placement="home-top" locale={locale} enabled={s.ads_enabled} ilk={reklam.yuva["home-top"] ?? null} />
          {mostRead.length > 0
            ? <MostReadRail articles={mostRead} locale={locale} dict={dict} />
            : <div data-mob-hide=""><GundemIskeleti baslik={dict.home.mostRead} /></div>}
        </div>
      </div>

      {/* ---- öne çıkanlar (kalanı) — 51: yana kaydırılan sıra ---- */}
      {featured.length > 3 && (
        <div style={{ padding: "calc(var(--g) + 20px) var(--gut) 0" }}>
          <SectionHead title={dict.home.featured} moreLabel={dict.common.all} />
          <HaberRayi articles={featured.slice(3)} locale={locale} dict={dict} etiket={dict.home.featured} />
        </div>
      )}

      {/* ---- video haberler ---- */}
      {videos.length > 0 && (
        <div style={{ padding: "calc(var(--g) + 34px) var(--gut) 0" }}>
          <SectionHead
            title={dict.home.videoNews}
            more={href(locale, "video")}
            moreLabel={dict.common.all}
          />
          <VideoRail articles={videos} locale={locale} dict={dict} />
        </div>
      )}

      {/* ---- kategori sıraları (51: öne çıkanlar kartlarıyla, yana kaydırılan) ---- */}
      {/* haberi olmayan sıra basılmıyor (eskiden sürekli iskelet görünüyordu) */}
      {blocksUnique.filter((b) => b.items.length > 0).map((b) => (
        <div key={b.slug} style={{ padding: "calc(var(--g) + 34px) var(--gut) 0" }}>
          <SectionHead
            title={b.name}
            more={href(locale, "category", b.slug)}
            moreLabel={dict.common.all}
          />
          <HaberRayi articles={b.items} locale={locale} dict={dict} etiket={b.name} />
        </div>
      ))}

      {/* ---- şehir sıraları (51: Ankara, İstanbul…) ---- */}
      {sehirlerUnique.map((b) => (
        <div key={`sehir-${b.slug}`} style={{ padding: "calc(var(--g) + 34px) var(--gut) 0" }}>
          <SectionHead title={b.name} more={b.more} moreLabel={dict.common.all} />
          <HaberRayi articles={b.items} locale={locale} dict={dict} etiket={b.name} />
        </div>
      ))}

      {/*
        UYGULAMA TANITIMI + SON DEPREMLER

        ⚠ YAN YANA.
        Tanıtım tek başına tam genişlikteyken içinde büyük boş
        alanlar kalıyordu; başlık ve kartlar sola yığılıp sağ
        taraf boşa gidiyordu.

        Şimdi masaüstünde ikisi yan yana: tanıtım solda, son
        depremler sağda. Mobilde alt alta — dar ekranda yan yana
        ikisi de okunmaz olurdu.

        Deprem hizmeti kapalıysa tanıtım eskisi gibi tam
        genişliği kaplıyor; boş bir sütun bırakılmıyor.
      */}
      {/*
        Yazarlarımız — tanıtım bloğunun hemen üstünde.
        `Suspense`: yazar sorgusu sayfa açılışını geciktirmesin.
      */}
      <div style={{ padding: "0 var(--gut)" }}>
        <Suspense fallback={null}>
          <YazarlarWidget locale={locale} />
        </Suspense>
      </div>

      <div
        /*
         * ┌─ `kb-iki-sutun` KALDIRILDI ⚠️ ─────────────────────────┐
         * │ Bu satır iki kutu içindi ve ikincisi (deprem widget'ı)│
         * │ kaldırılmıştı. Sınıf kalınca ızgara 1.55fr + 1fr      │
         * │ olmaya devam ediyordu: masaüstünde tanıtım kutusu     │
         * │ ekranın yalnızca ~%61'ini kaplıyor, sağında boş bir   │
         * │ sütun duruyordu. Tek sınıfla artık tam genişlik.      │
         * │                                                          │
         * │ ⚠ MOBİL ETKİLENMİYOR: iki sütun kuralı zaten yalnızca │
         * │   `min-width: 1000px` içinde tanımlı.                  │
         * └──────────────────────────────────────────────────────────┘
         */
        className="kb-tanitim-satir"
        style={{ padding: "0 var(--gut)" }}
      >
        {/*
          57: blok her sayfada büyük başlıkla açılıyor (istek). Başlık
          panelden: Mobil uygulama › Web tanıtımı › Blok başlığı; boşsa
          sözlükteki "Uygulamamızı indirin". Ana sayfada ayrı başlık yok.
        */}
        <UygulamaTanitim settings={s} locale={locale} />
      </div>

      {/* ---- sana özel (41: haber yokken iskelet; yan sütun yine yerinde) ---- */}
      <div style={{ padding: "calc(var(--g) + 14px) var(--gut) 0" }}>
        <div
          style={{
            display: "flex", flexWrap: "wrap", gap: "var(--g)",
            alignItems: "flex-start",
          }}
        >
          <div
            data-home-wrap
            style={{
              flex: "2 1 var(--main)", minWidth: 0, maxWidth: "var(--feedMax)",
            }}
          >
            {/*
              ⚠ AYNI WIDGET'LAR İKİ YERDE.
              Masaüstünde yan sütunda, mobilde akışın arasında.
              CSS ile biri gizleniyor; ikisi aynı anda görünmüyor.

              Sunucu bileşenleri olduğu ve Wikimedia/AFAD
              istekleri istek başına önbelleklendiği için ikinci
              çizim ek ağ maliyeti getirmiyor.
            */}
            {feed.length > 0 ? (
              <ForYou
                articles={feed}
                locale={locale}
                dict={dict}
                title={dict.home.forYou}
                mobilAralar={yanWidgetlar}
              />
            ) : (
              <>
                <AkisIskeleti baslik={dict.home.forYou} />
                {/* akış yokken widget'lar mobilde akışın arasına giremiyor: altına */}
                {yanWidgetlar.length > 0 && (
                  <div className="kb-bos-widget">{yanWidgetlar}</div>
                )}
              </>
            )}
            <AdSlot placement="home-feed" locale={locale} enabled={s.ads_enabled} ilk={reklam.yuva["home-feed"] ?? null} />
          </div>

          <aside
            className="kb-yan-sutun"
            style={{
              flex: "1 1 var(--side)", minWidth: 0, marginTop: 58,
              display: "flex", flexDirection: "column", gap: 12,
            }}
          >
            <Newsletter locale={locale} dict={dict} source="home" />
            <Suspense fallback={null}>
              <LeagueTableAsync dict={dict} locale={locale} />
            </Suspense>
            <MarketsWidget settings={s} dict={dict} locale={locale} />

            {/*
              Piyasaların altında: tarihte bugün, namaz vakti,
              son depremler. Her biri ayrı `Suspense` içinde —
              biri yavaşlarsa diğerleri beklemiyor.
            */}
            {/*
              ⚠ SARMALAYICI GEREKLİ.
              Mobilde bu widget'lar akışın arasına taşınıyor;
              burada gizlenebilmeleri için ortak bir sınıf
              taşımaları gerekiyor.
            */}
            <div className="kb-yan-widget" style={{
              display: "flex", flexDirection: "column", gap: 12,
            }}>
              {yanWidgetlar}
            </div>

            <AdSlot placement="sidebar" locale={locale} enabled={s.ads_enabled} ilk={reklam.yuva.sidebar ?? null} />
          </aside>
        </div>
      </div>

      <div style={{ height: 40 }} />
    </ReklamRaylari>
  );
}
