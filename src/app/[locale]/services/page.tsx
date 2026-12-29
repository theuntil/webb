import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/settings";
import { assertLocale, serviceHref, HIZMETLER } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { SERVICE_META } from "@/components/services/ServiceShell";
import Icon from "@/components/ui/Icon";
import Link from "next/link";

export const revalidate = 3600;

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const dict = await getDictionary(assertLocale(raw));
  return { title: dict.nav.services };
}

/**
 * HİZMETLER — giriş sayfası
 *
 * Her hizmet kendi adresine gider (/hizmetler/hava-durumu gibi).
 * Tek sayfada sekme yerine ayrı adres: paylaşılabilir ve arama
 * motorlarınca ayrı ayrı indekslenebilir.
 */
export default async function ServicesIndex({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = assertLocale(raw);
  const [dict, s] = await Promise.all([getDictionary(locale), getSiteSettings()]);

  const keys = HIZMETLER.filter((k) => {
    /*
     * ⚠ HER HİZMET İÇİN AYRI ANAHTAR.
     * Önce yalnızca hava, namaz ve piyasa kontrol ediliyordu;
     * eczane, skorlar ve trafik `return true` ile her zaman
     * görünüyordu — kapatmanın bir yolu yoktu.
     */
    if (k === "weather") return s.weather_enabled;
    if (k === "prayer") return s.prayer_enabled;
    if (k === "markets") return s.markets_enabled;
    if (k === "pharmacy") return s.pharmacy_enabled;
    if (k === "scores") return s.scores_enabled;
    if (k === "earthquake") return s.earthquake_enabled;
    if (k === "onthisday") return s.onthisday_enabled;
    return true;
  });

  /* 41: Wise düzeni — ortalı dar sütun, iki sütunlu kutucuklar (dar ekranda tek) */
  /* 44: hizmet sayfalarıyla aynı genişlik ve başlık; hizmetler eşit kutularda */
  return (
    <div className="kb-hizmet">
      <header className="kb-hizmet-bas">
        <div className="kb-hizmet-baslik"><h1>{dict.nav.services}</h1></div>
      </header>
      <ul className="kb-hizmet-liste">
        {keys.map((k) => {
          const m = SERVICE_META[k];
          return (
            <li key={k}>
              <Link href={serviceHref(locale, k)} className="kb-hizmet-kutu">
                <span className="kb-hizmet-ikon" style={{ background: m.tint, color: m.color }} aria-hidden>
                  <Icon name={m.icon} size={24} />
                </span>
                <span className="kb-hizmet-kutu-ad">{dict.srv[k]}</span>
                <span aria-hidden className="kb-hizmet-kutu-ok"><Icon name="chevronRight" size={18} /></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
