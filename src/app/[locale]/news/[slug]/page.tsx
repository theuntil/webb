import { hizmetGorunur } from "@/lib/hizmet-gorunum";
import { Suspense } from "react";
import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { href, dilAdi, TEMEL_DIL, icerikDili, ogDili, assertLocale, type Locale, haberYolu, profilYolu} from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getSiteSettings } from "@/lib/settings";
import {
  getArticleBySlug, getRelated, getComments, getCity, isArticleSaved, isArticleLiked,
  getHaberKonulari, getArticleLocales, getHaberKonumlari, getHaberDuzeltme, getHaberEskiAdres,
} from "@/lib/queries";
import { pickImage, paylasimGorseli, videoOynatilabilir } from "@/lib/media";
import { articleMinutes, plainText, t, tamTarih, relativeTime} from "@/lib/format";
import type { Comment } from "@/lib/types";
import Icon from "@/components/ui/Icon";
import ArticleHeader from "@/components/article/ArticleHeader";
import ListenBar from "@/components/article/ListenBar";
import ReadingSize from "@/components/article/ReadingSize";
import AiSummary from "@/components/article/AiSummary";
import CeviriIsteyici from "@/components/article/CeviriIsteyici";
import ArticleMediaArea from "@/components/article/ArticleMediaArea";
import SosyalGomuler from "@/components/article/SosyalGomuler";
import { gomuleriOku } from "@/lib/gomu";
import CocukParca from "@/components/site/CocukParca";
import CocukKapak from "@/components/site/CocukKapak";
import CocukUyari from "@/components/site/CocukUyari";
import IcerikOneri from "@/components/article/IcerikOneri";
import UygulamaButonlari from "@/components/article/UygulamaButonlari";
import WeatherCard from "@/components/article/WeatherCard";
import PrayerCard from "@/components/article/PrayerCard";
import Comments from "@/components/article/Comments";
import Newsletter from "@/components/site/Newsletter";
import MarketsWidget from "@/components/site/MarketsWidget";
import UygulamaTanitim from "@/components/site/UygulamaTanitim";
import BenzerHaberler, { BenzerHaberlerIskelet } from "@/components/article/BenzerHaberler";
import TarihteBugunWidget from "@/components/home/TarihteBugunWidget";
import { LeagueTableAsync } from "@/components/home/DisServisler";
import AdSlot from "@/components/site/AdSlot";
import MostReadRail from "@/components/home/MostReadRail";
import { getMostRead } from "@/lib/queries";
import { guvenliJsonLd } from "@/lib/format";
import Link from "next/link";
import HaberKimlik from "@/components/article/HaberKimlik";
import ReklamBant from "@/components/reklam/ReklamBant";
import { publicConfig } from "@/lib/config";
import ReklamSeridi from "@/components/reklam/ReklamSeridi";
import ReklamRaylari from "@/components/reklam/ReklamRaylari";
import { reklamPaketi } from "@/lib/reklam-paketi";
import { rssBaglantisi } from "@/lib/dil-esleri";

/* Sesli okuma jeneriği isteğe bağlı: dosya yoksa tarayıcı hiç istemesin (404) */
const JENERIK_VAR = (() => {
  try { return fs.existsSync(path.join(process.cwd(), "public", "voice", "giris.mp3")); } catch { return false; }
})();

export const revalidate = 300;

type Params = Promise<{ locale: string; slug: string }>;

/** Open Graph dil kodları (`og:locale`) */

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale);
  const a = await getArticleBySlug(slug, locale);
  /*
   * ⚠ GERÇEK 404 BURADAN: sayfada `loading.tsx` olduğu için gövde
   *   akmaya başlamış oluyor ve sayfadaki `notFound()` 200 + noindex
   *   veriyordu ("yumuşak 404"). Arama botlarında üst bilgi akıştan
   *   önce çözülüyor; burada çağrılınca bot gerçek 404 alıyor
   *   (silinen ya da saati gelmemiş zamanlanmış haber).
   * 55: adresi değişen yayınlanmış haberin ESKİ adresi güncel adrese kalıcı yönlenir (308).
   */
  if (!a) {
    const yeni = await getHaberEskiAdres(slug);
    if (yeni) permanentRedirect(haberYolu(locale, yeni.slug, yeni.kategori));
    notFound();
  }

  const [s, hazirDiller] = await Promise.all([
    getSiteSettings(),
    getArticleLocales(a.id),
  ]);

  /* O14 — önizlemelerin gösterebildiği JPEG; yoksa kapağın kendisi (53: panelden yüklenen `direct` dosyada
     bot biçimli adres kırıktı — pickImage iki türü de doğru çözüyor; videoda afiş) */
  const paylas = paylasimGorseli(a.cover);
  const eski = a.cover ? pickImage(a.cover, "full") : null;
  const gorsel = paylas
    ? { url: paylas.url, width: paylas.width, height: paylas.height, alt: a.title }
    : eski ? { url: eski, alt: a.title } : null;

  /*
   * ┌─ hreflang VE KANONİK (yama 276 · O16) ⚠️ ────────────────────┐
   * │ Çevirisi olmayan haberin İngilizce/Rusça/Arapça sayfası      │
   * │ Türkçe metin gösteriyor ama kendini o dilde kanonik         │
   * │ ilan ediyordu; dil eşleri hiç yoktu. Artık:                  │
   * │  · dil eşleri yalnız çevirisi HAZIR ve sitede açık diller   │
   * │  · çevirisi yoksa kanonik Türkçe sayfa (yinelenen içerik    │
   * │    tek adrese toplanır)                                       │
   * │  · og:locale gösterilen dil, og:url kanonik adres            │
   * └────────────────────────────────────────────────────────────────┘
   */
  const etkin = new Set<string>(s.enabled_locales ?? []);
  /* yama 314: haber temel dilde (Türkçe) yazılıyor; o dil yayında değilse varsayılan dil */
  const temel = icerikDili();
  const diller = hazirDiller.filter((d) => d === temel || etkin.has(d));
  const kanonik = haberYolu(a.translated ? locale : temel, a.slug, a.category_slug);
  const languages: Record<string, string> = Object.fromEntries(
    diller.map((d) => [d, haberYolu(d, a.slug, a.category_slug)]),
  );
  languages["x-default"] = haberYolu(temel, a.slug, a.category_slug);

  return {
    title: a.seo_title ?? a.title,
    description: a.seo_description ?? a.summary ?? undefined,
    /* yama 314: RSS de (sayfanın `alternates`'i yerleşiminkini değiştiriyor) */
    alternates: { canonical: kanonik, languages, types: rssBaglantisi(s.site_name) },
    openGraph: {
      title: a.title,
      description: a.summary ?? undefined,
      type: "article",
      url: kanonik,
      locale: ogDili(a.shownLocale),
      alternateLocale: diller.filter((d) => d !== a.shownLocale).map((d) => ogDili(d)),
      publishedTime: a.published_at,
      modifiedTime: a.edited_at ?? undefined,
      images: gorsel ? [gorsel] : undefined,
      siteName: s.site_name,
    },
    twitter: {
      card: "summary_large_image",
      images: gorsel ? [gorsel.url] : undefined,
    },
  };
}

/**
 * Haber gövdesini HER ZAMAN bir blok DİZİSİ olarak verir.
 *
 * ┌─ `(article.body ?? []).map` SAYFAYI ÇÖKERTİYORDU ⚠️ ───────┐
 * │ ÖLÇÜLEN HATA (sunucu günlüğü):                              │
 * │   TypeError: (Q.body ?? []).map is not a function           │
 * │   digest: '140240908'                                        │
 * │ Sonuç: haber sayfası hiç çizilmiyor, okur "Bir şeyler ters  │
 * │ gitti" ekranını görüyor — yorumlar dâhil her şey kayboluyor.│
 * │                                                              │
 * │ Sebep: `body` her satırda DİZİ DEĞİL. Test veritabanında    │
 * │ 59 haberin gövdesi `{"text": "..."}` biçiminde bir NESNE,   │
 * │ 28'i dizi. `?? []` yalnızca `null`/`undefined` yakalıyor;    │
 * │ nesne geçiyor ve `.map` patlıyor.                            │
 * │                                                              │
 * │ Gövde bota, editöre ve eski kayıtlara göre üç biçimde       │
 * │ gelebiliyor: dizi, tek nesne, düz metin. Üçü de kabul       │
 * │ ediliyor; tanınmayan bir şey gelirse boş dizi — sayfa yine  │
 * │ açılıyor, yalnızca gövde boş kalıyor.                        │
 * │                                                              │
 * │ ⚠ Buraya ham `article.body` ile `.map` GERİ YAZILMAMALI.   │
 * └──────────────────────────────────────────────────────────────┘
 */
type GovdeBlok = { type?: string; text?: string; [k: string]: unknown };

function govdeBloklari(ham: unknown): GovdeBlok[] {
  if (Array.isArray(ham)) return ham as GovdeBlok[];
  if (typeof ham === "string") {
    return ham.split(/\n{2,}/).filter(Boolean)
      .map((t) => ({ type: "paragraph", text: t }));
  }
  if (ham && typeof ham === "object") {
    const o = ham as GovdeBlok;
    /* Tek blok nesnesi: `{"text": "..."}` */
    if (typeof o.text === "string") return [o];
    /* Sarmalanmış biçim: `{"blocks": [...]}` */
    for (const alan of ["blocks", "bloklar", "content", "icerik"]) {
      const v = (o as Record<string, unknown>)[alan];
      if (Array.isArray(v)) return v as GovdeBlok[];
    }
  }
  return [];
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale) as Locale;

  const [dict, settings, article] = await Promise.all([
    getDictionary(locale),
    getSiteSettings(),
    getArticleBySlug(slug, locale),
  ]);
  if (!article) {
    /* 55: eski adres → güncel adres (üst bilgi önce çözülmediyse de burada) */
    const yeni = await getHaberEskiAdres(slug);
    if (yeni) permanentRedirect(haberYolu(locale, yeni.slug, yeni.kategori));
    notFound();
  }

  /*
   * ⚠ KONULAR DA BU DEMETTE.
   *   Ayrı bir `await` olarak eklendiğinde sayfa bir gidiş-dönüş
   *   daha bekliyordu; beşi birlikte gidiyor.
   */
  const [related, comments, city, mostReadR, saved, konular, konumlar, duzeltme, reklam, liked] = await Promise.all([
    getRelated(article, 8, locale)   /* metin arası öneri de aynı listeden besleniyor */,
    settings.comments_enabled ? getComments(article.id) : Promise.resolve([]),
    article.city_slug ? getCity(article.city_slug) : Promise.resolve(null),
    getMostRead(5, locale),
    isArticleSaved(article.id),
    getHaberKonulari(article.id),
    /* yama 317: haberin konumları (birincil önce) — konum sayfalarına bağlantı */
    getHaberKonumlari(article.id),
    /* 32 (M-02): görünür düzeltme notu */
    getHaberDuzeltme(article.id),
    /* 50: reklamlar sayfayla birlikte — alanlar ilk çizimde yerinde, iskelet ve zıplama yok */
    reklamPaketi(),
    /* 50: beğeni de sayfayla birlikte (kaydetme gibi) — düğme ilk çizimde doğru */
    settings.likes_enabled === false ? Promise.resolve(false) : isArticleLiked(article.id),
  ]);
  const mostRead = mostReadR;

  const mins = articleMinutes(article);
  const bodyText = plainText(article.body, article.summary);
  /*
   * Video ve görselleri ayır: videolar tam genişlikte, görseller
   * küçük şerit hâlinde; ikisi de galeriye açılır.
   *
   * ┌─ SADECE VİDEOSU OLAN HABERDE VİDEO HİÇ OYNAMIYORDU ⚠️ ────┐
   * │ `rest` kapak olan medyayı dışarıda bırakıyor. Haberde     │
   * │ yalnızca video varsa o video KAPAK seçiliyor, dolayısıyla │
   * │ `rest`ten de eleniyor ve `videos` BOŞ kalıyordu.          │
   * │                                                              │
   * │ `ArticleMediaArea` otomatik oynatan bloğu `videos[0]`      │
   * │ üzerinden basıyor; dizi boş olunca yalnızca durağan poster│
   * │ görünüyordu. Fotoğraf da olan haberlerde kapak fotoğraf   │
   * │ oluyor, video `rest`te kalıyor ve sorun çıkmıyordu —      │
   * │ farkın sebebi buydu.                                        │
   * │                                                              │
   * │ Videolar artık kapaktan bağımsız toplanıyor; görseller    │
   * │ eskisi gibi kapağı hariç tutuyor (kapak zaten üstte).     │
   * └──────────────────────────────────────────────────────────────┘
   */
  /*
   * 43: yalnız OYNATILABİLİR videolar oynatıcıyla basılıyor; dönüştürülmemiş
   * (çok uzun) video afişiyle görsel gibi gösteriliyor — boş oynatıcı çıkmıyor.
   */
  const videos = article.media.filter((m) => videoOynatilabilir(m));
  const gallery = article.media.filter(
    (m) => (m.type === "image" || (m.type === "video" && !videoOynatilabilir(m))) && m.id !== article.cover?.id,
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.summary ?? undefined,
    datePublished: article.published_at,
    dateModified: article.edited_at ?? article.published_at,
    author: [{ "@type": "Organization", name: article.byline ?? article.source_name ?? settings.site_name }],
    publisher: { "@type": "Organization", name: settings.site_name },
    articleSection: article.category_name ?? undefined,
    inLanguage: article.shownLocale,
    /* 32 (M-02): görünür düzeltme arama motorlarına da bildirilir */
    ...(duzeltme ? { correction: { "@type": "CorrectionComment", text: duzeltme.not, datePublished: duzeltme.zaman ?? undefined } } : {}),
  };

  return (
    /* şeridin üstü haber kartıyla hizalı (iki 12 piksellik üst boşluk) */
    <ReklamRaylari ayar={settings} reklam={reklam} ust="24px">
      {/* Açık haberin kimliği — izleme bunu okuyor */}
      <HaberKimlik
        id={article.id}
        kategori={article.category_name ?? null}
        kategoriSlug={article.category_slug ?? null}
        baslik={article.title}
        sehir={article.city_name ?? null}
        sehirSlug={article.city_slug ?? null}
      />

      {/*
        ⚠ SAYFANIN EN ÜSTÜ.
        Kategori, başlık, imza — hepsinin üstünde. Dar ekranda
        dikey sütun olmadığı için kayan reklamlar burada yatay
        akıyor.
      */}
      <div
        style={{
          maxWidth: 1080, marginInline: "auto",
          padding: "12px var(--gut) 0",
        }}
      >
        <ReklamSeridi
          taraf="sol"
          yatay
          cdnBase={publicConfig().cdnBase}
          liste={reklam.serit}
          tohum={reklam.tohum}
          aktif={settings.ads_rail_enabled}
          hizSn={settings.ads_rail_speed_sec}
          siralama={settings.ads_rail_siralama}
        />
      </div>

    <div
      className="kb-haber-izgara"
      style={{
        maxWidth: 1180, marginInline: "auto",
        padding: "12px var(--gut) 0",
      }}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guvenliJsonLd(jsonLd) }} />

      {/* ================= Ana sütun ================= */}
      {/* 36: tasarım kimliği — haber gövdesi beyaz modülde */}
      <article className="kb-haber-govde" style={{ minWidth: 0 }}>
        <Link
          href={article.category_slug ? href(locale, "category", article.category_slug) : href(locale, "home")}
          style={{
            display: "inline-flex", alignItems: "center", gap: 4,
            fontSize: 13, fontWeight: 700, color: "var(--mu)", marginBottom: 16,
          }}
        >
          <Icon name="chevronLeft" size={15} />
          {article.category_name ?? dict.nav.home}
        </Link>

        {/*
          ⚠ SON DAKİKA ROZETİ KALDIRILDI.
          Kategori bağlantısının hemen altında duruyordu ve
          iki etiket üst üste binerek başlığı aşağı itiyordu.
          Etiket listelerde zaten görünüyor.
        */}

        {/* 44: çocuk modunda başlık da bulanık (uygun denen haber hariç) */}
        <CocukParca guvenli={article.cocuk_guvenli}>
          <h1
            style={{
              overflowWrap: "anywhere", fontSize: "var(--h1)", lineHeight: 1.08,
              fontWeight: 800, letterSpacing: "-.04em", textWrap: "balance",
            }}
          >
            {article.title}
          </h1>
        </CocukParca>


        {/*
          Çocuk uyarısı KÜNYE SATIRININ ALTINDA (ArticleHeader).
          Bir ara burada da vardı ve sayfada iki kez çıkıyordu.
        */}

        <ArticleHeader
          articleId={article.id}
          /*
            Künye tıklanabilir: yazar varsa yazar sayfasına,
            yoksa yayıncı sayfasına gidiyor. İkisi de yoksa
            düz metin kalıyor.
          */
          /*
           * ⚠ VARSAYILAN DİLDE ÖNEK YOK.
           * `/${locale}/yayinci/iha` yazıyordum; `tr` varsayılan
           * dil olduğu için adres `/tr/yayinci/iha` oluyordu ve
           * middleware onu tanımıyordu — 404.
           * `profilYolu` diğer bağlantılarla aynı kuralı
           * kullanıyor.
           */
          profilHref={
            article.author_username
              ? profilYolu(locale, "yazar", article.author_username)
              : article.source_slug
                ? profilYolu(locale, "yayinci", article.source_slug)
                : null
          }
          cocukGuvenli={article.cocuk_guvenli}
          /*
            ⚠ YAZAR VARSA ONUN KİMLİĞİ GÖSTERİLİYOR.

            Önce her koşulda kaynak logosu basılıyordu; haberi bir
            yazar yazmış olsa bile ajansın ya da sitenin logosu
            çıkıyor, avatarı hiç görünmüyordu.

            Sıra: yazar avatarı → kaynak logosu. Ad tarafında da
            aynı mantık: `byline` yazarın adını taşıyor, o yoksa
            kaynağın adı kullanılıyor.
          */
          sourceName={
            article.author_name
            ?? article.byline
            ?? article.source_name
            ?? settings.site_name
          }
          /* 43: künye görseli veri katmanında çözülüyor (yazar fotoğrafı, ajans ya da kurum logosu) */
          imza={article.imza ?? null}
          /*
            ⚠ TEK TARİH.
            İki ayrı tarih gösteriliyordu (biri gg.aa.yyyy,
            diğeri "2 Eyl 11:56") — aynı bilgi iki kez.
            Şimdi tam tarih, yanında göreli süre.
          */
          meta={article.published_at
            ? `${tamTarih(article.published_at, locale)} · ${relativeTime(article.published_at, locale)}`
            : ""}
          locale={locale}
          dict={dict}
          initialLikes={article.stats?.like_count ?? 0}
          likesEnabled={settings.likes_enabled}
          initialSaved={saved}
          initialLiked={liked}
          /* yama 312: panel › Ayarlar › Üyelik ve etkileşim (35: paylaşım hep açık, etkileşim üyeye) */
          kaydetAcik={settings.saves_enabled !== false}
          sikayetIzin={settings.sikayet_acik !== false}
        />

        {/*
          Üst reklam bandı — uygulama rozetlerinin ve okuma
          süresinin hemen altında.
        */}
        <ReklamBant yer="article_top" cdnBase={publicConfig().cdnBase}
          reklam={reklam.bant.article_top ?? null} aktif={settings.ads_banner_enabled} />

        {/*
          Çeviri yoksa okura söyle (özgün dilde okunuyor).

          ⚠ ÇEVİRİYİ KUZEYBATI AI ÜRETİYOR: önem eşiğini geçen
            haberde yayından sonra kendiliğinden geliyor; okur
            isteğiyle üretilmiyor. Sayfa önbellekten geldiyse ve
            çeviri o arada hazırlandıysa bileşen sayfayı tazeliyor.
        */}
        {locale !== TEMEL_DIL && !article.translated && (
          <CeviriIsteyici
            haberId={article.id}
            dil={locale}
            yazi={t(dict.article.translationMissing, { lang: dilAdi(locale) })}
          />
        )}

        {/*
          44: ÇOCUK MODU PARÇA PARÇA. Önce başlık dışındaki her şey (reklam,
          etiketler ve benzer haberler dahil) tek perdenin altındaydı. Artık
          yalnız içerik bulanık: başlık, kapak/medya, sesli anlatım, yapay
          zekâ özeti, metin ve gömüler; açıklama ve "çocuk modunu kapat" bir
          kez, burada. Yorumlar çocuk modunda her zaman bulanık.
        */}
        <CocukUyari guvenli={article.cocuk_guvenli} />

        <CocukParca guvenli={article.cocuk_guvenli} className="kb-cocuk-parca--medya">
          <ArticleMediaArea
            cover={article.cover}
            coverUrl={article.cover_url}
            gallery={gallery}
            videos={videos}
            dict={dict}
            part="cover"
          />
        </CocukParca>

          {/*
            ⚠ ÖNCE BAŞLIK VE ÖZET, SONRA GÖVDE.
            Okuma doğrudan gövdeden başlıyordu; dinleyen kişi
            hangi haberi dinlediğini bilmeden metnin ortasına
            düşüyordu. Başlık ve (varsa) özet gövdenin önüne
            ekleniyor.

            Başlığın sonuna nokta konuyor: noktasız bırakılınca
            ses motoru başlıkla ilk cümleyi tek cümle gibi
            okuyup araya duraklama koymuyor.
          */}
          <CocukParca guvenli={article.cocuk_guvenli}>
          <ListenBar
            text={bodyText}
            onsoz={[
              article.title.trim().replace(/[.!?]?$/, "."),
              article.summary?.trim()
                ? article.summary.trim().replace(/[.!?]?$/, ".")
                : "",
            ].filter(Boolean).join(" ")}
            dict={dict}
            enabled={settings.tts_enabled}
            jenerikVar={JENERIK_VAR}
          />
          </CocukParca>

          {/*
            Sesli anlatımın altındaki satır: solda okuma süresi
            ve yazı boyutu, sağda uygulama düğmeleri.
          */}
          <div
            style={{
              display: "flex", alignItems: "center", gap: 12,
              marginTop: 12, flexWrap: "wrap",
            }}
          >
            {/*
              Sıra: uygulama düğmeleri solda, okuma süresi ve
              yazı boyutu sağda. Yazı boyutu en sonda çünkü
              metnin hemen üstünde durması gerekiyor.
            */}
            <UygulamaButonlari
              appStore={settings.app_store_url ?? null}
              playStore={settings.play_store_url ?? null}
              appBadge={settings.app_store_badge_key ?? null}
              playBadge={settings.play_store_badge_key ?? null}
            />
            <span
              style={{
                marginInlineStart: "auto",
                display: "flex", alignItems: "center", gap: 12,
              }}
            >
              <span style={{ fontSize: 12.5, color: "var(--mu)", whiteSpace: "nowrap" }}>
                {t(dict.article.readingTime, { n: mins })}
              </span>
              <ReadingSize dict={dict} />
            </span>
          </div>

          {settings.ai_summary_enabled && (
            <CocukParca guvenli={article.cocuk_guvenli}>
              <AiSummary ai={article.ai} dict={dict} />
            </CocukParca>
          )}

          {/* ---- gövde ---- */}
          {/*
            ⚠ `data-makale-govde` SESLİ ANLATIM İÇİN.
            Okunan kelimeyi metinde vurgulayabilmek için sesli
            anlatım bileşeninin gövdeyi bulması gerekiyor. İşaret
            yalnızca bir kanca; görünümü etkilemiyor.
          */}
          <CocukParca guvenli={article.cocuk_guvenli}>
          <div
            data-makale-govde
            style={{
              fontSize: "calc(var(--lead) * var(--read-scale))",
              lineHeight: 1.72, marginTop: 26,
              display: "flex", flexDirection: "column", gap: 20,
            }}
          >
            {/*
              ⚠ ÖNERİ BLOĞU METNİN ORTASINA GİRİYOR.

              Uzun haberlerde okur sonuna kadar inmiyor ve
              sayfa altındaki ilgili haberleri hiç görmüyor.
              Blok, yeterince uzun metinlerde ortadaki paragraf
              sınırına yerleşiyor — cümle ortasında kesmiyor.
            */}
            {govdeBloklari(article.body).map((b, i) => {
              const bloklar = govdeBloklari(article.body);
              /* En az 6 paragraf varsa ortaya bir öneri koy */
              const oneriNoktasi = bloklar.length >= 6
                ? Math.floor(bloklar.length / 2)
                : -1;
              const oneriGoster = i === oneriNoktasi && related.length >= 2;

              if (b.type === "heading") {
                return (
                  <h3
                    key={i}
                    data-tts-blok
                    style={{
                      fontSize: "calc(20px * var(--read-scale))",
                      fontWeight: 800, letterSpacing: "-.02em",
                    }}
                  >
                    {b.text}
                  </h3>
                );
              }
              if (b.type === "media") return null;
              return (
                <div key={i}>
                  {/*
                    ⚠ `data-tts-blok` SIRA NUMARASI TAŞIYOR.
                    Sesli anlatım kelimeleri bu öğelerin İÇİNDE
                    sarmalıyor. Numara, metnin `plainText` ile
                    üretilen sırasıyla hizalamak için gerekiyor —
                    araya giren öneri bloğu gibi gövdeye ait
                    OLMAYAN yazılar hizayı kaydırmasın.
                  */}
                  <p data-tts-blok style={{ overflowWrap: "anywhere" }}>{b.text}</p>
                  {oneriGoster && (
                    <IcerikOneri
                      items={related.slice(0, 4)}
                      locale={locale}
                      dict={dict}
                      kategori={article.category_name ?? null}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/*
            ⚠ SOSYAL MEDYA (yama 276 · bölüm 38): metnin sonunda, galerinin
              üstünde. Gömüler dile bağlı değil (çeviride de aynı liste).
              Eski veritabanında alan yok → bileşen hiçbir şey çizmiyor.
            ⚠ SUNUCUDA SÜZÜLÜYOR: istemciye yalnız doğrulanmış öğeler gidiyor;
              ham değer sayfanın veri yüküne hiç girmiyor.
          */}
          {/* 32 (M-02): haber yayından sonra düzeltildiyse okur görür (kim/ne zaman paneldeki sürüm geçmişinde) */}
          {duzeltme && (
            <aside
              role="note"
              aria-label={dict.article.correction}
              style={{
                margin: "24px 0 0", padding: "14px 16px", borderRadius: "var(--radius)",
                border: "1px solid var(--bd-kart)", background: "var(--s1)",
                borderInlineStart: "4px solid var(--warn, #c98a00)",
              }}
            >
              <div className="eyebrow" style={{ marginBottom: 6, fontWeight: 700 }}>
                {dict.article.correction}
                {duzeltme.zaman && (
                  <time dateTime={duzeltme.zaman} className="muted" style={{ fontWeight: 500, marginInlineStart: 8 }}>
                    {tamTarih(duzeltme.zaman, locale)}
                  </time>
                )}
              </div>
              <p style={{ margin: 0, overflowWrap: "anywhere" }}>{duzeltme.not}</p>
            </aside>
          )}

          <SosyalGomuler gomuler={gomuleriOku(article.gomuler)} d={dict.gomu} dil={locale} />

          <ArticleMediaArea
            cover={article.cover}
            coverUrl={article.cover_url}
            gallery={gallery}
            videos={videos}
            dict={dict}
            part="rest"
          />
          </CocukParca>
        {/* ---- etiketler ---- */}
        {article.tags && article.tags.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 24 }}>
            {article.tags.map((tag) => (
              <Link
                key={tag}
                href={`${href(locale, "search")}?q=${encodeURIComponent(tag)}`}
                style={{
                  padding: "7px 14px", borderRadius: 999, background: "var(--s2)",
                  fontSize: 12.5, fontWeight: 600, color: "var(--mu)",
                }}
              >
                {tag}
              </Link>
            ))}
          </div>
        )}

        {/* ---- konu dosyaları ----
            ┌─ ETİKETİN ALTINDA, AMA AYRI BİR BLOK ⚠️ ──────────────┐
            │ Etiket bir aramaya gidiyor; konu bir DOSYAYA — kendi │
            │ sayfası, görsel arşivi ve haber listesi olan bir     │
            │ sayfaya. İkisi aynı çip şeridinde dururken okur      │
            │ hepsini arama bağlantısı sanıyordu.                   │
            │                                                        │
            │ ⚠ ÇİP DEĞİL CÜMLE: "Bu konuyla ilgili tüm yazıları  │
            │   görüntüle". Haberi okuyup bitiren okurun bir       │
            │   sonraki adımı bu; tek kelimelik bir çip o daveti  │
            │   taşımıyordu.                                         │
            │                                                        │
            │ Yalnızca YAYINDAKİ konular geliyor (bkz. kurulum.sql │
            │ → `haber_konulari`): taslak dosyanın adı burada      │
            │ belirse okur boş sayfayla karşılaşırdı.               │
            └────────────────────────────────────────────────────────┘ */}
        {konumlar.length > 0 && (
          <nav aria-label={dict.konum.baslik} style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 20 }}>
            {konumlar.map((km) => {
              const ust = km.atalar.filter((a) => a.tur !== "ulke" || km.ulke !== "TR").map((a) => a.ad).reverse()[0];
              const ad = km.tur === "ulke" && locale !== "tr"
                ? (() => { try { return new Intl.DisplayNames([locale], { type: "region" }).of(km.ulke) ?? km.ad; } catch { return km.ad; } })()
                : km.ad;
              return (
                <Link key={km.id} href={href(locale, "konum", km.yol)} className="btn"
                  style={{ padding: "7px 13px", fontSize: 13.5, fontWeight: km.birincil ? 800 : 600 }}>
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
                  </svg>
                  <bdi>{ad}{ust && km.tur !== "il" ? `, ${ust}` : ""}</bdi>
                </Link>
              );
            })}
          </nav>
        )}

        {konular.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20 }}>
            {konular.map((kn) => (
              <Link
                key={kn.slug}
                href={href(locale, "konu", kn.slug)}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "13px 16px", borderRadius: 20,
                  background: "var(--s2)", border: "1px solid var(--bd-kart)",
                }}
              >
                <span style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: "block", fontSize: 14.5, fontWeight: 800 }}>
                    {/* Latin konu adı, Arapça sayfada ters dönmesin */}
                    <bdi>{kn.ad}</bdi>
                  </strong>
                  <span style={{ display: "block", fontSize: 12.5, color: "var(--mu)", marginTop: 2 }}>
                    {dict.konu.allArticles}
                    {" · "}
                    {dict.konu.inTopic.replace("{n}", String(kn.haber_adet))}
                  </span>
                </span>
                <span aria-hidden style={{ fontSize: 18, color: "var(--mu)" }}>›</span>
              </Link>
            ))}
          </div>
        )}

        {/*
          Alt medya alanı yukarıda, metinle aynı çocuk modu parçasında çiziliyor.
          Burada ikinci kez çağrılınca aynı görseller iki kez
          çıkıyordu.
        */}

        <AdSlot placement="article-mid" locale={locale} enabled={settings.ads_enabled} ilk={reklam.yuva["article-mid"] ?? null} />

        {/* Uygulama tanıtımı — yorumların hemen üstünde */}
        <UygulamaTanitim settings={settings} locale={locale} />

        {/*
          ⚠ YORUMLAR ÇOCUK MODUNDA HER ZAMAN BULANIK (44).
          Yorumlar haberin en denetimsiz bölümü — okurlar yazıyor.
          Haber çocuklar için uygun olsa bile yorumlar açık kalmıyor.
        */}
        <CocukParca her not={dict.article.kidCommentsHidden} className="kb-cocuk-parca--yorum">
        <Comments
          articleId={article.id}
          initial={comments as Comment[]}
          locale={locale}
          dict={dict}
          enabled={settings.comments_enabled}
          requireApproval={settings.comments_require_approval}
          maxLen={settings.comments_max_len}
          /* Haberin yazarı kendi haberinin yorumlarını silebilsin */
          articleAuthorId={article.author_id ?? null}
          /* Haber yoruma kapalıysa kutu yok, yorumlar okunur (yama 276) */
          yorumAcik={article.yorum_acik !== false}
          /* yama 312: panel › Ayarlar › Üyelik ve etkileşim */
          ayar={{
            yanit: settings.yorum_yanit !== false,
            begeni: settings.yorum_begeni !== false,
            sikayet: settings.sikayet_acik !== false,
            paylas: true,
          }}
        />
        </CocukParca>
        {/*
          Benzer haberler — yorumların altında.
          `Suspense`: sorgu sayfanın açılmasını geciktirmesin;
          iskelet gerçek kartla aynı ölçüde olduğu için veri
          gelince yerleşim zıplamıyor.
        */}
        {/* Metin bittikten sonraki reklam bandı */}
        <ReklamBant yer="article_bottom" cdnBase={publicConfig().cdnBase}
          reklam={reklam.bant.article_bottom ?? null} aktif={settings.ads_banner_enabled} />

        <Suspense fallback={<BenzerHaberlerIskelet />}>
          <BenzerHaberler article={article} locale={locale} />
        </Suspense>
      </article>

      {/* ================= Yan sütun ================= */}
      {/*
        51 · YAN SÜTUN — masaüstünde 340 px (haber sütunu genişledi), sıra eskisi gibi (`order`).
        1024 px'in altında haberin ALTINDA: kısa kartlar (hava, namaz, piyasalar, bülten) İKİŞERLİ,
        listeler (ilgili haberler, puan durumu, en çok okunanlar, tarihte bugün) ve reklam tam genişlikte.
        Kapalı ya da boş dönen kartın eşi tek kalırsa satırı doldurur (globals.css).
      */}
      <aside className="kb-haber-yan">
        <div className="kb-yan-ikili">
          <div className="kb-yan-oge" data-yan="hava">
            {settings.weather_enabled && hizmetGorunur(settings.hizmet_gorunum, "weather", "haber") && article.city_name && (
              <WeatherCard
                city={article.city_name}
                lat={city?.latitude}
                lon={city?.longitude}
                dict={dict}
              />
            )}
          </div>
          {/* Hava durumunun hemen yanında — aynı görsel dil */}
          <div className="kb-yan-oge" data-yan="namaz">
            {settings.prayer_enabled && hizmetGorunur(settings.hizmet_gorunum, "prayer", "haber") && article.city_name && (
              <PrayerCard city={article.city_name} dict={dict} />
            )}
          </div>
          <div className="kb-yan-oge" data-yan="piyasa">
            <MarketsWidget settings={settings} dict={dict} locale={locale} />
          </div>
          <div className="kb-yan-oge" data-yan="bulten">
            <Newsletter locale={locale} dict={dict} source="article" />
          </div>
        </div>
        <div className="kb-yan-liste">
          <div className="kb-yan-oge" data-yan="ilgili">
          {related.length > 4 && (
            <div
              style={{
                background: "var(--s1)", border: "1px solid var(--bd-kart)",
                borderRadius: "var(--kutu-r)", padding: "var(--kutu-ic)",
              }}
            >
              <h3 style={{ fontSize: 15, fontWeight: 800, marginBottom: 12 }}>
                {dict.article.related}
              </h3>
              <div style={{ display: "flex", flexDirection: "column" }}>
                {related.slice(4).map((r, i) => {
                  const img = pickImage(r.cover, "thumb");
                  return (
                    <Link
                      key={r.id}
                      href={haberYolu(locale, r.slug, r.category_slug)}
                      style={{
                        display: "flex", gap: 10, alignItems: "center", width: "100%",
                        padding: i === 0 ? "0 0 11px" : "11px 0",
                        borderBottom: i === related.slice(4).length - 1 ? undefined : "1px solid var(--bd)",
                        color: "var(--tx)",
                      }}
                    >
                      <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, lineHeight: 1.35 }}>
                        {r.title}
                      </span>
                      {img && (
                        <span style={{ position: "relative", width: 44, height: 44, borderRadius: 12, overflow: "hidden", flexShrink: 0 }}>
                          <img src={img} alt="" loading="lazy" />
                          {/* 44: çocuk modunda küçük kapakta yalnız simge */}
                          <CocukKapak guvenli={r.cocuk_guvenli} kucuk />
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
          </div>
          {/* Puan durumu: skor verisi dış servisten; yavaşsa sayfanın kalanı beklemiyor */}
          <div className="kb-yan-oge" data-yan="lig">
            <Suspense fallback={null}>
              <LeagueTableAsync dict={dict} locale={locale} />
            </Suspense>
          </div>
          <div className="kb-yan-oge" data-yan="encok">
            <MostReadRail articles={mostRead} locale={locale} dict={dict} hideOnMobile={false} />
          </div>
          {/* Bültenin altında (masaüstü) — okuma sonrası ilgi çekici içerik */}
          <div className="kb-yan-oge" data-yan="tarihte">
            {settings.onthisday_enabled && hizmetGorunur(settings.hizmet_gorunum, "onthisday", "haber") && (
              <Suspense fallback={null}>
                <TarihteBugunWidget locale={locale} dict={dict} />
              </Suspense>
            )}
          </div>
          <div className="kb-yan-oge" data-yan="reklam">
            <AdSlot placement="sidebar" locale={locale} enabled={settings.ads_enabled} ilk={reklam.yuva.sidebar ?? null} />
          </div>
        </div>
      </aside>
    </div>
    </ReklamRaylari>
  );
}
