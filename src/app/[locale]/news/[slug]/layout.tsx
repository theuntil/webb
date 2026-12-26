import { notFound, permanentRedirect } from "next/navigation";
import { assertLocale, haberYolu } from "@/i18n/config";
import { getArticleBySlug, getHaberEskiAdres } from "@/lib/queries";

/*
 * ┌─ HABER YOKSA GERÇEK 404 ⚠️ ──────────────────────────────────┐
 * │ Bu klasörde `loading.tsx` var: iskelet sayfanın çevresinde    │
 * │ bir bekleme sınırı kuruyor ve gövde akmaya başlıyor. Sayfa     │
 * │ içindeki `notFound()` bu yüzden 200 + noindex veriyordu        │
 * │ ("yumuşak 404"): silinen ya da saati gelmemiş zamanlanmış      │
 * │ haber arama motoruna 200 dönüyordu.                            │
 * │                                                                 │
 * │ Katman bekleme sınırının DIŞINDA: haber burada aranıyor,       │
 * │ yoksa akış başlamadan 404 dönüyor. Sorgu `cache()` ile sayfa   │
 * │ ve üst bilgiyle paylaşılıyor; ek sorgu yok.                    │
 * │                                                                 │
 * │ 55: ADRESİ DEĞİŞEN HABER. Yayınlanmış haberin eski adresi       │
 * │ (haber_eski_adres) buradan güncel adrese KALICI yönlenir (308) │
 * │ — akış başlamadan, botlar da gerçek yönlendirme alır.           │
 * └─────────────────────────────────────────────────────────────────┘
 */
export default async function HaberKatmani({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = assertLocale(rawLocale);
  const article = await getArticleBySlug(slug, locale);
  if (!article) {
    const yeni = await getHaberEskiAdres(slug);
    if (yeni) permanentRedirect(haberYolu(locale, yeni.slug, yeni.kategori));
    notFound();
  }
  return children;
}
