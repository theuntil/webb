import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type Locale, assertLocale, profilYolu} from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getYayinci, getYayinciHaberleri } from "@/lib/queries";
import { publicConfig } from "@/lib/config";
import ProfilBasi, { type Sosyal } from "@/components/site/ProfilBasi";
import TakipDugmesi from "@/components/bildirim/TakipDugmesi";
import { takipIlkDurum } from "@/lib/takip-sunucu";
/*
 * ⚠ ANA SAYFADAKİ AKIŞIN AYNISI KULLANILIYOR.
 *
 * Önce `ProfilHaberler` vardı — bu sayfalara özel, ayrı bir
 * kart tasarımı. İki farklı liste görünümü bakımı ikiye
 * katlıyor ve siteyi tutarsız gösteriyordu. `ForYou` ana
 * sayfadaki "size özel" bölümünün ta kendisi: aynı kart,
 * aynı görünüm anahtarı (büyük/liste), aynı davranış.
 */
import ForYou from "@/components/home/ForYou";
import { dilEsleri } from "@/lib/dil-esleri";
import { kaynakGorseli } from "@/lib/imza";

/**
 * YAYINCI SAYFASI
 *
 * Haber kaynağının kurumsal profili: logo, açıklama, web sitesi,
 * sosyal bağlantılar ve o kaynaktan gelen haberler.
 *
 * Yazar sayfasından farkı, kurumsal duruşu: unvan yerine
 * "Haber ajansı" rozeti, avatar yerine logo.
 */
export const revalidate = 300;

type Params = Promise<{ locale: string; slug: string }>;

function cdnUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  if (/^https?:\/\//.test(key)) return key;
  const base = publicConfig().cdnBase.replace(/\/+$/, "");
  return base ? `${base}/${key}` : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = assertLocale(raw);
  const y = await getYayinci(slug);
  /* Gerçek 404 (botlarda üst bilgi akıştan önce çözülüyor) */
  if (!y) notFound();
  return {
    title: y.name,
    description: y.description ?? undefined,
    alternates: dilEsleri(locale, (l) => profilYolu(l, "yayinci", slug)),
  };
}

export default async function YayinciSayfasi({ params }: { params: Params }) {
  const { locale: raw, slug } = await params;
  const locale = assertLocale(raw) as Locale;
  const dict = await getDictionary(locale);

  const yayinci = await getYayinci(slug);
  if (!yayinci) notFound();

  /* 50: takip durumu sayfayla birlikte — düğme ilk çizimde doğru */
  const [haberler, takipIlk] = await Promise.all([
    getYayinciHaberleri(yayinci.id, 24, locale),
    takipIlkDurum("kaynak", yayinci.id),
  ]);

  /*
   * Sosyal bağlantılara web sitesini de ekle: `sources.website`
   * ayrı bir kolonda duruyor ama okur için ikisi aynı şey.
   */
  const sosyal: Sosyal = {
    ...(yayinci.social_links as Sosyal | null),
    ...(yayinci.website ? { website: yayinci.website } : {}),
  };

  return (
    <div style={{ padding: "18px var(--gut) 40px" }}>
      <ProfilBasi
        ad={yayinci.name}
        altAd={yayinci.short_name !== yayinci.name ? yayinci.short_name : null}
        aciklama={yayinci.description}
        /*
         * 44: LOGO HABER KARTLARINDAKİ KÜNYEYLE AYNI YERDEN.
         *   Burada yalnız `logo_key`e bakılıyordu: AA ve İHA'nın logosu
         *   panelde yüklenmemişse (hazır logo kullanılıyor) anasayfada ve
         *   haber sayfasında görünüp burada baş harf çıkıyordu.
         */
        logo={kaynakGorseli({
          id: yayinci.id, slug: yayinci.slug, logo_key: yayinci.logo_key ?? null,
          logo_dark_key: yayinci.logo_dark_key ?? null, is_agency: Boolean(yayinci.is_agency),
        })}
        kapak={cdnUrl(yayinci.cover_key)}
        basHarf={(yayinci.short_name || yayinci.name).charAt(0).toUpperCase()}
        sosyal={sosyal}
        haberSayisi={yayinci.haber_sayisi}
        rozet={yayinci.is_agency ? dict.srv.agency : dict.srv.publisher}
        locale={locale}
        /* 30e: ajans takibi — haberleri "Takip ettiklerim" akışında */
        eylem={<TakipDugmesi tur="kaynak" hedefId={yayinci.id} locale={locale} dict={dict} ilk={takipIlk} />}
      />

      {haberler.length === 0 ? (
        <p style={{ color: "var(--mu)", padding: "28px 4px", fontSize: 15 }}>
          {dict.srv.noPublisherNews}
        </p>
      ) : (
        <ForYou articles={haberler} locale={locale} dict={dict}
          sonsuzAkis={false} ikiKolon
          title={`${yayinci.short_name} haberleri`} />
      )}
    </div>
  );
}
