import { notFound } from "next/navigation";
import { assertLocale } from "@/i18n/config";
import { getArticleBySlug } from "@/lib/queries";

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
  const article = await getArticleBySlug(slug, assertLocale(rawLocale));
  if (!article) notFound();
  return children;
}
