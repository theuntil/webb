import { createPublicClient } from "@/lib/supabase/server";
import { getSiteSettings } from "@/lib/settings";
import { publicConfig } from "@/lib/config";
import { haberYolu, icerikDili } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";

/**
 * RSS 2.0 AKIŞI (yama 312)
 *
 * Panel › İçerik › Kategori › "RSS akışı": `<alan>/<kategori>/rss`
 * adresinde yayınlanır. Site geneli `/rss`. Adresler middleware'de
 * buraya yazılıyor (`/rss` → `/rss.xml`, `/<kategori>/rss` →
 * `/rss.xml?kategori=<slug>`).
 *
 *   • Kategori akışı: o kategori ve alt kategorileri; "RSS akışı"
 *     kapalıysa 404.
 *   • Genel akış: RSS'i kapalı kategorilerin haberleri çıkmaz.
 *   • Yalnız yayındaki haber (public_articles), en çok 50 öğe.
 *   • Bakım kipinde 404.
 */
export const revalidate = 300;

type Kategori = { id: string; slug: string; name: string; rss_acik: boolean | null; parent_id: string | null };
type Satir = {
  slug: string | null; title: string | null; summary: string | null; published_at: string;
  category_id: string | null; category_slug: string | null; category_name: string | null; author_name: string | null;
};

const kacis = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const yok = () => new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=60" } });

export async function GET(req: Request) {
  /* yama 314: haberler temel dilde (Türkçe) yazılıyor; o dil yayında değilse varsayılan dil */
  await dilKaydi();
  const dil = icerikDili();
  const ayar = await getSiteSettings();
  if (ayar.maintenance_mode) return yok();
  const katSlug = (new URL(req.url).searchParams.get("kategori") ?? "").trim().toLowerCase();
  if (katSlug && !/^[a-z0-9-]{1,80}$/.test(katSlug)) return yok();

  const sb = createPublicClient();
  let kategoriler: Kategori[] = [];
  try {
    const { data } = await sb.from("categories").select("id, slug, name, rss_acik, parent_id").eq("is_active", true);
    kategoriler = (data ?? []) as Kategori[];
  } catch { kategoriler = []; }

  const hedef = katSlug ? kategoriler.find((k) => k.slug === katSlug) : undefined;
  if (katSlug && (!hedef || hedef.rss_acik === false)) return yok();
  const kapali = new Set(kategoriler.filter((k) => k.rss_acik === false).map((k) => k.id));

  let satirlar: Satir[] = [];
  try {
    let q = sb.from("public_articles")
      .select("slug, title, summary, published_at, category_id, category_slug, category_name, author_name")
      .order("published_at", { ascending: false })
      .limit(80);
    if (hedef) {
      const altlar = kategoriler.filter((k) => k.parent_id === hedef.id).map((k) => k.id);
      q = q.in("category_id", [hedef.id, ...altlar]);
    }
    const { data } = await q;
    satirlar = (data ?? []) as Satir[];
  } catch { satirlar = []; }

  const base = publicConfig().siteUrl.replace(/\/+$/, "");
  const kanalAdi = (ayar.site_name || "Haber") + (hedef ? ` — ${hedef.name}` : "");
  const kanalAdres = base + (hedef ? `/${hedef.slug}` : "/");
  const kendi = base + (hedef ? `/${hedef.slug}/rss` : "/rss");
  const aciklama = ayar.seo_description || ayar.site_name || "";
  const ogeler = satirlar
    .filter((a) => a.slug && a.title && !(a.category_id && kapali.has(a.category_id)))
    .slice(0, 50)
    .map((a) => {
      const link = base + haberYolu(dil, String(a.slug), a.category_slug);
      return [
        "    <item>",
        `      <title>${kacis(String(a.title))}</title>`,
        `      <link>${kacis(link)}</link>`,
        `      <guid isPermaLink="true">${kacis(link)}</guid>`,
        `      <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>`,
        ...(a.summary ? [`      <description>${kacis(a.summary)}</description>`] : []),
        ...(a.category_name ? [`      <category>${kacis(a.category_name)}</category>`] : []),
        ...(a.author_name ? [`      <dc:creator>${kacis(a.author_name)}</dc:creator>`] : []),
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${kacis(kanalAdi)}</title>
    <link>${kacis(kanalAdres)}</link>
    <description>${kacis(aciklama)}</description>
    <language>tr</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${kacis(kendi)}" rel="self" type="application/rss+xml"/>
${ogeler}
  </channel>
</rss>
`;
  return new Response(xml, {
    headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
