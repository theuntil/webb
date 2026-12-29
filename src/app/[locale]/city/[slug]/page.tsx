import { notFound, permanentRedirect } from "next/navigation";
import { href, assertLocale } from "@/i18n/config";
import { getCityKonumYolu } from "@/lib/queries";

/*
 * ┌─ ŞEHİR SAYFASI KONUM SAYFASINA TAŞINDI (30r · tek yapı) ─────┐
 * │ Haberin yeri yalnız konum. Eski şehir adresleri (/bursa,      │
 * │ paylaşılmış bağlantılar, arama motoru) kalıcı yönlenir:       │
 * │   /bursa → /konum/turkiye/bursa   (308, sıralama korunur)     │
 * │ Konumu olmayan eski satır ("Diğer") → konum dizini.           │
 * │ Böyle bir şehir yoksa gerçek 404.                              │
 * └────────────────────────────────────────────────────────────────┘
 */
export const revalidate = 300;

type Params = Promise<{ locale: string; slug: string }>;

export default async function SehirYonlendirme({ params }: { params: Params }) {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale);
  const sehir = await getCityKonumYolu(slug.toLowerCase());   // adres biçimine uymayan → null → 404
  if (!sehir) notFound();
  permanentRedirect(sehir.konum_yol ? href(locale, "konum", sehir.konum_yol) : href(locale, "konum"));
}
