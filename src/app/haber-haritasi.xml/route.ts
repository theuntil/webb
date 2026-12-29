import { createPublicClient } from "@/lib/supabase/server";
import { getSiteSettings } from "@/lib/settings";
import { publicConfig } from "@/lib/config";
import { haberYolu, icerikDili } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";

/**
 * GOOGLE NEWS SİTE HARİTASI (yama 312)
 *
 * Panel › Ayarlar › SEO: "sitemap.xml ve Google News site haritası
 * otomatik üretilir" — ikincisi yoktu. Google News kuralları:
 *   • yalnız son 48 saatte yayımlanan haberler
 *   • en çok 1000 adres
 *   • yayın adı ve dili, yayın zamanı, başlık
 * "Site haritası" ya da indeksleme kapalıysa 404.
 */
export const revalidate = 300;

const kacis = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export async function GET() {
  /* yama 314: haberler temel dilde (Türkçe) yazılıyor; o dil yayında değilse varsayılan dil */
  await dilKaydi();
  const dil = icerikDili();
  const ayar = await getSiteSettings();
  if (ayar.site_haritasi === false || ayar.arama_indeksleme === false || ayar.maintenance_mode) {
    return new Response("Not found", { status: 404 });
  }
  const base = publicConfig().siteUrl;
  const sinir = new Date(Date.now() - 48 * 3600_000).toISOString();
  let satirlar: { slug: string; title: string | null; published_at: string; category_slug: string | null }[] = [];
  try {
    const { data } = await createPublicClient()
      .from("public_articles")
      .select("slug, title, published_at, category_slug")
      .gte("published_at", sinir)
      .order("published_at", { ascending: false })
      .limit(1000);
    satirlar = (data ?? []) as typeof satirlar;
  } catch {
    satirlar = [];
  }
  const ad = kacis(ayar.site_name || "Haber");
  const govde = satirlar
    .filter((a) => a.slug && a.title)
    .map((a) => `  <url>
    <loc>${kacis(base + haberYolu(dil, a.slug, a.category_slug))}</loc>
    <news:news>
      <news:publication><news:name>${ad}</news:name><news:language>tr</news:language></news:publication>
      <news:publication_date>${new Date(a.published_at).toISOString()}</news:publication_date>
      <news:title>${kacis(String(a.title))}</news:title>
    </news:news>
  </url>`)
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${govde}
</urlset>
`;
  return new Response(xml, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
