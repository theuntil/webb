import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TEMEL_DIL, assertLocale, href, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/get-dictionary";
import { getKunyeListesi, getPage } from "@/lib/queries";
import { getSiteSettings } from "@/lib/settings";
import KurumsalSayfa from "@/components/site/KurumsalSayfa";
import YoneticiKarti from "@/components/site/YoneticiKarti";
import UygulamaTanitim from "@/components/site/UygulamaTanitim";
import ReklamSayfasi from "@/components/services/ReklamSayfasi";
import AppSayfasi from "@/components/site/AppSayfasi";

export const revalidate = 3600;

type Params = Promise<{ locale: string; slug: string }>;

/*
 * yama 313: kurumsal sayfalar (künye, iletişim, hakkımızda, reklam, uygulama) içeriğini
 * ayarlardan alıyor. Yeni kurulumda sayfa satırı yoksa da açılır: altbilgideki bağlantılar
 * 404 vermesin. Yönetici sayfayı panelde açınca (ya da başlangıç paketini yükleyince) o kullanılır.
 */
const AYARDAN: Record<string, (d: Dictionary) => string> = {
  hakkimizda: (d) => d.footer.about,
  kunye: (d) => d.footer.imprint,
  iletisim: (d) => d.footer.contact,
  reklam: (d) => d.footer.advertise,
  app: (d) => d.nav.app,
};

async function sayfaGetir(slug: string, locale: Locale) {
  const p = await getPage(slug);
  if (p) return p;
  const ad = AYARDAN[slug];
  if (!ad) return null;
  const d = await getDictionary(locale);
  return { slug, title: { [locale]: ad(d) } as Record<string, string>, body: {} as Record<string, string>,
           seo_description: {} as Record<string, string> };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale);
  const p = await sayfaGetir(slug, locale);
  /* Gerçek 404 (botlarda üst bilgi akıştan önce çözülüyor) */
  if (!p) notFound();
  return {
    title: p.title[locale] ?? p.title[TEMEL_DIL] ?? slug,
    description: p.seo_description?.[locale] ?? undefined,
  };
}

/** Kurumsal sayfalar — içerik panelden, dile göre girilir. */
export default async function StaticPage({ params }: { params: Params }) {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale);
  const p = await sayfaGetir(slug, locale);
  if (!p) notFound();

  const title = p.title[locale] ?? p.title[TEMEL_DIL] ?? slug;
  const body = p.body?.[locale] ?? p.body?.[TEMEL_DIL] ?? "";

  /*
   * ⚠ RESMİ BİLGİLER YALNIZCA İKİ SAYFADA.
   * Hakkımızda ve Künye yasal olarak bu bilgileri taşımak
   * zorunda (5187 sayılı Basın Kanunu). Diğer sayfalarda
   * gereksiz kalabalık olurdu.
   */
  const kurumsalMi = slug === "hakkimizda" || slug === "kunye" || slug === "iletisim";
  /* Reklam sayfası da ayarlardan besleniyor */
  const reklamMi = slug === "reklam";
  /*
   * ⚠ UYGULAMA SAYFASI AYARLARDAN BESLENİYOR (yama 188).
   * Mağaza adresleri, ikon ve ekran görüntüleri panelde
   * `site_settings` içinde duruyor; sayfanın gövdesine
   * kopyalanmıyor ki tek yerden güncellensin.
   */
  const uygulamaMi = slug === "app";
  const settings = kurumsalMi || reklamMi || uygulamaMi ? await getSiteSettings() : null;

  /*
   * ┌─ /app GENEL KABUĞU HİÇ KULLANMIYOR ⚠️ ─────────────────────┐
   * │ ÖLÇÜLEN SORUN: sayfanın en üstünde "Mobil uygulama"       │
   * │ başlığı duruyordu ve altındaki tanıtımda uygulama adı     │
   * │ bir kez daha yazılıydı — aynı şey iki kere.               │
   * │                                                              │
   * │ Üstelik `maxWidth: 760` mağaza vitrinini ortada ince bir  │
   * │ şeride sıkıştırıyor, ekran görüntüsü şeridinin tam        │
   * │ genişlikte kayması mümkün olmuyordu.                       │
   * │                                                              │
   * │ Bu yüzden ERKEN DÖNÜŞ: sayfa kendi düzenini kuruyor.      │
   * │ Başlık `generateMetadata` içinde duruyor — sekme adı ve   │
   * │ paylaşım önizlemesi için gerekli, ekranda basılmıyor.      │
   * │                                                              │
   * │ ⚠ GÖVDE METNİ DE BASILMIYOR. Panelde bu sayfanın gövdesi  │
   * │   boş; mağaza adresleri ve görseller `site_settings`'den  │
   * │   geliyor. Yönetici yanlışlıkla gövdeye bir şey yazarsa   │
   * │   vitrinin ortasına düşmesin.                              │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (uygulamaMi) {
    if (!settings) notFound();
    return (
      /*
        53: `/app` kendi tanıtım sayfası (AppSayfasi: masaüstünde solda simge, ad, slogan, mağazalar;
        sağda ekran görüntüleri — telefonda tek sütun). Reels'teki tanıtım kartı (UygulamaKarti) ayrı
        bileşen ama VERİSİ AYNI: alanlar `reels/page.tsx` ile aynı sırada ve aynı yedeklerle eşleniyor,
        ikisi ayrışmasın.
      */
      <AppSayfasi
        ayar={{
          /* 52: uygulama adı boşsa site adı (panel önizlemesiyle aynı) */
          ad: settings.app_name?.trim() || settings.site_name?.trim() || null,
          slogan: settings.app_tagline ?? null,
          simge: settings.app_icon_key ?? null,
          ekranlar: Array.isArray(settings.app_screenshots)
            ? (settings.app_screenshots as string[])
            : [],
          appStore: settings.app_store_url ?? null,
          playStore: settings.play_store_url ?? null,
          appGallery: settings.app_gallery_url ?? null,
          appStoreRozet: settings.app_store_badge_key ?? null,
          playStoreRozet: settings.play_store_badge_key ?? null,
          appGalleryRozet: settings.app_gallery_badge_key ?? null,
          istatistik: Array.isArray(settings.app_stats)
            ? (settings.app_stats as { ust: string; orta: string; alt: string }[])
            : [],
        }}
        anaSayfa={href(locale, "home")}
        otomatikYonlendir
      />
    );
  }

  /* 51: Hakkımızda · Künye · İletişim — panel ayarlarından (KurumsalSayfa); gövde varsa giriş metni */
  if (kurumsalMi && settings) {
    /* 55: künye listesi (panelde sıralanan satırlar); okunamazsa null → eski alanlar */
    const ekip = slug === "kunye" ? await getKunyeListesi() : [];
    const govdeMetni = body.trim() ? body : null;
    return (
      <>
        <KurumsalSayfa
          tur={slug === "kunye" ? "kunye" : slug === "iletisim" ? "iletisim" : "hakkimizda"}
          baslik={title} govde={govdeMetni} settings={settings} ekip={ekip} locale={locale} dict={await getDictionary(locale)}
        />
        {slug === "hakkimizda" ? (
          <div style={{ padding: "0 var(--gut)" }}><YoneticiKarti settings={settings} locale={locale} /></div>
        ) : null}
        <div style={{ padding: "0 var(--gut) 40px" }}><UygulamaTanitim settings={settings} locale={locale} /></div>
      </>
    );
  }

  return (
    <div style={{ padding: "var(--g) var(--gut) 40px", maxWidth: 760 }}>
      <h1 style={{ fontSize: "var(--h1)", fontWeight: 800, margin: "12px 0 20px" }}>
        {title}
      </h1>
      <div className="prose">
        {body
          .split(/\n{2,}/)
          .filter(Boolean)
          .map((para, i) => (
            <p key={i}>{para}</p>
          ))}
      </div>

      {/*
        ⚠ REKLAM SAYFASI PANELDEN KAPATILABİLİR.
        Kapalıyken sayfa 404 veriyor: hazır olmayan bir tanıtım
        sayfasını yayında tutmak markaya zarar verir.
      */}
      {reklamMi && settings && (
        settings.ads_page_enabled
          ? <ReklamSayfasi settings={settings} locale={locale} />
          : notFound()
      )}

      {/*
        Uygulama tanıtımı — statik sayfaların en altında.
        Okur içeriği bitirdikten sonra karşılaşıyor; araya
        girmiyor.
      */}
      {/*
        ⚠ `settings` yalnızca kurumsal sayfalarda yükleniyor.
        Diğerlerinde `null` — blok o zaman basılmıyor.
      */}
      {/* ⚠ /app BURAYA HİÇ GELMİYOR — yukarıda erken dönüyor. */}
      {settings && <UygulamaTanitim settings={settings} locale={locale} />}

    </div>
  );
}
