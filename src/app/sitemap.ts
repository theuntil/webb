import type { MetadataRoute } from "next";
import { createPublicClient } from "@/lib/supabase/server";
import { dilKodlari, icerikDili, varsayilanDil, href, haberYolu, type Locale } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";
import { getSiteSettings } from "@/lib/settings";

import { publicConfig } from "@/lib/config";
export const revalidate = 3600;

/** Son 5.000 haber + kategori, konum (il/ilçe/ülke; eski şehir sayfaları) ve konu sayfaları */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicConfig().siteUrl;
  await dilKaydi();

  // Veritabanına ulaşılamıyorsa derleme çökmesin; en azından
  // dil ana sayfaları haritada kalsın.
  try {
    return await build(base);
  } catch {
    return dilKodlari().map((locale) => ({
      url: base + href(locale, "home"),
      changeFrequency: "hourly" as const,
      priority: 1,
    }));
  }
}

/*
 * ⚠ SAYFA SAYFA OKUNUYOR.
 *   PostgREST tek yanıtta en çok 1.000 satır veriyor (Supabase
 *   `max_rows`); `.limit(5000)` sessizce 1.000'de kalıyordu.
 */
async function sayfala<T>(
  sorgu: (bas: number, son: number) => PromiseLike<{ data: T[] | null }>,
  enCok: number,
): Promise<T[]> {
  const out: T[] = [];
  for (let bas = 0; bas < enCok; bas += 1000) {
    const { data } = await sorgu(bas, Math.min(bas + 999, enCok - 1));
    const sayfa = data ?? [];
    out.push(...sayfa);
    if (sayfa.length < 1000) break;
  }
  return out;
}

interface HaberSatiri {
  id: string;
  slug: string;
  published_at: string;
  edited_at: string | null;
  category_slug: string | null;
}

async function build(base: string): Promise<MetadataRoute.Sitemap> {
  const sb = createPublicClient();
  const ayar = await getSiteSettings();
  /* yama 312: panel › SEO › "Site haritası" ya da indeksleme kapalıysa boş harita */
  if (ayar.site_haritasi === false || ayar.arama_indeksleme === false) return [];
  /* yama 314: yayındaki diller kayıttan (site_settings.enabled_locales de dillerden türüyor) */
  await dilKaydi();
  const etkin = new Set<Locale>(dilKodlari());
  const temel = icerikDili();
  const diller = dilKodlari();

  /*
   * ⚠ KONULAR `public_konular` GÖRÜNÜMÜNDEN.
   *   `konular` tablosu okura kapalı (RLS) ve taslak dosyaları
   *   da taşıyor; görünüm yalnızca yayındakileri veriyor.
   *   Taslak bir dosyayı haritaya koymak arama motorunu 404'e
   *   göndermek olurdu.
   */
  const [articles, ceviriler, { data: cats }, { data: konumlar }, { data: konular }] =
    await Promise.all([
      sayfala<HaberSatiri>(
        (bas, son) => sb.from("public_articles")
          .select("id, slug, published_at, edited_at, category_slug")
          .order("published_at", { ascending: false })
          .range(bas, son),
        5000,
      ),
      sayfala<{ article_id: string; locale: string }>(
        (bas, son) => sb.from("article_translations")
          .select("article_id, locale")
          .eq("status", "ok")
          .order("article_id")
          .order("locale")
          .range(bas, son),
        20000,
      ),
      sb.from("categories").select("slug").eq("is_active", true),
      /* 30r: şehir sayfası konum sayfasıdır — Türkiye, 81 il ve haberi olan konumlar (DB seçer) */
      sb.rpc("public_konum_haritasi"),
      sb.from("public_konular").select("slug, updated_at").order("updated_at", { ascending: false }).limit(1000),
    ]);

  const out: MetadataRoute.Sitemap = [];

  for (const locale of diller) {
    out.push({ url: base + href(locale, "home"), changeFrequency: "hourly", priority: 1 });
  }

  /*
   * ┌─ HARİTA KANONİKLE ÇELİŞİYORDU ⚠️ (yama 276 · O16) ─────────┐
   * │ Her haber dört dilde `/haber/<slug>` biçimiyle yazılıyordu; │
   * │ sayfanın kanonik adresi ise `/<kategori>/<slug>`. Çevirisi  │
   * │ olmayan haberin İngilizce/Rusça/Arapça sayfası Türkçe metin │
   * │ taşıdığı hâlde haritadaydı ve hreflang hiç yoktu.            │
   * │                                                                │
   * │ Artık: yalnız Türkçe + ÇEVİRİSİ HAZIR diller, her biri        │
   * │ kanonik adresiyle; her girişte bütün dil eşleri (hreflang)   │
   * │ ve x-default (Türkçe).                                         │
   * └────────────────────────────────────────────────────────────────┘
   */
  const ceviriDili = new Map<string, Set<Locale>>();
  for (const c of ceviriler) {
    const d = c.locale as Locale;
    if (!etkin.has(d) || d === temel) continue;
    let k = ceviriDili.get(c.article_id);
    if (!k) ceviriDili.set(c.article_id, (k = new Set()));
    k.add(d);
  }

  for (const a of articles) {
    const haberDilleri = diller.filter(
      (d) => d === temel || ceviriDili.get(a.id)?.has(d),
    );
    const adresler = Object.fromEntries(
      haberDilleri.map((d) => [d, base + haberYolu(d, a.slug, a.category_slug)]),
    ) as Partial<Record<Locale, string>>;
    const turkce = adresler[temel] ?? base + haberYolu(temel, a.slug, a.category_slug);
    const languages: Record<string, string> = { ...adresler, "x-default": turkce };
    for (const d of haberDilleri) {
      out.push({
        url: adresler[d]!,
        lastModified: new Date(a.edited_at ?? a.published_at),
        changeFrequency: "daily",
        priority: 0.8,
        alternates: { languages },
      });
    }
  }

  for (const c of (cats as { slug: string }[]) ?? []) {
    out.push({ url: base + href(varsayilanDil(), "category", c.slug), changeFrequency: "hourly", priority: 0.6 });
  }
  const konumYollari = Array.isArray(konumlar) ? (konumlar as unknown[]).filter((y): y is string => typeof y === "string") : [];
  if (konumYollari.length) {
    out.push({ url: base + href(varsayilanDil(), "konum"), changeFrequency: "daily", priority: 0.4 });
  }
  for (const y of konumYollari) {
    out.push({ url: base + href(varsayilanDil(), "konum", y), changeFrequency: "daily", priority: 0.5 });
  }
  for (const k of (konular as { slug: string; updated_at: string }[]) ?? []) {
    for (const locale of diller) {
      out.push({
        url: base + href(locale, "konu", k.slug),
        lastModified: new Date(k.updated_at),
        changeFrequency: "daily",
        priority: 0.6,
      });
    }
  }

  return out;
}
