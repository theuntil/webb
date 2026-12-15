import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { dilVar, isRtl, ogDili, assertLocale, href } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";
import { getDictionary } from "@/i18n/get-dictionary";
import { SozlukSaglayici } from "@/i18n/SozlukBaglami";
import { getSiteSettings, getNav, getSozlesmeler, getVapidAcikAnahtar, getPolitikaAltbilgi } from "@/lib/settings";
import PolitikaDuyurusu from "@/components/site/PolitikaDuyurusu";
import PlatformScript from "@/components/site/PlatformScript";
import { SozlesmeSaglayici } from "@/components/site/SozlesmeSaglayici";
import { createAuthedClient } from "@/lib/supabase/server";
import { getTopCities, getCityOptions } from "@/lib/queries";
import { headers } from "next/headers";
import { getSelectedCitySlug, DEFAULT_CITY } from "@/lib/city";
import ToastProvider from "@/components/ui/Toast";
import CityProvider from "@/components/site/CityProvider";
import { assetUrl } from "@/lib/media";
import { publicConfig, configScript, istemciYapilandirmasi } from "@/lib/config";
import YapilandirmaYukle from "@/components/site/YapilandirmaYukle";
import { appStoreKimligi } from "@/lib/yapilandirma/ayar";
import Header from "@/components/site/Header";
import IcerikAlani from "@/components/site/IcerikAlani";
import CiplakDegilse from "@/components/site/CiplakDegilse";
import { Suspense } from "react";
import SayfaTakip from "@/components/SayfaTakip";
import { CocukModuSaglayici } from "@/components/site/CocukModu";
import { GirisSaglayici } from "@/components/auth/GirisPenceresi";
import Footer from "@/components/site/Footer";
import MobileTabBar from "@/components/site/MobileTabBar";
import ThemeScript from "@/components/site/ThemeScript";
import FontFaces from "@/components/site/FontFaces";
import Maintenance from "@/components/site/Maintenance";
import MarkaStili from "@/components/site/MarkaStili";
import TarihAyari from "@/components/site/TarihAyari";
import CerezBandi from "@/components/site/CerezBandi";
import { tarihTercihi } from "@/lib/format";
import "../globals.css";
import "../kimlik.css";
import SehirSenkron from "@/components/site/SehirSenkron";
import KaydirmaSifirla from "@/components/site/KaydirmaSifirla";
import ReklamSeridi from "@/components/reklam/ReklamSeridi";
import BildirimDavet from "@/components/site/BildirimDavet";
import BildirimEsitleyici from "@/components/site/BildirimEsitleyici";
import { rssBaglantisi } from "@/lib/dil-esleri";

/*
 * ┌─ yama 314: DİL SEGMENTİ HER İSTEKTE ÇİZİLİR ⚠️ ─────────────────────────┐
 * │ Diller panelden: derlemede hangi dillerin olacağı bilinmiyor. Eskiden  │
 * │ `generateStaticParams` derlemedeki dört dili veriyordu; listede         │
 * │ olmayan dil (panelden eklenen fr, fa…) istekte "statik" çizilmeye       │
 * │ çalışılıyor, yerleşim çerez/başlık okuduğu için Next 500 veriyordu       │
 * │ (DYNAMIC_SERVER_USAGE — uçtan uca sınavda ölçüldü). Sayfalar zaten       │
 * │ çerez (tema, şehir, oturum) okuduğu için her istekte çiziliyordu;        │
 * │ veritabanı yükünü veri önbelleği taşıyor (lib/supabase/server.ts       │
 * │ OKUMA_RPC, sayfaların `revalidate` değerleri fetch önbelleği için).     │
 * └──────────────────────────────────────────────────────────────────────────┘
 */
export const dynamic = "force-dynamic";

/*
 * ┌─ TARAYICI ÇUBUĞU DA YANLIŞ RENKTEYDİ ⚠️ ───────────────────┐
 * │ `themeColor` sabit bir liste olduğu için yalnızca İŞLETİM │
 * │ SİSTEMİ tercihine bakıyordu. Sistemi koyu olup siteyi      │
 * │ açık kullanan okurda mobil adres çubuğu koyu kalıyor,     │
 * │ sayfa açıkken üstte koyu bir şerit duruyordu.              │
 * │                                                              │
 * │ Artık çerezdeki tema okunuyor; çerez yoksa eski davranışa │
 * │ dönülüyor (sistem tercihi) — o da doğru varsayım.         │
 * └──────────────────────────────────────────────────────────────┘
 */
export async function generateViewport(): Promise<Viewport> {
  const kutu = await cookies();
  const c = kutu.get("kb-theme")?.value;

  const themeColor =
    c === "light" ? "#FFFFFF"
    : c === "dark" ? "#0F0F0F"
    : [
        { media: "(prefers-color-scheme: dark)", color: "#0F0F0F" },
        { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
      ];

  return { themeColor, width: "device-width", initialScale: 1 };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  await dilKaydi();
  const locale = assertLocale(rawLocale);
  const s = await getSiteSettings();
  const base = publicConfig().siteUrl;

  return {
    /* yama 313: alan adı henüz girilmediyse (yeni kurulum) kök yok — göreli adresler */
    metadataBase: /^https?:\/\//.test(base) ? new URL(base) : undefined,
    /*
     * ┌─ AKILLI UYGULAMA AFİŞİ ⚠️ ─────────────────────────────────┐
     * │ Safari bu etiketi görünce sayfanın üstünde "Uygulamada   │
     * │ Aç" şeridini gösteriyor. Uygulama yüklüyse "Aç", değilse │
     * │ App Store'a götürüyor.                                      │
     * │                                                              │
     * │ ⚠ YALNIZCA iOS SAFARI.                                      │
     * │ Chrome ve Android yok sayıyor; zararı yok.                 │
     * │                                                              │
     * │ ⚠ UYGULAMA YAYINLANMADAN GÖRÜNMEZ.                          │
     * │ App Store kimliği geçersizse Safari şeridi hiç basmıyor.  │
     * └──────────────────────────────────────────────────────────────┘
     */
    appleWebApp: { capable: true, title: s.site_name },

    /*
     * ⚠ `app/manifest.ts` TEK BAŞINA YETMİYOR.
     *   Next.js dosyayı `/manifest.webmanifest` adresinden
     *   sunuyor ama `<link rel="manifest">` etiketini
     *   KENDİLİĞİNDEN basmıyor. Etiket olmadan tarayıcı
     *   manifest'i hiç okumuyor: "Ana Ekrana Ekle" çıkmıyor
     *   ve iOS'ta web push hiç mümkün olmuyor.
     */
    manifest: "/manifest.webmanifest",

    /*
     * ⚠ KİMLİK PANELDEN (30m): Mobil uygulama › App Store bağlantısındaki
     * `/id123…` (ayar paketi); eski APP_STORE_ID yalnız geçiş. Kimlik
     * yoksa etiket hiç basılmıyor — geçersiz kimlikle şerit bozuk
     * görünüyordu.
     */
    ...(appStoreKimligi()
      ? {
        other: {
          "apple-itunes-app": `app-id=${appStoreKimligi()}`,
        },
      }
      : {}),

    title: { default: s.site_name, template: `%s${s.seo_title_suffix}` },
    description: s.seo_description ?? s.site_tagline ?? undefined,
    /*
     * Favicon — koyu tema için ayrı dosya verilebiliyor.
     * `media` sorgusu tarayıcıya hangisini kullanacağını
     * söylüyor; koyu sürüm yoksa tek dosya her ikisinde kalıyor.
     */
    icons: s.favicon_key
      ? {
          icon: [
            { url: assetUrl(s.favicon_key)!, media: "(prefers-color-scheme: light)" },
            {
              url: assetUrl(s.favicon_dark_key ?? s.favicon_key)!,
              media: "(prefers-color-scheme: dark)",
            },
          ],
        }
      : undefined,
    openGraph: {
      siteName: s.site_name,
      locale: ogDili(locale),
      type: "website",
      images: s.og_image_key ? [assetUrl(s.og_image_key)!] : undefined,
    },
    /* yama 312: panel › SEO › "Arama motorları indekslesin" kapalıysa noindex */
    robots: s.maintenance_mode || s.arama_indeksleme === false ? { index: false, follow: false } : undefined,
    /* yama 312: Search Console doğrulama kodu (yalnız değer; önek kayıtta atılır) */
    verification: s.gsc_dogrulama ? { google: s.gsc_dogrulama } : undefined,
    /*
     * yama 312: RSS akışı (okuyucular siteyi verince akışı bulsun).
     * yama 314: dil eşleri (hreflang) burada DEĞİL — her sayfa kendi eşlerini
     * `dilEsleri` ile veriyor (Next sayfanın `alternates`'i ile bunu değiştiriyor;
     * buradaki eşler her sayfaya ana sayfayı gösteriyordu). Bkz. lib/dil-esleri.ts
     */
    alternates: { types: rssBaglantisi(s.site_name) },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  /* yama 314: sitenin dilleri veritabanında (yayındaki diller); bilinmeyen dil 404 */
  const diller = await dilKaydi();
  if (!dilVar(rawLocale)) notFound();
  const locale = assertLocale(rawLocale);

  /**
   * Giriş/kayıt/hesap ekranlarında header ve footer gizlenir.
   * İşareti middleware koyuyor; burada yalnızca okunuyor.
   */
  const h = await headers();
  /* 32 (G-01): middleware'in bu istek için ürettiği nonce (satır içi betikler taşır) */
  const nonce = h.get("x-nonce") ?? undefined;
  const bare = h.get("x-kb-bare") === "1";
  /** Panelde header var, footer yok */
  const panel = h.get("x-kb-panel") === "1";

  const [settings, dict, navRows, cityRows, cityOptions, citySlug, sozlesmeler, vapidAcik, politikalar] =
    await Promise.all([
      getSiteSettings(),
      getDictionary(locale),
      getNav(),
      getTopCities(14),
      getCityOptions(),
      getSelectedCitySlug(),
      /*
       * İki sözleşme birden: web ve webin mobil hâli. Hangisinin
       * geçerli olduğuna tarayıcı karar veriyor (`data-platform`),
       * çünkü sayfa önbelleğe giriyor ve aynı HTML iki cihaza da
       * gidebiliyor.
       */
      getSozlesmeler(),
      /* yama 287: Web Push açık anahtarı panelden (yoksa ortam) */
      getVapidAcikAnahtar(),
      /* yama 312: altbilgi politikaları ve yeni sürüm duyuruları */
      getPolitikaAltbilgi(),
    ]);

  /**
   * Menü ve şehir şeridi — yalnız veritabanından (yama 313).
   *
   * Eskiden `nav_items` ya da `cities` boşsa koddaki örnek menü ve
   * şehirler gösteriliyordu: yeni kurulumda sitede panelde olmayan,
   * tıklanınca boş açılan kategoriler ve şehirler çıkıyordu. Artık boş
   * kalır; yönetici menüyü ve illeri panelden kurar ya da Ayarlar ›
   * Genel › Başlangıç paketlerinden yükler.
   */
  const nav = navRows;
  const cities = cityRows;
  /* Seçili şehir: çerezdeki (yoksa öntanımlı) şehir sitede yoksa ilk açık şehir; hiç yoksa boş */
  const varsayilanSehir = cityOptions.some((c) => c.slug === DEFAULT_CITY) ? DEFAULT_CITY : (cityOptions[0]?.slug ?? "");
  const baslangicSehri = citySlug && cityOptions.some((c) => c.slug === citySlug) ? citySlug : varsayilanSehir;

  const dir = isRtl(locale) ? "rtl" : "ltr";

  /*
   * ┌─ BAKIM MODU KİLİTLEMESİN ⚠️ ────────────────────────────┐
   * │ Eskiden bakım açılınca `<body>` tamamen bakım ekranıyla   │
   * │ değişiyordu — GİRİŞ SAYFASI DAHİL. Yönetici siteye giriş │
   * │ yapamıyor, dolayısıyla bakım modunu kapatamıyordu.       │
   * │ Tek çıkış SQL yazmaktı.                                    │
   * │                                                             │
   * │ İki kapı açık bırakıldı:                                   │
   * │   1. Kimlik sayfaları (giriş, kayıt, şifre) HER ZAMAN      │
   * │      çalışır — kilitli kalmanın önüne geçer.               │
   * │   2. Personel (editör/yönetici) gerçek siteyi görür;       │
   * │      üstte bir uyarı şeridi çıkar. Böylece düzeltmeyi      │
   * │      yayına almadan önce doğrulayabilir.                    │
   * └─────────────────────────────────────────────────────────────┘
   */
  /*
   * Kimlik sayfalarını middleware zaten işaretliyor (`x-kb-bare`):
   * login, signup, reset-password, complete-profile, verify-email.
   * Aynı listeyi burada tekrar yazmak, biri değişince diğerinin
   * unutulması demekti.
   */
  let personel = false;
  if (settings.maintenance_mode && settings.maintenance_bypass_staff) {
    try {
      const authed = await createAuthedClient();
      const { data } = await authed.from("my_profile").select("role").maybeSingle();
      const rol = (data?.role as string | undefined) ?? "";
      personel = rol === "admin" || rol === "editor" || rol === "author";
    } catch {
      // Oturum okunamadıysa ziyaretçi say — bakım ekranı gösterilir
      personel = false;
    }
  }

  const bakim = settings.maintenance_mode && !personel && !bare;

  /*
   * TEMA — SUNUCUDA BELİRLENİYOR
   *
   * ┌─ HER SAYFA GEÇİŞİNDE KOYU YANIP SÖNÜYORDU ⚠️ ─────────────┐
   * │ CSS varsayılanı koyu tema (`:root`), açık tema yalnızca    │
   * │ `[data-theme="light"]` ile geliyor. Bu attribute'ü de      │
   * │ `ThemeScript` tarayıcıda, localStorage okuyarak koyuyordu. │
   * │                                                              │
   * │ Yani sunucudan gelen HTML'de attribute HİÇ YOKTU: tarayıcı │
   * │ ilk baytları ayrıştırırken koyu temayı çiziyor, birkaç ms  │
   * │ sonra script çalışıp açığa çeviriyordu. Açık temadaki      │
   * │ kullanıcı her tam sayfa yüklemesinde siyah bir çakma       │
   * │ görüyordu.                                                   │
   * │                                                              │
   * │ Çözüm: tema çereze de yazılıyor ve sunucu onu okuyup       │
   * │ `<html data-theme>` olarak İLK BAYTA gömüyor. Script yine  │
   * │ duruyor — çerezi olmayan ilk ziyaretçi için.                │
   * └──────────────────────────────────────────────────────────────┘
   */
  const kutu = await cookies();
  const cerezTema = kutu.get("kb-theme")?.value;

  /*
   * ┌─ ÇEREZ YOKSA TARAYICI İPUCU ⚠️ ───────────────────────────┐
   * │ İlk ziyarette çerez yok; sunucu tema bilmiyor ve HTML    │
   * │ özniteliksiz gidiyor. O anda paletin varsayılanı devreye │
   * │ giriyor.                                                    │
   * │                                                              │
   * │ Chrome ve Edge `Sec-CH-Prefers-Color-Scheme` başlığını    │
   * │ gönderiyor (aşağıdaki `Accept-CH` ile istendiğinde).      │
   * │ Varsa ilk ziyaret bile doğru temayla açılıyor.            │
   * │                                                              │
   * │ Yoksa sorun değil: palet artık `:root`ta AÇIK, sistem     │
   * │ koyuysa `@media` devreye giriyor. İki durumda da doğru.   │
   * └──────────────────────────────────────────────────────────────┘
   */
  const ipucu = (await headers()).get("sec-ch-prefers-color-scheme");

  const tema =
    cerezTema === "light" || cerezTema === "dark" ? cerezTema
    : ipucu === "light" || ipucu === "dark" ? ipucu
    : null;

  return (
    <html
      lang={locale}
      dir={dir}
      data-theme={tema ?? undefined}
      suppressHydrationWarning
    >
      <head>
        {/*
          ┌─ ASIL KOYU ÇAKMA BURADAN GELİYOR ⚠️ ──────────────────┐
          │ Stil dosyası inip uygulanana kadar tarayıcı sayfa    │
          │ tuvalini `color-scheme` değerine göre boyuyor.        │
          │                                                        │
          │ Geçen turda `content="light dark"` yazmıştım — yani  │
          │ "iki temayı da destekliyorum". Tarayıcı bu durumda   │
          │ İŞLETİM SİSTEMİ tercihine uyuyor. Sistemi KOYU olan  │
          │ ama siteyi AÇIK kullanan okur, CSS yüklenene kadar   │
          │ koyu bir tuval görüyordu. Sorunu çözmek yerine       │
          │ görünür hâle getirmişim.                              │
          │                                                        │
          │ Artık çerezden gelen tema doğrudan bildiriliyor:     │
          │ tarayıcı ilk milisaniyeden itibaren doğru rengi      │
          │ kullanıyor. Çerez yoksa sistem tercihi mantıklı      │
          │ varsayılan — CSS de aynı şeyi yapıyor, tutarlı.      │
          └────────────────────────────────────────────────────────┘
        */}
        <meta name="color-scheme" content={tema ?? "light dark"} />
        {/*
          ÇALIŞMA ANI YAPILANDIRMASI — en başta, her şeyden önce.

          Supabase adresi ve anon anahtarı sunucudan buraya gömülür;
          tarayıcı istemcisi `window.__KB_CONFIG` üzerinden okur.
          Böylece `NEXT_PUBLIC_*` derleme anında gömülmek zorunda
          kalmaz ve aynı Docker imajı her ortamda çalışır.

          Yalnızca ANON anahtar var — zaten herkese açık bir değer,
          RLS koruması ona göre kurulu. `service_role` bu pakette
          hiç bulunmaz.
        */}
        {/*
          ⚠ TEMA BETİĞİ HER ŞEYDEN ÖNCE.

          Önce yapılandırma betiği öndeydi. İkisi de senkron ama
          tarayıcı head'i sırayla işliyor: yapılandırma ne kadar
          büyükse tema o kadar geç uygulanıyor. Açık tema kullanan
          okur o aralıkta koyu bir çakma görüyordu.

          Tema ilk boyamayı doğrudan etkileyen tek şey, bu yüzden
          en başta duruyor.
        */}
        {/*
          ┌─ STİL DOSYASI İNENE KADARKİ BOŞLUK ⚠️ ────────────────┐
          │ Ana CSS ayrı bir dosya olarak iniyor. O gelene kadar │
          │ tarayıcının elinde renk yok; sayfanın zemini         │
          │ `color-scheme`e göre boyanıyor ve açık tema kullanan │
          │ okur koyu bir kare görebiliyordu.                     │
          │                                                        │
          │ Bu satır içi stil ilk baytta geliyor — indirme       │
          │ beklemiyor. Yalnızca ZEMİN ve YAZI rengini kuruyor;  │
          │ gerisini asıl dosya devralıyor.                       │
          │                                                        │
          │ ⚠ Yalnızca çerez varken basılıyor. Çerez yoksa       │
          │ tahmin yürütmek ters titremeye yol açardı; o durumu  │
          │ CSS'teki sistem tercihi kuralı zaten karşılıyor.     │
          └────────────────────────────────────────────────────────┘
        */}
        {tema && (
          <style
            dangerouslySetInnerHTML={{
              /*
               * ⚠ YALNIZCA TUVAL RENGİ.
               * Paletin tamamı asıl stil dosyasında; burada
               * sadece stil dosyası inene kadarki boşluk
               * kapatılıyor.
               */
              __html: tema === "light"
                ? ":root{color-scheme:light;background:#FFFFFF;color:#111619}"
                : ":root{color-scheme:dark;background:#0F0F0F;color:#EFF3F4}",
            }}
          />
        )}
        <ThemeScript nonce={nonce} />
        <PlatformScript nonce={nonce} />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: configScript({ vapidPublicKey: vapidAcik }) }} />
        {/* Yahoo Sans: public/fonts taranıp @font-face üretilir */}
        <FontFaces />
        <MarkaStili settings={settings} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Yalnızca yedek Inter. Newsreader kaldırıldı: haber
            gövdesi de Yahoo Sans kullanıyor. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- App Router kök düzeni: bağlantı bütün sayfalarda yükleniyor (kural pages/ için) */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap"
        />
      </head>
      <body
        /*
          Varsayılan görsel adresleri: görseli olmayan kartlar
          bunu okuyor. Prop olarak taşımak onlarca bileşenin
          imzasını değiştirmek olurdu.
        */
        data-ph={assetUrl(settings.placeholder_key) ?? undefined}
        data-ph-dark={assetUrl(settings.placeholder_dark_key) ?? undefined}
      >
        {/* 36: yapılandırma alt bileşenlerden önce (404'te satır içi betik çalışmıyor) */}
        <YapilandirmaYukle deger={istemciYapilandirmasi({ vapidPublicKey: vapidAcik })} />
        {/*
          ⚠ SÖZLEŞME EN DIŞTA.
          Altındaki her şey — yorum bölümü, beğeni düğmesi,
          reklam şeridi — hangi platformda olduğunu buradan
          okuyor. İçeride bir yere konulsaydı, dışarıda kalan
          bileşenler eski yoldan (ham ayar sütunlarından) okumaya
          devam eder ve aynı ayarın iki yorumu geri gelirdi.
        */}
        {/*
          ┌─ SÖZLÜK BAĞLAMI EN DIŞTA OLMAK ZORUNDA ⚠️ ─────────────┐
          │ İlk hâlinde `CityProvider`ın yanına, yani            │
          │ `bakim ? … : …` üçlüsünün ELSE DALININ İÇİNE         │
          │ konmuştu. İki yerde kırılıyordu ve ölçüldü — ana     │
          │ sayfa HTTP 500 veriyordu:                             │
          │                                                        │
          │ • `GirisSaglayici` (giriş penceresi) bu sarmalayıcının│
          │   ÜSTÜNDE duruyor ve `useSozluk()` çağırıyor         │
          │ • bakım modunda sarmalayıcı hiç çizilmiyor           │
          │                                                        │
          │ `useSozluk` eksik sağlayıcıda sessizce Türkçeye      │
          │ düşmüyor, hata fırlatıyor; o yüzden sorun ilk        │
          │ çizimde görüldü. Sessiz düşseydi ziyaretçi giriş     │
          │ penceresini Türkçe görecek ve kimse fark             │
          │ etmeyecekti.                                           │
          └────────────────────────────────────────────────────────┘
        */}
        <SozlukSaglayici dict={dict} diller={diller}>
        <TarihAyari tercih={tarihTercihi()} />
        <SozlesmeSaglayici sozlesmeler={sozlesmeler}>
        {/* Çocuk modu tercihi tüm sayfalarda paylaşılıyor */}
        <GirisSaglayici>
        <CocukModuSaglayici>
        {/*
          PERSONEL UYARI ŞERİDİ.

          Bakım açıkken personel gerçek siteyi görüyor — ama bunu
          BİLMELİ. Yoksa "site açık sanıp" bakımı kapatmayı
          unutuyor ve ziyaretçiler kapalı ekranla kalıyor.
        */}
        {settings.maintenance_mode && personel && (
          <div
            role="status"
            style={{
              background: "var(--orange-soft, #fdf3e3)",
              color: "var(--orange-ink, #8a4d02)",
              padding: "10px 16px", textAlign: "center",
              fontSize: 13.5, fontWeight: 600,
            }}
          >
            {dict.admin.maintenanceNotice}
          </div>
        )}

        {bakim ? (
          <Maintenance settings={settings} />
        ) : (
          /**
           * Prototip bir MAKET: tüm sayfa tek bir 1320px kutunun
           * içinde ve geniş ekranda iki yanı boş kalıyor —
           * "sağdan soldan kesilmiş" görüntüsü buradan geliyordu.
           *
           * Gerçek sitede yapı şu: header ve footer'ın ZEMİNİ ekranı
           * baştan başa kaplar, İÇERİKLERİ 1320px'de ortalanır.
           * 1320px'de görüntü prototiple birebir aynı; daha geniş
           * ekranda sayfa kesik durmaz.
           */
          <CityProvider
            cities={cityOptions}
            initial={baslangicSehri}
            dict={dict}
          >
            <ToastProvider>
              {/* Giriş/kayıt/hesap ekranlarında header ve footer yok:
                  bunlar uygulama ekranı, site sayfası değil. */}
              {/*
                ⚠ HESAP EKRANINDA HEADER DA YOK.
                Önce yalnızca `bare` ekranlarda gizleniyordu ve
                /hesabim'da site başlığı duruyordu. Hesap paneli
                kendi gezinmesini taşıyan bir UYGULAMA EKRANI;
                üstünde site başlığı olunca iki ayrı gezinme
                üst üste biniyor ve hangisinin geçerli olduğu
                belirsizleşiyor. `panelDeDahil` ile hesap da
                kapsama alındı.
              */}
              <CiplakDegilse sunucuCiplak={bare || panel} panelDeDahil>
                <Header
                  locale={locale}
                  dict={dict}
                  settings={settings}
                  nav={nav}
                  cities={cities}
                />
              </CiplakDegilse>

              {/*
                ⚠ GENİŞLİK İSTEMCİDE HESAPLANIYOR.
                Burada `bare || panel` kullanılıyordu; bu düzen sunucu
                bileşeni ve istemci gezinmesinde yeniden çalışmadığı
                için ilk sayfanın değeri takılı kalıyordu.
              */}
              <IcerikAlani sunucuTamGenislik={bare || panel}>
                {children}
              </IcerikAlani>

              {/*
                Sayfa görüntüleme takibi.

                ⚠ `Suspense` ZORUNLU: bileşen `useSearchParams`
                kullanıyor ve o kanca sarmalanmadan sayfayı
                tamamen istemci tarafına düşürüyor — statik
                üretim bozuluyor.

                Bakım ekranında sayılmıyor: o sayfa gerçek bir
                ziyaret değil.
              */}
              {/*
                ⚠ SAYFA TAKİBİ İLE REKLAM AYRILDI.
                İkisi aynı sarmalayıcıdaydı. Hesap ekranında
                reklamı kaldırmak için sarmalayıcıyı panele de
                kapatmak gerekiyordu — ama o zaman OKUMA
                İSTATİSTİĞİ de kaydedilmez olurdu. Takip hesap
                ekranında da çalışmalı: orası da bir ziyaret.
              */}
              <CiplakDegilse sunucuCiplak={bare}>
                <Suspense fallback={null}>
                  <SayfaTakip locale={locale} />
                </Suspense>
              </CiplakDegilse>

              {/*
                ⚠ HESAP EKRANINDA REKLAM YOK — YATAY DA DİKEY DE.
                Kendi hesabını yöneten birine reklam göstermek,
                ekranı kalabalıklaştırmaktan başka bir şey
                yapmıyor; üstelik yan şeritler panelin iki
                yanındaki boşluğu yiyor.
              */}
              <CiplakDegilse sunucuCiplak={bare || panel} panelDeDahil>
                <Suspense fallback={null}>
                  <ReklamSeridi taraf="sol" cdnBase={publicConfig().cdnBase}
                    aktif={settings.ads_rail_enabled}
                    hizSn={settings.ads_rail_speed_sec}
                    siralama={settings.ads_rail_siralama} />
                  <ReklamSeridi taraf="sag" cdnBase={publicConfig().cdnBase}
                    aktif={settings.ads_rail_enabled}
                    hizSn={settings.ads_rail_speed_sec}
                    siralama={settings.ads_rail_siralama} />
                </Suspense>
              </CiplakDegilse>

              {/* Panelde footer ve alt sekme yok: uygulama ekranı */}
              <CiplakDegilse sunucuCiplak={bare || panel} panelDeDahil>
                <Footer locale={locale} dict={dict} settings={settings} nav={nav} politikalar={politikalar} />
                <MobileTabBar locale={locale} dict={dict} nav={nav} />
                {/*
                  Bildirim daveti (yama 276 · bölüm 31): okur sayfayla
                  ilgilenince alttan çıkıyor. Panelde bildirimler
                  kapalıysa hiç çizilmiyor. Kimlik ve hesap
                  ekranlarında yok (bu sarmalayıcı).
                */}
                {/* yama 312: panelde web bildirimi platformu kapalıysa izin sorulmaz */}
                {settings.push_acik === true && settings.push_web !== false && (
                  <>
                    {/*
                      İzin verilmiş ama cihaz kayıtlı değilse kaydı
                      tamamlıyor (Chrome'un sessiz engeli, ayarlardan
                      sonradan izin…) — yama 276 · bölüm 35.
                    */}
                    <BildirimEsitleyici />
                    <BildirimDavet
                      pushAcik
                      ayar={{
                        acik: settings.push_davet_acik !== false,
                        ilkSn: settings.push_davet_ilk_sn ?? 8,
                        tekrarSn: settings.push_davet_tekrar_sn ?? 20,
                        beklemeGun: settings.push_davet_bekleme_gun ?? 3,
                        enCok: settings.push_davet_en_cok ?? 3,
                        yer: settings.push_davet_yer === "haber" ? "haber" : "hepsi",
                        mobil: settings.push_davet_mobil !== false,
                        masaustu: settings.push_davet_masaustu !== false,
                        sayfa: settings.push_davet_sayfa ?? 0,
                      }}
                      uygulamaAdi={settings.app_name || settings.site_name}
                      simge={assetUrl(settings.app_icon_key) ?? "/icon/bildirim-192.png"}
                      appStoreUrl={settings.app_store_url || null}
                    />
                  </>
                )}
              </CiplakDegilse>
            </ToastProvider>
          </CityProvider>
        )}
              </CocukModuSaglayici>
        </GirisSaglayici>
        </SozlesmeSaglayici>
        </SozlukSaglayici>
        {/*
          Anahtar şehri profil ile eşitliyor (mobil uygulamadan
          ya da başka cihazdan değiştirilmişse). Hiçbir şey
          çizmiyor.
        */}
        {/* Sayfa geçişinde başa döner (çapa ve geri tuşu hariç) */}
        <Suspense fallback={null}>
          <KaydirmaSifirla />
        </Suspense>

        <SehirSenkron />
        {/* yama 312: politikanın yeni sürümü (panelde "Değişince bildir") — 14 gün, okur kapatabilir */}
        {!bare && (
          <PolitikaDuyurusu
            locale={locale}
            duyurular={politikalar.filter((p) => p.duyuru).map((p) => ({
              slug: p.slug, version: p.version,
              baslik: (p.title?.[locale] || p.title?.tr || p.slug) as string,
              yol: href(locale, "politikalar", p.slug),
            }))}
            metin={dict.politikaDuyuru}
          />
        )}
        {/* yama 312: GA ve Meta Pixel yalnız okurun onayıyla */}
        {!bare && (
          <CerezBandi
            gaId={settings.analytics_id}
            pikselId={settings.meta_pixel_id}
            metin={dict.cerez}
            politikaYolu={href(locale, "politikalar")}
          />
        )}
      </body>
    </html>
  );
}
