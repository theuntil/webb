import "server-only";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { createPublicClient, createAuthedClient } from "./supabase/server";
import type {
  Article, ArticleRow, MediaRow, ArticleAi, Translation,
  ArticleStats, CategoryRow, CityRow,
} from "./types";
import { TEMEL_DIL, dilKodlari, icerikDili, type Locale } from "@/i18n/config";
import { publicConfig } from "@/lib/config";
import { getSiteSettings } from "./settings";
import { imzaCoz, kurumGorseli, type ImzaKaynagi } from "./imza";
import { ceviriGovdesi, govdeOku, kimlikGecerli } from "./haber-govde";

const ART_COLS = "*";

/**
 * Liste sorguları gövdeyi (`body`) İSTEMEZ.
 *
 * 12 haberlik bir listede gövde onlarca kilobayt gereksiz metin
 * demekti. Okuma süresi artık `reading_minutes` kolonundan tek
 * tam sayı olarak geliyor.
 */
/**
 * ANA SAYFADA KAPAKSIZ HABER GÖSTERİLMEZ.
 *
 * `cover_media_id` iki durumdan birini işaret eder:
 *   • fotoğraf  → media.storage_key
 *   • video     → media.poster_key (bot her videoyu işlerken
 *                 posterini de kaydediyor)
 *
 * NULL ise gösterilebilir görsel yoktur; o haber listeye hiç
 * alınmaz. Boş gri kutu göstermektense haberi atlamak doğru.
 *
 * Filtre SORGU seviyesinde: veriyi çekip sonra elemek hem boşuna
 * bant genişliği hem de "10 istedim 6 geldi" gibi eksik listeler
 * demekti.
 */
const LIST_COLS =
  "id,slug,title,summary,byline,son_dakika,published_at,edited_at,tags," +
  "reading_minutes,category_slugs,has_video,category_id,city_id,source_id," +
  "cover_media_id,cover_url,category_slug,category_name,category_color,category_icon," +
  "category_kind,city_slug,city_name,plate_code,region,is_domestic," +
  "source_name,source_logo,author_username,source_slug,cocuk_guvenli," +
  /* Yazar avatarı: künye satırında kaynak logosu yerine bu kullanılıyor */
  "author_avatar,author_name," +
  /*
   * ⚠ AŞAMA 1 BAŞLIK ÇEVİRİSİ — her haberde var.
   *   `public_articles.basliklar` = {"en":"...","fr":"...",...}
   *   Analizle aynı model çağrısında üretiliyor (~$0,0001/haber).
   *   TAM çeviriyle (`article_translations`) karıştırmayın:
   *   o okur istediğinde üretiliyor ve neredeyse hiçbir haberde
   *   yok. Liste başlıkları bu yüzden buradan geliyor.
   */
  "basliklar";

/**
 * Veri katmanı hiçbir koşulda SAYFAYI ÇÖKERTMEZ.
 *
 * Supabase yapılandırılmamışsa (ilk kurulum, eksik .env) ya da
 * geçici bir ağ hatası varsa boş sonuç döner; bölüm boş kalır.
 * Haber sitesinde beyaz ekran, eski içerikten kötüdür.
 */
function configured(): boolean {
  const c = publicConfig();
  return Boolean(c.supabaseUrl && c.supabaseAnonKey);
}

async function safe<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  if (!configured()) return fallback;
  try {
    return await run();
  } catch (err) {
    /**
     * HATA ARTIK LOGLANIYOR.
     *
     * Eskiden burada sessizce yutuluyordu: bir sorgu yetki, şema
     * ya da bağlantı hatası verdiğinde site "haber yok" gösteriyor
     * ama loglarda hiçbir iz kalmıyordu — "gerçekten haber yok mu,
     * bir sorun mu var" sorusu cevapsız kalıyordu.
     *
     * Ziyaretçi yine boş bölüm görür (doğru davranış — hata
     * ekranı göstermek daha kötü), ama sunucu logunda artık
     * sebep yazıyor.
     */
    console.error("[queries] sorgu başarısız:", err instanceof Error ? err.message : err);
    return fallback;
  }
}

/**
 * 41: PostgREST hatası `{ data, error }` ile döner, fırlatılmaz — `safe` yakalayamıyordu: şema/yetki hatasında
 * ana sayfa sessizce boş kalıyor, sunucu günlüğünde iz olmuyordu. Liste sorguları hatayı buraya yazar.
 */
function sorguHatasi(ad: string, error: { code?: string; message?: string } | null | undefined): void {
  if (error) console.error(`[queries] ${ad}: ${error.code ?? "?"} ${error.message ?? ""}`.trim());
}

/**
 * 78 · AKIŞ SIRASI: yayın zamanı + panelde verilen öncelik saatleri (kurum haberi, önem puanı, ajans, yazar) —
 * `akis_zamani` (yama 356). Ana sayfa, kategori, şehir, konum ve video listeleri bunu kullanır; uygulamalar da aynı
 * sütunu okur. Son dakika, arama, yazar ve yayıncı sayfaları yayın sırasında kalır. Eşitlikte kimlik: sayfalama kararlı.
 */
function akisSirasi<Q extends { order(sutun: string, s: { ascending: boolean }): Q }>(q: Q): Q {
  return q.order("akis_zamani", { ascending: false }).order("id", { ascending: false });
}
/** Kapağı olan haber: işlenmiş medya ya da yazarın yüklediği kapak adresi */
const KAPAKLI = "cover_media_id.not.is.null,cover_url.not.is.null";

/**
 * 41: kapaklılar yetmezse kalan yer, görseli henüz işlenmemiş (kapaksız) haberle dolar.
 * Görsel hattı (depolama) çalışmıyorsa ana sayfa hiç haber göstermiyordu; kapaklılar yine önde.
 */
function kapaksizlaTamamla(rows: ArticleRow[], ekler: ArticleRow[] | null | undefined, limit: number): ArticleRow[] {
  const seen = new Set(rows.map((r) => r.id));
  const out = [...rows];
  for (const r of ekler ?? []) {
    if (out.length >= limit) break;
    if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
  }
  return out;
}

/**
 * Ham satırı, medyası/AI'ı/çevirisi birleştirilmiş Article'a çevirir.
 *
 * ÇEVİRİ KURALI: istenen dilde `status='ok'` bir çeviri varsa başlık,
 * özet ve gövde ondan gelir. Yoksa Türkçe gösterilir ve `translated`
 * false döner — arayüz bunu kullanıcıya söyler, sessizce Türkçe
 * göstermek okuru yanıltırdı.
 */
function assemble(
  row: ArticleRow,
  media: MediaRow[],
  ai: ArticleAi | null,
  stats: ArticleStats | null,
  tr: Translation | null,
  locale: Locale,
): Article {
  const useTr = locale !== TEMEL_DIL && tr && tr.status === "ok" && tr.baslik;

  /*
   * ┌─ BAŞLIKTA ÜÇ KADEME ⚠️ ────────────────────────────────────┐
   * │   1. article_translations.baslik  (TAM çeviri — en iyisi,  │
   * │      gövdeyi görerek üretildi)                              │
   * │   2. basliklar->>locale           (Aşama 1 — her haberde)   │
   * │   3. articles.title               (Türkçe asıl)             │
   * │                                                              │
   * │ Tam çeviri neredeyse hiçbir haberde yok; 2. kademe          │
   * │ olmasa listeler pratikte hep Türkçe kalırdı.                 │
   * │                                                              │
   * │ ⚠ `translated` YALNIZCA TAM ÇEVİRİDE true.                 │
   * │   Başlık çevrilmiş ama gövde Türkçeyken okura "bu haber    │
   * │   çevrildi" demek yanıltıcı olurdu; uyarı notu kalmalı.    │
   * └──────────────────────────────────────────────────────────────┘
   */
  const asama1Baslik = locale !== TEMEL_DIL && !useTr
    ? ((row as ArticleRow & { basliklar?: Record<string, string> })
        .basliklar?.[locale] ?? null)
    : null;

  const merged: ArticleRow = useTr
    ? {
        ...row,
        title: tr!.baslik ?? row.title,
        summary: tr!.ozet ?? row.summary,
        /*
         * 58: çeviri metni işaretli olabilir (## başlık, **kalın**, [bağlantı](…), "[[görsel 1]]"): bloklara çevrilir;
         *   özgün gövdenin görselleri, kartları ve ayırıcıları yer tutucusunun yerine ya da oranla yerleşir.
         */
        body: tr!.icerik ? ceviriGovdesi(tr!.icerik, govdeOku(row.body)) : row.body,
      }
    : asama1Baslik
      ? { ...row, title: asama1Baslik }
      : row;

  const sorted = [...media].sort((a, b) => a.sort_order - b.sort_order);

  /**
   * KAPAK SEÇİMİ
   *
   * Sıra: işaretli kapak → fotoğraf → POSTERİ OLAN video → ilk medya.
   *
   * Haberin fotoğrafı yok ama videosu varsa kapak olarak videonun
   * posteri kullanılır (bot her videoyu işlerken poster kaydediyor).
   * Posteri olmayan bir videoyu kapak yapmak boş gri kutu demekti;
   * o yüzden posterli olan öne alınıyor.
   */
  const cover =
    /*
     * ┌─ YAZARIN KAPAĞI ÖNCELİKLİ ⚠️ ──────────────────────────────┐
     * │ Yazar kapak yükleyince adres `cover_url` alanına yazılıyor│
     * │ ama görünüm onu vermiyordu; okur kapaksız haber görüyor,  │
     * │ yazar kendi düzenleme ekranında görüyordu.                 │
     * │                                                              │
     * │ `cover_url` doluysa o kullanılıyor: yazarın bilinçli      │
     * │ seçimi, bot medyasından önce gelir.                        │
     * └──────────────────────────────────────────────────────────────┘
     */
    sorted.find((m) => m.id === row.cover_media_id && (m.type === "image" || m.poster_key)) ??
    sorted.find((m) => m.type === "image") ??
    sorted.find((m) => m.type === "video" && m.poster_key) ??
    sorted.find((m) => m.id === row.cover_media_id) ??
    sorted[0] ??
    null;

  return {
    ...merged,
    media: sorted,
    cover,

    /*
     * ⚠ YAZARIN YÜKLEDİĞİ KAPAK.
     * `cover` bir medya nesnesi; bu ise düz adres. Kart ve
     * detay bileşenleri önce bunu deniyor.
     */
    cover_url: (row.cover_url as string | null) ?? null,
    ai,
    stats,
    shownLocale: useTr ? locale : TEMEL_DIL,
    translated: Boolean(useTr),
  };
}

/**
 * Liste kartları için kapak görseli + sayaçlar.
 *
 * HIZ: Eskiden haberin TÜM medyası çekiliyordu — 12 haberlik bir
 * listede 60+ satır, hepsi de kart için gereksiz. Artık yalnızca
 * `cover_media_id` ile işaretli satırlar çekiliyor; kapağı
 * olmayan haberler için de ilk görsel bulunur.
 */
async function attachCovers(
  rows: ArticleRow[],
  opts: { withAi?: boolean } = {},
): Promise<Article[]> {
  if (rows.length === 0) return [];
  const sb = createPublicClient();
  const ids = rows.map((r) => r.id);
  const coverIds = rows.map((r) => r.cover_media_id).filter((x): x is string => Boolean(x));
  const missing = rows.filter((r) => !r.cover_media_id).map((r) => r.id);

  const [coverRes, fallbackRes, statsRes] = await Promise.all([
    coverIds.length
      ? sb.from("public_media").select("*").in("id", coverIds)
      : Promise.resolve({ data: [] as MediaRow[] }),
    // Kapağı işaretlenmemiş haberler: ilk medyayı çek. Video da
    // olabilir — posteri kapak olarak kullanılır.
    missing.length
      ? sb.from("public_media").select("*").in("article_id", missing).order("sort_order")
      : Promise.resolve({ data: [] as MediaRow[] }),
    sb.from("public_article_stats").select("*").in("article_id", ids),
  ]);

  const media = [
    ...((coverRes.data as MediaRow[]) ?? []),
    ...((fallbackRes.data as MediaRow[]) ?? []),
  ];
  const stats = statsRes.data;

  // AI özeti yalnızca istendiğinde çekilir (ana sayfa akışı).
  // Her listeye eklemek gereksiz bir sorgu turu olurdu.
  let aiMap = new Map<string, ArticleAi>();
  if (opts.withAi) {
    const { data: ai } = await sb
      .from("article_ai")
      .select("article_id, ozet, onem_puani, cocuk_guvenli")
      .in("article_id", ids);
    aiMap = new Map(((ai as ArticleAi[]) ?? []).map((x) => [x.article_id, x]));
  }

  const byArticle = new Map<string, MediaRow[]>();
  for (const m of media) {
    const list = byArticle.get(m.article_id) ?? [];
    list.push(m);
    byArticle.set(m.article_id, list);
  }
  const statMap = new Map(
    ((stats as ArticleStats[]) ?? []).map((s) => [s.article_id, s]),
  );

  return imzaEkle(rows.map((r) =>
    assemble(
      r,
      byArticle.get(r.id) ?? [],
      aiMap.get(r.id) ?? null,
      statMap.get(r.id) ?? null,
      null,
      TEMEL_DIL,
    ),
  ));
}

/* KÜNYE GÖRSELİ (43): kurallar ve gerekçe `lib/imza.ts`te; burada yalnız veri çekimi */
const getImzaKaynaklari = cache(async (): Promise<ImzaKaynagi[]> => {
  return safe(async () => {
    const { data } = await createPublicClient()
      .from("public_sources")
      .select("id, slug, logo_key, logo_dark_key, is_agency")
      .order("slug");
    return (data as ImzaKaynagi[] | null) ?? [];
  }, []);
});

async function imzaEkle(list: Article[]): Promise<Article[]> {
  if (list.length === 0) return list;
  const [kaynaklar, ayar] = await Promise.all([getImzaKaynaklari(), getSiteSettings().catch(() => null)]);
  const kimlikle = new Map(kaynaklar.map((k) => [k.id, k]));
  const kurum = kurumGorseli(kaynaklar, ayar);
  return list.map((a) => ({ ...a, imza: imzaCoz(a, kimlikle, kurum) }));
}

/**
 * Akış kartları için AI özetlerini iliştirir.
 *
 * Tek sorgu, yalnızca listelenen haberlerin id'leriyle (12 UUID ≈
 * 450 karakter — URL sınırına yakın bile değil). Liste sorgusuna
 * join etmek yerine ayrı çekiliyor çünkü AI özeti sadece "Sana
 * Özel" bölümünde gösteriliyor; diğer listeler bu turu ödemesin.
 */
async function attachAi(list: Article[]): Promise<Article[]> {
  if (list.length === 0) return list;
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb
      .from("article_ai")
      .select("article_id, ozet, onem_puani, cocuk_guvenli")
      .in("article_id", list.map((a) => a.id));

    const map = new Map(
      ((data as ArticleAi[]) ?? []).map((x) => [x.article_id, x]),
    );
    return list.map((a) => ({ ...a, ai: map.get(a.id) ?? null }));
  }, list);
}

/** Listelerde çeviri: sadece başlık ve özet çekilir, gövde gerekmez */
async function localizeList(list: Article[], locale: Locale): Promise<Article[]> {
  if (locale === TEMEL_DIL || list.length === 0) return list;
  const sb = createPublicClient();
  const { data } = await sb
    .from("article_translations")
    .select("article_id, locale, baslik, ozet, slug, status")
    .eq("locale", locale)
    .eq("status", "ok")
    .in("article_id", list.map((a) => a.id));

  const map = new Map(
    ((data as Translation[]) ?? []).map((t) => [t.article_id, t]),
  );
  return list.map((a) => {
    const tr = map.get(a.id);
    if (!tr?.baslik) return a;
    return {
      ...a,
      title: tr.baslik,
      summary: tr.ozet ?? a.summary,
      shownLocale: locale,
      translated: true,
    };
  });
}

/**
 * 58: metindeki haber kartları — yalnız YAYINDAKİ haberler (görünüm süzer); bulunmayan kart çizilmez.
 *   En çok 30 kimlik (sunucu da gövdede en çok 30 kart kabul eder).
 */
export const getHaberKartlari = cache(async (ids: string[], locale: Locale = TEMEL_DIL): Promise<Article[]> => {
  const temiz = [...new Set(ids.filter(kimlikGecerli))].slice(0, 30);
  if (temiz.length === 0 || !configured()) return [];
  return safe(async () => {
    const sb = createPublicClient();
    const { data, error } = await sb.from("public_articles").select(LIST_COLS).in("id", temiz);
    if (error) { sorguHatasi("haber kartları", error); return []; }
    return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
  }, []);
});

// ============================================================
//  TEK HABER
// ============================================================
/**
 * Haberin ÇEVİRİSİ HAZIR dilleri (Türkçe her zaman dahil).
 * hreflang ve kanonik karar bunu kullanıyor (yama 276 · O16): çevirisi
 * olmayan dildeki sayfa Türkçe metin gösteriyor; arama motoruna o
 * dilde ayrı bir sayfa diye sunulmamalı.
 */
export const getArticleLocales = cache(async (articleId: string): Promise<Locale[]> => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb
      .from("article_translations")
      .select("locale")
      .eq("article_id", articleId)
      .eq("status", "ok");
    const hazir = new Set(((data as { locale: string }[]) ?? []).map((r) => r.locale));
    /* yama 314: yayındaki diller; haberin kendi dili (Türkçe, yayında değilse varsayılan) her zaman */
    const temel = icerikDili();
    return dilKodlari().filter((d) => d === temel || hazir.has(d));
  }, [icerikDili()]);
});

export const getArticleBySlug = cache(
  async (slug: string, locale: Locale): Promise<Article | null> => {
    return safe(async () => {
    const sb = createPublicClient();

    // Çeviri slug'ıyla da bulunabilmeli: /en/news/{ingilizce-slug}
    let { data: row } = await sb
      .from("public_articles")
      .select(ART_COLS)
      .eq("slug", slug)
      .maybeSingle();

    if (!row && locale !== TEMEL_DIL) {
      const { data: tr } = await sb
        .from("article_translations")
        .select("article_id")
        .eq("slug", slug)
        .eq("locale", locale)
        .maybeSingle();
      if (tr) {
        const res = await sb
          .from("public_articles")
          .select(ART_COLS)
          .eq("id", (tr as { article_id: string }).article_id)
          .maybeSingle();
        row = res.data;
      }
    }
    if (!row) return null;

    const a = row as ArticleRow;
    const [{ data: media }, { data: ai }, { data: stats }, { data: tr }] =
      await Promise.all([
        sb.from("public_media").select("*").eq("article_id", a.id),
        /* yama 277: okur yalnız bu dört sütunu okuyabiliyor; `*` izin hatası verir */
        sb.from("article_ai").select("article_id, ozet, onem_puani, cocuk_guvenli").eq("article_id", a.id).maybeSingle(),
        sb.from("public_article_stats").select("*").eq("article_id", a.id).maybeSingle(),
        locale === TEMEL_DIL
          ? Promise.resolve({ data: null })
          : sb
              .from("article_translations")
              .select("*")
              .eq("article_id", a.id)
              .eq("locale", locale)
              .maybeSingle(),
      ]);

    const [tam] = await imzaEkle([assemble(
      a,
      (media as MediaRow[]) ?? [],
      (ai as ArticleAi) ?? null,
      (stats as ArticleStats) ?? null,
      (tr as Translation) ?? null,
      locale,
    )]);
    return tam;
      }, null);
  },
);

// ============================================================
//  LİSTELER
// ============================================================
export const getLatest = cache(
  async (limit = 12, locale: Locale = TEMEL_DIL, offset = 0, withAi = false) => {
    return safe(async () => {
    const sb = createPublicClient();
    const { data, error } = await akisSirasi(sb
      .from("public_articles")
      .select(LIST_COLS)
      .or(KAPAKLI))
      .range(offset, offset + limit - 1);
    sorguHatasi("getLatest", error);
    let rows = (data as unknown as ArticleRow[]) ?? [];
    if (!error && rows.length < limit) {
      const { data: ek, error: ekHata } = await akisSirasi(sb
        .from("public_articles")
        .select(LIST_COLS))
        .range(offset, offset + limit - 1);
      sorguHatasi("getLatest (kapaksız)", ekHata);
      rows = kapaksizlaTamamla(rows, ek as unknown as ArticleRow[] | null, limit);
    }
    return localizeList(
      await attachCovers(rows, { withAi }),
      locale,
    );
      }, []);
  },
);

export const getBreaking = cache(async (limit = 5, locale: Locale = TEMEL_DIL) => {
    return safe(async () => {
  const sb = createPublicClient();
  const { data } = await sb
    .from("public_articles")
    .select(ART_COLS)
    .eq("son_dakika", true)
    .order("published_at", { ascending: false })
    .limit(limit);
  return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
    }, []);
  });

/**
 * MANŞET — ana sayfanın üst sırası. Kimlikler ve sıra veritabanından (`akis_ust`, yama 356): vitrine sabitlenenler
 * (yaşına bakılmaz), son dakika, önem puanı eşiği geçen haberler (istenirse kurum haberi önce). Eşik, süre ve adet
 * panelde (Vitrin › Akış sırası); iOS ve Android aynı ucu okur, üç yerde aynı sıra çıkar. Kalan yer akıştan dolar.
 * 74 öncesindeki iki hata burada da geçerli olmasın: sabitler her zaman başta ve her dal okurun diline çevrilir.
 */
export const getHero = cache(async (limit = 5, locale: Locale = TEMEL_DIL) => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data: sira, error: siraHata } = await sb.rpc("akis_ust", { p_limit: Math.min(limit, 30), p_cocuk: false });
    sorguHatasi("akis_ust", siraHata);
    const ids = (Array.isArray(sira) ? (sira as unknown[]) : []).filter((x): x is string => typeof x === "string");
    const ust = await vitrinHaberleri(ids.slice(0, limit), locale);
    if (ust.length >= limit) return ust.slice(0, limit);
    const gorulen = new Set(ust.map((a) => a.id));
    const akis = await getLatest(limit + ids.length, locale);
    return [...ust, ...akis.filter((a) => !gorulen.has(a.id))].slice(0, limit);
  }, []);
});

/** En çok okunanlar — sıra `en_cok_okunanlar` ucundan (yama 276) */
export const getMostRead = cache(async (limit = 5, locale: Locale = TEMEL_DIL) => {
    return safe(async () => {
  const sb = createPublicClient();
  /*
   * ⚠ SAYI DEĞİL, SIRA (yama 276 · bölüm 14).
   *   Okunma sayıları okura kapalı; sıralı kimlik listesi
   *   `en_cok_okunanlar`dan geliyor (son 24 saat, eşitlikte toplam;
   *   son 30 günün haberleri). Uç yoksa (eski veritabanı) en yeniler.
   */
  const { data: sira, error: siraHata } = await sb.rpc("en_cok_okunanlar", { p_limit: limit });
  const ids = siraHata ? [] : ((sira as string[] | null) ?? []).filter((x) => typeof x === "string");
  if (!ids.length) return getLatest(limit, locale);

  const { data } = await sb.from("public_articles").select(ART_COLS).in("id", ids);
  const rows = (data as unknown as ArticleRow[]) ?? [];
  const order = new Map(ids.map((id, i) => [id, i]));
  rows.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  return localizeList(await attachCovers(rows), locale);
    }, []);
  });

export const getByCategory = cache(
  async (slug: string, limit = 12, locale: Locale = TEMEL_DIL, offset = 0) => {
    return safe(async () => {
      const sb = createPublicClient();

      /**
       * TEK SORGU. Eskiden önce `article_categories`'den yüzlerce
       * id çekilip `.in("id", [600 uuid])` yapılıyordu; bu ~22 KB
       * URL üretiyor ve PostgREST 414 ile reddediyordu — kategori
       * blokları bu yüzden boş kalıyordu.
       *
       * `category_slugs` dizisi konu VE kapsamı birlikte tuttuğu
       * için "Ulusal Haber" gibi kapsam sayfaları da doğru çalışır.
       */
      const { data, error } = await akisSirasi(sb
        .from("public_articles")
        .select(LIST_COLS)
        .contains("category_slugs", [slug])
        .or(KAPAKLI))
        .range(offset, offset + limit - 1);
      sorguHatasi(`getByCategory ${slug}`, error);

      return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
    }, []);
  },
);

export const getByCity = cache(
  async (slug: string, limit = 12, locale: Locale = TEMEL_DIL, offset = 0) => {
    return safe(async () => {
    const sb = createPublicClient();
    const { data } = await akisSirasi(sb
      .from("public_articles")
      .select(LIST_COLS)
      .eq("city_slug", slug)
      .or(KAPAKLI))
      .range(offset, offset + limit - 1);
    return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
      }, []);
  },
);

/* ══════════════════════════════════════════════════════════════
   74 · KATEGORİ VE ŞEHİR VİTRİNİ

   Panelde kategori ya da şehir için seçilen haberler (en çok 10, sıralı, süreli) o kategorinin ve şehrin
   listesinin BAŞINDA. Liste: vitrin + (kronolojik liste − vitrin). Sayfalama bu birleşik listeye göre:
   ilk sayfadan sonra istenen dilim vitrin sayısı kadar geriden ve vitrin dışlanarak çekilir — hiçbir haber
   atlanmaz ya da tekrarlanmaz. Vitrin ucu yoksa (eski veritabanı) liste eskisi gibi.
   ══════════════════════════════════════════════════════════════ */
export type VitrinKapsami = "kategori" | "sehir";

/** Vitrinin sıralı haber kimlikleri (yalnız yayındakiler; süresi dolan ve kapsam dışına çıkan yok) */
export const getVitrinKimlikleri = cache(async (kapsam: VitrinKapsami, hedef: string): Promise<string[]> => {
  return safe(async () => {
    if (!hedef) return [];
    const sb = createPublicClient();
    const { data, error } = await sb.rpc("vitrin_kimlikleri", { p_kapsam: kapsam, p_hedef: hedef, p_limit: 10 });
    if (error) {
      /* uç yoksa (veritabanı güncellenmemiş) vitrin yok sayılır; başka hata günlüğe */
      if (error.code !== "PGRST202") sorguHatasi(`vitrin ${kapsam}`, error);
      return [];
    }
    return Array.isArray(data) ? (data as unknown[]).filter((x): x is string => typeof x === "string") : [];
  }, []);
});

/** Vitrin haberleri, vitrin sırasıyla */
async function vitrinHaberleri(ids: string[], locale: Locale): Promise<Article[]> {
  if (!ids.length) return [];
  const sb = createPublicClient();
  const { data, error } = await sb.from("public_articles").select(LIST_COLS).in("id", ids);
  sorguHatasi("vitrin haberleri", error);
  const sira = new Map(ids.map((id, i) => [id, i]));
  const rows = ((data as unknown as ArticleRow[]) ?? []).slice().sort((x, y) => (sira.get(x.id) ?? 99) - (sira.get(y.id) ?? 99));
  return localizeList(await attachCovers(rows), locale);
}

type KronolojikSuzgec = { tur: "kategori"; slug: string } | { tur: "sehir"; slug: string } | { tur: "konum"; id: string };

/** Liste dilimi (akış sırası); vitrindeki kimlikler dışarıda */
async function kronolojikDilim(s: KronolojikSuzgec, haric: string[], from: number, adet: number, locale: Locale): Promise<Article[]> {
  if (adet <= 0) return [];
  const sb = createPublicClient();
  let q = sb.from("public_articles").select(LIST_COLS);
  if (s.tur === "kategori") q = q.contains("category_slugs", [s.slug]).or(KAPAKLI);
  else if (s.tur === "sehir") q = q.eq("city_slug", s.slug).or(KAPAKLI);
  else q = q.contains("konum_idleri", [s.id]);
  if (haric.length) q = q.not("id", "in", `(${haric.join(",")})`);
  const { data, error } = await akisSirasi(q).range(from, from + adet - 1);
  sorguHatasi(`vitrinli liste ${s.tur}`, error);
  return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
}

/** Birleşik listenin [offset, offset+limit) dilimi: vitrin önde, sonra kronolojik (vitrin hariç) */
async function vitrinliDilim(s: KronolojikSuzgec, kapsam: VitrinKapsami, hedef: string, limit: number, locale: Locale, offset: number): Promise<Article[]> {
  const ids = await getVitrinKimlikleri(kapsam, hedef);
  if (!ids.length) return kronolojikDilim(s, [], offset, limit, locale);
  if (offset >= ids.length) return kronolojikDilim(s, ids, offset - ids.length, limit, locale);
  const onde = ids.slice(offset, offset + limit);
  const [vitrin, devam] = await Promise.all([
    vitrinHaberleri(onde, locale),
    kronolojikDilim(s, ids, 0, limit - onde.length, locale),
  ]);
  return [...vitrin, ...devam];
}

/** Kategori sayfası ve akışı: kategori vitrini başta */
export const getByCategoryVitrinli = cache(
  async (slug: string, limit = 12, locale: Locale = TEMEL_DIL, offset = 0) =>
    safe(() => vitrinliDilim({ tur: "kategori", slug }, "kategori", slug, limit, locale, offset), []),
);

/** Eski şehir akışı (city=slug): şehir vitrini başta */
export const getByCityVitrinli = cache(
  async (slug: string, limit = 12, locale: Locale = TEMEL_DIL, offset = 0) =>
    safe(() => vitrinliDilim({ tur: "sehir", slug }, "sehir", slug, limit, locale, offset), []),
);

/** Konum sayfası ve akışı: konum bir ilin konumuysa o ilin vitrini başta (ilçe ve ülke sayfasında vitrin yok) */
export const getByKonumVitrinli = cache(
  async (konumId: string, limit = 12, locale: Locale = TEMEL_DIL, offset = 0) =>
    safe(() => vitrinliDilim({ tur: "konum", id: konumId }, "sehir", konumId, limit, locale, offset), []),
);

/**
 * Ana sayfanın kategori ve şehir sıraları için: vitrin haberleri (tekrar engelinden muaf, sırada en başta).
 * Kimlik yoksa boş.
 */
export const getVitrin = cache(async (kapsam: VitrinKapsami, hedef: string, locale: Locale = TEMEL_DIL): Promise<Article[]> =>
  safe(async () => vitrinHaberleri(await getVitrinKimlikleri(kapsam, hedef), locale), []));

/** Video haberler: video medyası olan haberler */
export const getVideoArticles = cache(
  async (limit = 8, locale: Locale = TEMEL_DIL) => {
    return safe(async () => {
      // `has_video` bayrağı: video id listesi taşımaya gerek yok.
      const sb = createPublicClient();
      const { data } = await akisSirasi(sb
        .from("public_articles")
        .select(LIST_COLS)
        .eq("has_video", true)
        // Posteri üretilmemiş video kapaksız kalır; onu göstermeyiz
        .or(KAPAKLI))
        .limit(limit);
      return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
    }, []);
  },
);

export const getRelated = cache(
  async (article: Article, limit = 4, locale: Locale = TEMEL_DIL) => {
    return safe(async () => {
    const sb = createPublicClient();
    let rows: ArticleRow[] = [];

    if (article.category_slug) {
      const { data } = await sb
        .from("public_articles")
        .select(LIST_COLS)
        .eq("category_slug", article.category_slug)
        .not("cover_media_id", "is", null)
        .neq("id", article.id)
        .order("published_at", { ascending: false })
        .limit(limit);
      rows = (data as unknown as ArticleRow[]) ?? [];
    }
    if (rows.length < limit && article.city_slug) {
      const { data } = await sb
        .from("public_articles")
        .select(LIST_COLS)
        .eq("city_slug", article.city_slug)
        .not("cover_media_id", "is", null)
        .neq("id", article.id)
        .order("published_at", { ascending: false })
        .limit(limit);
      const seen = new Set(rows.map((r) => r.id));
      for (const r of (data as unknown as ArticleRow[]) ?? []) {
        if (rows.length >= limit) break;
        if (!seen.has(r.id)) rows.push(r);
      }
    }
    return localizeList(await attachCovers(rows.slice(0, limit)), locale);
      }, []);
  },
);

/**
 * Arama — 78: uygulamalarla aynı uç (`haber_ara`): bütün sözcükler geçer, sıraları ve I/ı fark etmez, yarım sözcük tutar;
 * başlıkta geçen önce. Uç yoksa (eski veritabanı) Postgres tam metin araması (search_tsv, Türkçe sözlük).
 */
export const searchArticles = cache(
  async (q: string, limit = 20, locale: Locale = TEMEL_DIL) => {
    return safe(async () => {
    const term = q.trim();
    if (term.length < 2) return [];
    const sb = createPublicClient();
    const { data: kimlikler, error: araHatasi } = await sb.rpc("haber_ara", { p_sorgu: term.slice(0, 80), p_limit: Math.min(limit, 50) });
    if (!araHatasi && Array.isArray(kimlikler)) {
      if (!kimlikler.length) return [];
      const { data: gelen } = await sb.from("public_articles").select(LIST_COLS).in("id", kimlikler as string[]);
      const sira = new Map((kimlikler as string[]).map((id, i) => [id, i]));
      const satirlar = ((gelen as unknown as ArticleRow[]) ?? []).sort((a, b) => (sira.get(a.id) ?? 0) - (sira.get(b.id) ?? 0));
      return localizeList(await attachCovers(satirlar), locale);
    }
    const { data } = await sb
      .from("public_articles")
      .select(LIST_COLS)
      .textSearch("search_tsv", term, { type: "websearch", config: "turkish" })
      .order("published_at", { ascending: false })
      .limit(limit);

    let rows = (data as unknown as ArticleRow[]) ?? [];
    if (!rows.length) {
      // Tam metin tutmadıysa başlıkta parça arama (trigram index var)
      const { data: like } = await sb
        .from("public_articles")
        .select(LIST_COLS)
        .ilike("title", `%${term}%`)
        .order("published_at", { ascending: false })
        .limit(limit);
      rows = (like as unknown as ArticleRow[]) ?? [];
    }
    return localizeList(await attachCovers(rows), locale);
      }, []);
  },
);

// ============================================================
//  TAKSONOMİ
// ============================================================
export const getCategories = cache(async (): Promise<CategoryRow[]> => {
    return safe(async () => {
  const sb = createPublicClient();
  const { data } = await sb
    .from("categories")
    .select("*")
    .eq("is_active", true)
    .order("sort_order");
  return (data as CategoryRow[]) ?? [];
    }, []);
  });

export const getCategory = cache(async (slug: string) => {
    return safe(async () => {
  const sb = createPublicClient();
  const { data } = await sb.from("categories").select("*").eq("slug", slug).maybeSingle();
  return (data as CategoryRow) ?? null;
    }, null);
  });

export const getCity = cache(async (slug: string) => {
    return safe(async () => {
  const sb = createPublicClient();
  const { data } = await sb.from("cities").select("*").eq("slug", slug).maybeSingle();
  return (data as CityRow) ?? null;
    }, null);
  });

/** Header şehir şeridi: en çok haberi olan iller */
export const getTopCities = cache(async (limit = 12): Promise<CityRow[]> => {
    return safe(async () => {
  const sb = createPublicClient();
  /*
   * ⚠ `city_stats` DEĞİL (yama 276 · O1). O görünüm anon'a kapalı;
   *   hata `safe()` içinde yutuluyor, şerit oturumsuz her okurda boş
   *   kalıyor ve her sayfa çiziminde bir 401 düşüyordu (475 sayfalık
   *   taramada 487 başarısız istek). `public_sehir_seridi` anon'a açık,
   *   yalnız yayındaki haberi sayıyor ve il başına dizinden okuyor.
   */
  const { data } = await sb
    .from("public_sehir_seridi")
    .select("id, slug, name, plate_code, region, is_domestic, yayinda, konum_yol")
    /*
     * ⚠ YALNIZCA 81 İL.
     * Yurt dışı şehirler listeyi uzatıyor ve okur kendi ilini
     * bulmak için fazladan kaydırıyordu.
     */
    .eq("is_domestic", true)
    .order("yayinda", { ascending: false })
    .limit(limit);
  return ((data as (CityRow & { yayinda: number })[]) ?? []).filter((c) => c.slug);
    }, []);
  });

export const getPage = cache(async (slug: string) => {
    return safe(async () => {
  const sb = createPublicClient();
  const { data } = await sb
    .from("pages")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  return data as {
    slug: string;
    title: Record<string, string>;
    body: Record<string, string>;
    seo_description: Record<string, string>;
  } | null;
    }, null);
  });

export const getComments = cache(async (articleId: string) => {
    return safe(async () => {
  /*
   * ⚠ OTURUMLU İSTEMCİ ŞART.
   *
   * `createPublicClient()` çerez okumuyor; `auth.uid()`
   * veritabanında null kalıyor. `public_comments` görünümü
   * "kendi bekleyen yorumum" kuralını `auth.uid()` ile
   * uyguluyor — oturum gitmeyince okur kendi bekleyen
   * yorumunu göremiyordu.
   */
  const sb = await createAuthedClient();
  const { data } = await sb
    .from("public_comments")
    .select("*")
    .eq("article_id", articleId)
    .order("created_at", { ascending: true })
    .limit(200);
  return data ?? [];
    }, []);
  });


/**
 * 30r — ŞEHİR SAYFASI KONUM SAYFASINA TAŞINDI (tek yapı).
 * Eski şehir adresinin (/bursa, /sehir) gideceği konum: `{ konum_yol }`; şehir yoksa null (404).
 * Konumu olmayan eski satır ("Diğer") → `{ konum_yol: null }` → konum dizinine.
 */
export const getCityKonumYolu = cache(async (slug: string): Promise<{ konum_yol: string | null } | null> => {
  if (!configured() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb
      .from("public_sehir_seridi")
      .select("slug, konum_yol")
      .eq("slug", slug)
      .maybeSingle();
    const satir = data as { slug: string; konum_yol: string | null } | null;
    return satir ? { konum_yol: satir.konum_yol ?? null } : null;
  }, null);
});


/**
 * Ana sayfa "Sana Özel" akışı.
 * Kartlarda AI özeti gösterildiği için liste AI ile zenginleştirilir.
 */
export const getFeed = cache(
  async (limit = 12, locale: Locale = TEMEL_DIL, offset = 0) => {
    const list = await getLatest(limit, locale, offset);
    return attachAi(list);
  },
);


/** Şehir seçici: 81 il + yurt dışı, plaka sırasıyla */
/*
 * 50: bayrak dosyaları — şehir seçicide ülke kartı. Önce yerin kendi bayrağı
 * (`public/assets/flags/<slug>.svg`; ör. KKTC: ISO kodu CY olsa da kendi bayrağı),
 * yoksa ülke kodununki (`<iso>.svg`); ikisi de yoksa genel bayrak simgesi.
 * Klasör süreç başına bir kez okunuyor.
 */
let bayrakKumesi: Set<string> | null = null;
function bayraklar(): Set<string> {
  if (bayrakKumesi) return bayrakKumesi;
  try {
    bayrakKumesi = new Set(
      fs.readdirSync(path.join(process.cwd(), "public", "assets", "flags"))
        .filter((f) => /^[a-z0-9-]{2,40}\.svg$/.test(f))
        .map((f) => f.slice(0, -4)),
    );
  } catch {
    bayrakKumesi = new Set();
  }
  return bayrakKumesi;
}

/** 51: bayrak dosyası varsa adı (`<kod>.svg` → kod), yoksa null — konum dizininde yuvarlak bayrak */
export function bayrakDosyasi(...adaylar: (string | null | undefined)[]): string | null {
  const b = bayraklar();
  for (const a of adaylar) {
    const k = (a ?? "").toLowerCase();
    if (k && b.has(k)) return k;
  }
  return null;
}

export const getCityOptions = cache(async () => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb
      .from("cities")
      .select("slug, name, plate_code, is_domestic, country_code")
      .eq("is_active", true)
      .order("plate_code", { nullsFirst: false });

    type Satir = { slug: string; name: string; plate_code: number | null; is_domestic: boolean; country_code: string | null };
    const satirlar = (data as Satir[]) ?? [];
    const iller = satirlar.filter((c) => c.is_domestic);
    /* 50: ülkeler adına göre (Türkçe sıra) — seçicide en altta bayraklı kartlar */
    const ulkeler = satirlar.filter((c) => !c.is_domestic)
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
    const b = bayraklar();
    return [...iller, ...ulkeler].map((c) => {
      const ulke = (c.country_code ?? "").toLowerCase();
      const bayrak = c.is_domestic ? null
        : b.has(c.slug) ? c.slug
        : /^[a-z]{2}$/.test(ulke) && b.has(ulke) ? ulke
        : null;
      return {
        slug: c.slug, name: c.name, plate: c.plate_code,
        yurtdisi: !c.is_domestic,
        ulke: c.is_domestic ? null : ulke || null,
        bayrak,
      };
    });
  }, []);
});


/**
 * 50: okur bu haberi beğenmiş mi — sayfayla birlikte (kaydetme ile aynı yol).
 * Beğeni düğmesi önce "beğenilmedi" çizip tarayıcıda soruyordu; başka cihazda
 * beğenmiş okur sayfa açılınca bir an boş kalp görüyordu.
 */
export async function isArticleLiked(articleId: string): Promise<boolean> {
  if (!configured()) return false;
  try {
    const sb = await createAuthedClient();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return false;

    const { data } = await sb
      .from("article_likes")
      .select("article_id")
      .eq("article_id", articleId)
      .eq("user_id", auth.user.id)
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

/**
 * Kullanıcı bu haberi kaydetmiş mi?
 *
 * Oturum yoksa sorgu bile atılmaz. RLS zaten yalnızca kendi
 * satırını gösteriyor; bu kontrol boşuna istek atmamak için.
 */
export async function isArticleSaved(articleId: string): Promise<boolean> {
  if (!configured()) return false;
  try {
    const sb = await createAuthedClient();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return false;

    const { data } = await sb
      .from("saved_articles")
      .select("article_id")
      .eq("article_id", articleId)
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}


/** Editör formu: seçilebilir kategoriler (konu ekseni) */
export const getCategoryOptions = cache(async () => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb
      .from("categories")
      .select("slug, name, kind")
      .eq("is_active", true)
      .eq("kind", "topic")
      .order("sort_order");
    return ((data as { slug: string; name: string }[]) ?? [])
      .map((c) => ({ slug: c.slug, name: c.name }));
  }, []);
});

/* ══════════════════════════════════════════════════════════════
   YAZAR VE YAYINCI
   ══════════════════════════════════════════════════════════════ */

export interface YazarProfil {
  id: string; username: string; display_name: string;
  first_name: string | null; last_name: string | null;
  title: string | null; bio: string | null;
  avatar_key: string | null; cover_key: string | null;
  social_links: Record<string, string> | null;
  bas_harf: string; haber_sayisi: number;
}

export interface YayinciProfil {
  id: string; slug: string; name: string; short_name: string;
  logo_key: string | null; logo_dark_key: string | null;
  cover_key: string | null; website: string | null;
  description: string | null;
  social_links: Record<string, string> | null;
  is_agency: boolean; haber_sayisi: number;
}

export const getYazar = cache(async (username: string) => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb
      .from("public_authors").select("*")
      .eq("username", username).maybeSingle();
    return (data as unknown as YazarProfil) ?? null;
  }, null);
});

export const getYayinci = cache(async (slug: string) => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb
      .from("public_sources").select("*")
      .eq("slug", slug).maybeSingle();
    return (data as unknown as YayinciProfil) ?? null;
  }, null);
});

export const getYazarHaberleri = cache(
  async (authorId: string, limit = 24, locale: Locale = TEMEL_DIL, offset = 0) => {
    return safe(async () => {
      const sb = createPublicClient();
      const { data } = await sb
        .from("public_articles").select(LIST_COLS)
        .eq("author_id", authorId)
        .order("published_at", { ascending: false })
        .range(offset, offset + limit - 1);
      return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
    }, []);
  },
);

export const getYayinciHaberleri = cache(
  async (sourceId: string, limit = 24, locale: Locale = TEMEL_DIL, offset = 0) => {
    return safe(async () => {
      const sb = createPublicClient();
      const { data } = await sb
        .from("public_articles").select(LIST_COLS)
        .eq("source_id", sourceId)
        .order("published_at", { ascending: false })
        .range(offset, offset + limit - 1);
      return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
    }, []);
  },
);

/**
 * Haberlerin çocuk güvenliği durumu.
 *
 * ⚠ AYRI SORGU. `public_articles` görünümüne alan eklemek
 * riskli — o görünüm 33 kolonuyla kırılgan (bkz. yama-41) ve
 * bir kolon kaybı ana sayfayı komple boşaltıyor. Bunun yerine
 * liste geldikten sonra tek çağrıda toplanıyor.
 *
 * Dönen harita: { articleId: true | false }. Haritada OLMAYAN
 * haber henüz değerlendirilmemiş demek — çocuk modunda örtülür
 * (izin listesi, `CocukModu.ortulmeli`).
 */
export const getCocukGuvenlik = cache(async (ids: string[]) => {
  if (ids.length === 0) return {};
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb.rpc("cocuk_guvenlik", { p_ids: ids });
    const harita: Record<string, boolean> = {};
    for (const r of (data ?? []) as { article_id: string; guvenli: boolean | null }[]) {
      if (r.guvenli !== null) harita[r.article_id] = r.guvenli;
    }
    return harita;
  }, {} as Record<string, boolean>);
});

/**
 * Kategori adlarının çevirileri.
 *
 * ⚠ AYRI ÇAĞRI, GÖRÜNÜME EKLENMEDİ.
 * `public_articles` tanımına alan eklemek denendi ve görünümü
 * bozdu (içindeki alt sorgular yüzünden). O görünüm 40
 * kolonuyla kırılgan; bir kolon kaybı ana sayfayı komple
 * boşaltıyor.
 *
 * Kategori sayısı ~20, veri birkaç KB. `cache()` sayesinde
 * istek başına bir kez çekiliyor.
 */
/** 51: Künye sayfasındaki ekip — panelde "Künyede görünür" işaretli ekip üyeleri ve yazarlar (yalnız ad, unvan, fotoğraf) */
/**
 * 55 · KÜNYE LİSTESİ (Ayarlar › Kurum ve künye): panelde sıralanan satırlar — elle yazılan ad ve görev ya da
 * seçilen hesap (yazar sayfası varsa `yazar` kullanıcı adı; bağlantı ondan). İmtiyaz sahibi listede değil, ayrı.
 *
 * ⚠ `null` = OKUNAMADI (işlev yok: veritabanı henüz 55'e geçmemiş). Sayfa o zaman eski künye alanlarına düşer;
 *   boş dizi = listede satır yok.
 */
export interface KunyeSatiri { ad: string; gorev: string; gorsel: string | null; yazar: string | null }
export const getKunyeListesi = cache(async (): Promise<KunyeSatiri[] | null> => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data, error } = await sb.rpc("kunye_listesi");
    if (error) return null;
    return Array.isArray(data)
      ? (data as Record<string, unknown>[])
          .filter((x) => typeof x.ad === "string" && x.ad.trim() && typeof x.gorev === "string" && x.gorev.trim())
          .map((x) => ({
            ad: String(x.ad).trim(),
            gorev: String(x.gorev).trim(),
            gorsel: typeof x.gorsel === "string" && x.gorsel ? x.gorsel : null,
            yazar: typeof x.yazar === "string" && x.yazar ? x.yazar : null,
          }))
      : [];
  }, null);
});

/**
 * 60 · KÜNYEDEKİ YAZARLAR: "Yazarlarımız" sayfasıyla aynı kaynak (`yazarlar_listesi`: panelde yazarlar sayfasında
 * gösterilen, etkin yazar/editör/yönetici hesapları; yalnız herkese açık alanlar, e-posta yok). Çok yazan üstte.
 * Okunamazsa boş dizi: künyenin geri kalanı yine açılır.
 */
export interface YazarOzeti { kullanici: string; ad: string; gorsel: string | null; unvan: string | null; haber: number }
export const getYazarListesi = cache(async (): Promise<YazarOzeti[]> => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data, error } = await sb.rpc("yazarlar_listesi");
    if (error || !Array.isArray(data)) return [];
    return (data as Record<string, unknown>[])
      .filter((x) => typeof x.username === "string" && x.username.trim())
      .map((x) => ({
        kullanici: String(x.username).trim(),
        ad: (typeof x.display_name === "string" && x.display_name.trim() ? x.display_name : String(x.username)).trim(),
        gorsel: typeof x.avatar_key === "string" && x.avatar_key ? x.avatar_key : null,
        unvan: typeof x.title === "string" && x.title.trim() ? x.title.trim() : null,
        haber: typeof x.haber_sayisi === "number" ? x.haber_sayisi : Number(x.haber_sayisi) || 0,
      }));
  }, []);
});

/**
 * 55 · ESKİ HABER ADRESİ: yayınlanmış haberin adresi panelde değişince eski adres kaydediliyor (paylaşılmış
 * bağlantılar kırılmasın). Haber sayfası adresi bulamazsa buna bakar ve güncel adrese kalıcı yönlendirir.
 */
export const getHaberEskiAdres = cache(async (slug: string): Promise<{ slug: string; kategori: string | null } | null> => {
  const s = slug.trim().toLowerCase();
  if (!s || s.length > 300 || s.includes("/")) return null;
  return safe(async () => {
    const sb = createPublicClient();
    const { data, error } = await sb.rpc("haber_eski_adres", { p_slug: s });
    if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
    const o = data as Record<string, unknown>;
    if (typeof o.slug !== "string" || !o.slug || o.slug === s) return null;
    return { slug: o.slug, kategori: typeof o.kategori === "string" && o.kategori ? o.kategori : null };
  }, null);
});

export const getKategoriAdlari = cache(async () => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb.rpc("kategori_adlari");
    return (data ?? {}) as Record<string, Record<string, string>>;
  }, {} as Record<string, Record<string, string>>);
});

/**
 * Kategori adını istenen dilde ver.
 *
 * Çeviri yoksa Türkçe ada düşüyor — boş bırakmaktansa
 * anlaşılmayan bir dilde göstermek daha iyi.
 */
export function kategoriAdi(
  adlar: Record<string, Record<string, string>>,
  slug: string | null | undefined,
  locale: Locale,
  varsayilan: string | null | undefined,
): string {
  if (!slug) return varsayilan ?? "";
  const k = adlar[slug];
  return k?.[locale] || k?.tr || varsayilan || slug;
}

// ============================================================
//  KONU DOSYALARI
// ============================================================
/*
 * ┌─ İKİ ADIM, TEK SEBEP: ÇEVİRİ ⚠️ ───────────────────────────┐
 * │ `konu_sayfa` künyeyi, kişileri, medyayı ve haber listesini │
 * │ tek çağrıda veriyor — dört gidiş-dönüşten iyi. Ama haber   │
 * │ başlıklarını TÜRKÇE veriyor (`articles.title`).            │
 * │                                                              │
 * │ Site dört dilde ve başlıklar `article_translations`'tan     │
 * │ geliyor. RPC'nin başlıklarını basmak İngilizce sayfada     │
 * │ Türkçe başlık demekti — ölçüldü, kategori sayfasındakiyle  │
 * │ aynı listede iki dil yan yana görünüyordu.                  │
 * │                                                              │
 * │ Bu yüzden RPC'den YALNIZCA sıra ve kimlikler alınıyor,     │
 * │ satırlar `public_articles`tan çekilip `localizeList` ve    │
 * │ `attachCovers` geçiyor — kategori ve şehir sayfalarıyla    │
 * │ birebir aynı kart verisi.                                    │
 * │                                                              │
 * │ ⚠ RPC'NİN SIRASINI BOZMAYIN: sabitlenenler üstte, kalanı  │
 * │   tarihe göre. `.in()` sorgusu kendi sırasını döndürüyor;  │
 * │   aşağıda kimlik sırasına göre yeniden diziliyor.           │
 * └──────────────────────────────────────────────────────────────┘
 */

export interface KonuKisiOkur {
  slug: string;
  ad: string;
  unvan: string | null;
  ozet: string | null;
  foto_key: string | null;
  dogum: string | null;
  vefat: string | null;
  /** 'ana' | 'ilgili' */
  rol: string;
}

export interface KonuMedyaOkur {
  /** 74: eski veritabanında yok */
  id?: string;
  /** 74: 'gorsel' | 'video' | 'ses' (eski veritabanında yok: görsel) */
  tur?: string;
  storage_key: string;
  /** 74: görselin küçük kopyası ya da videonun kapak karesi (dosya) */
  kucuk_key?: string | null;
  mime_type: string;
  width: number | null;
  height: number | null;
  /** 74: video ve seste saniye */
  sure?: number | null;
  baslik: string | null;
  aciklama: string | null;
  /** 75: dosyanın adı ve boyutu */
  file_name?: string | null;
  bytes?: number | null;
}

/** 75: konunun belgesi (PDF, metin, Office, ZIP) — depodan indirilir; `kucuk_key` önizleme görseli (PDF'in ilk sayfası) */
export interface KonuBelgeOkur {
  id?: string;
  storage_key: string;
  kucuk_key?: string | null;
  mime_type: string;
  file_name?: string | null;
  bytes?: number | null;
  baslik: string | null;
  aciklama: string | null;
}

export interface KonuKunye {
  id: string;
  slug: string;
  ad: string;
  aciklama: string | null;
  tur: string;
  kapak_key: string | null;
  /** 74: konunun avatarı (kişinin portresi ya da olayın simgesi) */
  avatar_key?: string | null;
  seo_title: string | null;
  seo_description: string | null;
  guncellendi: string;
  /** 74 */
  haber_adet?: number;
  medya_adet?: number;
  kisiler: KonuKisiOkur[];
  medya: KonuMedyaOkur[];
  /** 75: belgeler ayrı dizide (eski veritabanında yok) */
  belgeler?: KonuBelgeOkur[];
  belge_adet?: number;
}

export interface KonuSayfaVeri {
  konu: KonuKunye;
  /** Yalnızca sıra ve kimlik için; kartlar `getKonuHaberleri`den */
  haberler: { id: string }[];
  toplam: number;
  limit: number;
  offset: number;
}

export const getKonu = cache(
  async (slug: string, limit = 20, offset = 0): Promise<KonuSayfaVeri | null> => {
    return safe(async () => {
      const sb = createPublicClient();
      const { data } = await sb.rpc("konu_sayfa", {
        p_slug: slug, p_limit: limit, p_offset: offset,
      });
      const o = data as KonuSayfaVeri | null;
      /*
       * ⚠ BOŞ NESNE "YOK" DEMEK.
       *   RPC taslak, arşiv ve silinmiş konu için `{}` döndürüyor;
       *   `konu.id` denetimi üçünü birden yakalıyor.
       */
      return o?.konu?.id ? o : null;
    }, null);
  },
);

/** Konuya bağlı haberlerin kart verisi — RPC'den gelen sırayla */
export const getKonuHaberleri = cache(
  async (ids: string[], locale: Locale = TEMEL_DIL): Promise<Article[]> => {
    if (ids.length === 0) return [];
    return safe(async () => {
      const sb = createPublicClient();
      const { data } = await sb
        .from("public_articles").select(LIST_COLS)
        .in("id", ids);
      const liste = await localizeList(
        await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
      const sira = new Map(ids.map((id, i) => [id, i]));
      return [...liste].sort(
        (a, b) => (sira.get(a.id) ?? 999) - (sira.get(b.id) ?? 999));
    }, []);
  },
);

/**
 * Haberin altındaki konu çipleri.
 *
 * ⚠ YALNIZCA YAYINDAKİ KONULAR. Taslak bir dosyanın adı haberin
 * altında belirirse, tıklayan okur boş sayfayla karşılaşır
 * (bkz. kurulum.sql → `haber_konulari`).
 */
export interface HaberKonusu {
  slug: string;
  ad: string;
  tur: string;
  haber_adet: number;
  /** 74: haber sonundaki konu kartı (eski veritabanında yok) */
  id?: string;
  aciklama?: string | null;
  kapak_key?: string | null;
  avatar_key?: string | null;
  medya_adet?: number;
}

export const getHaberKonulari = cache(
  async (articleId: string): Promise<HaberKonusu[]> => {
    return safe(async () => {
      const sb = createPublicClient();
      const { data } = await sb.rpc("haber_konulari", { p_article: articleId });
      return (data as HaberKonusu[]) ?? [];
    }, []);
  },
);

/* 32 (M-02): yayındaki haberin görünür düzeltme notu — yoksa null (eski veritabanında da null) */
export interface HaberDuzeltme { not: string; zaman: string | null }
export const getHaberDuzeltme = cache(async (articleId: string): Promise<HaberDuzeltme | null> => {
  return safe(async () => {
    const { data } = await createPublicClient().rpc("haber_duzeltme", { p_id: articleId });
    const d = data as { not?: unknown; zaman?: unknown } | null;
    if (!d || typeof d.not !== "string" || !d.not.trim()) return null;
    return { not: d.not.trim(), zaman: typeof d.zaman === "string" ? d.zaman : null };
  }, null);
});

/* ══════════════════════════════════════════════════════════════
   KONUMLAR (yama 317)

   Haberin konumları çoka çok (Finike, Almanya…) ve atalarıyla
   birlikte `public_articles.konum_idleri` dizisinde (GIN): "Antalya"
   sayfası Finike haberini de TEK sorguyla bulur — kategori sayfası
   gibi (category_slugs). Konum verisi başvuru verisi: okura açık.
   ══════════════════════════════════════════════════════════════ */
export interface KonumAtasi { id: string; ad: string; tur: string; yol: string }
export interface KonumOzeti {
  id: string; ad: string; tur: string; yol: string; ulke: string; plaka: number | null; bayrak: boolean;
  atalar: KonumAtasi[]; birincil?: boolean;
}
export interface KonumSayfasi extends KonumOzeti {
  alt_sayisi: number; bolge: string | null; alan_kodu: string | null; resmi_kod: string | null;
  /** il merkezinin koordinatı (hava durumu); ilçede yok */
  enlem: number | null; boylam: number | null;
  /** 30r: bu konumun il/ülke satırı — şehir takibi (okurun şehri, bülten aynı satır) */
  sehir_id: string | null;
  ulke_bilgisi: {
    kod: string; kod3: string; ad: string; ad_en: string; resmi_ad: string | null; baskent: string | null; kita: string | null;
    kita_kod: string | null; telefon: string[]; para: { kod: string; ad: string; sembol: string | null } | null;
    diller: { kod: string; ad: string }[];
  };
}
export interface KonumDugumu { id: string; ad: string; tur: string; yol: string; ulke: string; plaka: number | null; bayrak: boolean; alt: boolean; kita?: string | null }

const YOL = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*){0,5}$/;

export const getKonum = cache(async (yol: string): Promise<KonumSayfasi | null> => {
  if (!YOL.test(yol) || !configured()) return null;
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb.rpc("konum_getir", { p_yol: yol });
    return (data as KonumSayfasi | null) ?? null;
  }, null);
});

export const getKonumCocuklari = cache(async (ustId: string | null): Promise<KonumDugumu[]> => {
  if (!configured()) return [];
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb.rpc("konum_cocuklari", { p_ust: ustId });
    return ((data as (KonumDugumu & { etkin?: boolean })[]) ?? []).filter((k) => k.etkin !== false);
  }, []);
});

export const getHaberKonumlari = cache(async (articleId: string): Promise<KonumOzeti[]> => {
  return safe(async () => {
    const sb = createPublicClient();
    const { data } = await sb.rpc("haber_konumlari_getir", { p_haber: articleId });
    return (data as KonumOzeti[]) ?? [];
  }, []);
});

export const getByKonum = cache(
  async (konumId: string, limit = 12, locale: Locale = TEMEL_DIL, offset = 0) => {
    return safe(async () => {
      const sb = createPublicClient();
      const { data } = await sb
        .from("public_articles")
        .select(LIST_COLS)
        .contains("konum_idleri", [konumId])
        .order("published_at", { ascending: false })
        .range(offset, offset + limit - 1);
      return localizeList(await attachCovers((data as unknown as ArticleRow[]) ?? []), locale);
    }, []);
  },
);

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM DAVETİNİN TELEFONU — gerçek haber (yama 276 · bölüm 35)

   Haber sayfasında o haberin ŞEHRİNİN son 3 haberi; başka her yerde
   son dakika etiketli son 3 haber. İkisi de boşsa en yeni 3 haber.
   ⚠ Kapak şartı YOK: bildirim kartı görsel göstermiyor; kapaksız
     haber de bildirim olarak gidiyor.
   ⚠ Başlık okurun dilinde (Aşama 1: `basliklar`), yoksa Türkçe.
   ══════════════════════════════════════════════════════════════ */
export type BildirimOnizlemeOgesi = { id: string; baslik: string; zaman: string };

export const getBildirimOnizleme = cache(
  async (sehir: string | null, locale: Locale = TEMEL_DIL): Promise<BildirimOnizlemeOgesi[]> => {
    return safe(async () => {
      const sb = createPublicClient();
      const sutunlar = "id, title, basliklar, published_at";
      const cevir = (rows: { id: string; title: string; basliklar: Record<string, string> | null; published_at: string | null }[]) =>
        rows.map((r) => ({
          id: r.id,
          baslik: (locale !== TEMEL_DIL && r.basliklar?.[locale]) || r.title,
          zaman: r.published_at ?? "",
        }));
      if (sehir) {
        const { data } = await sb.from("public_articles").select(sutunlar)
          .eq("city_slug", sehir).order("published_at", { ascending: false }).limit(3);
        if (data && data.length) return cevir(data as never);
      }
      const { data: sd } = await sb.from("public_articles").select(sutunlar)
        .eq("son_dakika", true).order("published_at", { ascending: false }).limit(3);
      if (sd && sd.length) return cevir(sd as never);
      const { data: son } = await sb.from("public_articles").select(sutunlar)
        .order("published_at", { ascending: false }).limit(3);
      return cevir((son ?? []) as never);
    }, []);
  },
);
