import { notFound } from "next/navigation";
import { getKonu } from "@/lib/queries";

/**
 * 76 · KONU KATMANI — konunun varlığı iskeletten (`loading.tsx`) ÖNCE denetlenir.
 *
 * İskelet sayfayı akışla gönderir: sayfanın içinden `notFound()` çağrıldığında durum kodu artık değişemez
 * (200 + "noindex"). Silinmiş, taslak ya da arşivlenmiş konunun adresi gerçek 404 dönsün diye denetim bu
 * katmanda, akış başlamadan yapılır; "Konu bulunamadı" sayfası bir üst bölümde (`konu/not-found.tsx`).
 * Sorgu `generateMetadata` ile aynı (`getKonu(slug, 1, 0)`, istek içinde önbellekli): fazladan veritabanı çağrısı yok.
 */
export default async function KonuKatmani({
  children, params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { slug } = await params;
  if (!(await getKonu(slug, 1, 0))) notFound();
  return children;
}
