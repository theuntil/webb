import { NextResponse, type NextRequest } from "next/server";
import { getLatest, getByCategoryVitrinli, getByCityVitrinli, getByKonumVitrinli } from "@/lib/queries";
import { assertLocale } from "@/i18n/config";
import { getSiteSettings } from "@/lib/settings";
import { pickImage, assetUrl } from "@/lib/media";
import { articleMinutes } from "@/lib/format";
import { hizSiniri, istekKimligi, asiriIstekYaniti } from "@/lib/rate-limit";

/**
 * SANA ÖZEL — SAYFALAMA
 *
 * Kaydırdıkça 10'ar haber. Tam `Article` nesnesini göndermek
 * gereksiz ağır: gövde, ham medya ve sayaçların çoğu kartta
 * kullanılmıyor. Yalnızca kartın çizdiği alanlar dönüyor.
 */
export const dynamic = "force-dynamic";

/** Bir seferde en fazla bu kadar; sonsuz kaydırmanın sonu olmalı. */
const PAGE = 12;

/*
 * ⚠ ANA SAYFA SINIRI — KATEGORİ VE ŞEHİR İÇİN DEĞİL.
 *
 * Ana sayfada akış sonsuza kadar sürmemeli: okur bir noktadan
 * sonra kategoriye ya da aramaya yönlendirilmeli. Ama kategori
 * ve şehir sayfalarında amaç TÜM arşive ulaşmak; 50'de kesmek
 * "bu kadar" deyip listeyi erken bitiriyordu.
 */
/*
 * ┌─ SON YÜKLEMEDE 3 HABER GELİYORDU ⚠️ ──────────────────────┐
 * │ Tavan 60'tı. Panelden "Akış" sayısı yüksek verilmişse    │
 * │ (örneğin 57) başlangıçta o kadar haber basılıyor ve       │
 * │ tavana 3 kalıyordu:                                        │
 * │   limit = min(12, 60 - 57) = 3                             │
 * │                                                              │
 * │ Okur her kaydırışta bir avuç haber görüyordu.              │
 * │                                                              │
 * │ Tavan yükseltildi: sayfa başına 12 kalıyor ama akış       │
 * │ erken tükenmiyor. Sonsuz değil — bir sınır olmalı, yoksa  │
 * │ eski haberlerde gezinme sayfayı şişirir.                    │
 * └──────────────────────────────────────────────────────────────┘
 */
const ANASAYFA_MAX = 300;
const LISTE_MAX = 600;

export async function GET(req: NextRequest) {
  /* yama 276: önbelleksiz uç (sonsuz kaydırma); her istek veritabanına
     gidiyor. Tavan geniş: operatör NAT'ı arkasında yüzlerce okur tek
     IP'den gelebilir; amaç yalnız kazıyıcıyı durdurmak. */
  const bekle = hizSiniri("akis", istekKimligi(req), 600, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);

  const sp = req.nextUrl.searchParams;
  const locale = assertLocale(sp.get("locale") ?? "tr");
  const offset = Math.max(0, Number(sp.get("offset") ?? 0) || 0);

  const kategoriErken = sp.get("category")?.trim() || null;
  const sehirErken = sp.get("city")?.trim() || null;
  /* yama 317: konum sayfası (kimlik; atalarıyla birlikte dizide) */
  const konumHam = sp.get("konum")?.trim() || null;
  const konum = konumHam && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(konumHam) ? konumHam : null;
  const listeMi = Boolean(kategoriErken || sehirErken || konum);
  const tavan = listeMi ? LISTE_MAX : ANASAYFA_MAX;

  if (offset >= tavan) {
    return NextResponse.json({ items: [], hasMore: false });
  }

  const s = await getSiteSettings();
  const limit = Math.min(PAGE, tavan - offset);

  /*
   * ⚠ KATEGORİ VE ŞEHİR SÜZGECİ.
   *
   * Uç yalnızca ana sayfa akışını döndürüyordu. Kategori ve
   * şehir sayfalarında aşağı kaydırınca liste bitiyor,
   * devamı gelmiyordu.
   *
   * `atla` yalnızca ana sayfada gerekli: orada ilk kartlar
   * manşette gösteriliyor ve akışın onları tekrarlamaması
   * lazım. Kategori/şehir sayfasında liste baştan başlıyor.
   */
  const kategori = kategoriErken;
  const sehir = sehirErken;

  /* 74: kategori, şehir ve il listeleri vitrin önde birleşik listeden (sayfa ile akış aynı sırada; atlama, tekrar yok) */
  const rows = kategori
    ? await getByCategoryVitrinli(kategori, limit, locale, offset)
    : sehir
      ? await getByCityVitrinli(sehir, limit, locale, offset)
      : konum
        ? await getByKonumVitrinli(konum, limit, locale, offset)
        : await getLatest(limit, locale, s.home_featured_count + offset, true);

  const items = rows.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    summary: a.summary,
    byline: a.byline,
    son_dakika: a.son_dakika,
    published_at: a.published_at,
    category_name: a.category_name,
    category_color: a.category_color,
    city_name: a.city_name,
    city_slug: a.city_slug,
    source_name: a.source_name,
    source_logo: assetUrl(a.source_logo),
    /* 43: künye görseli (ajans/kurum logosu ya da yazar fotoğrafı) — kaydırınca gelen kartlarda da */
    imza: a.imza ?? null,
    minutes: articleMinutes(a),
    comment_count: a.stats?.comment_count ?? 0,
    /*
     * ┌─ KAYDIRINCA GELEN HABERLERDE KAPAK YOKTU ⚠️ ───────────────┐
     * │ ÖLÇÜLEN SORUN: /kategori ve /sehir sayfalarında ilk sayfa  │
     * │ kapaklı geliyor, aşağı kaydırınca gelen HER haber          │
     * │ varsayılan kapağı gösteriyordu.                             │
     * │                                                               │
     * │ SEBEP: bu uca İKİ TÜKETİCİ bağlı ve iki FARKLI şekil        │
     * │ bekliyorlar:                                                  │
     * │                                                               │
     * │   ForYou      → düzleştirilmiş  a.thumb / a.card            │
     * │   SonsuzGrid  → FeatureGrid     a.cover / a.cover_url       │
     * │                  (pickImage(a.cover, "thumb", a.cover_url)) │
     * │                                                               │
     * │ Uç yalnızca DÜZLEŞTİRİLMİŞ alanları döndürüyordu; dolayısıyla│
     * │ `FeatureGrid` için `cover` da `cover_url` da tanımsızdı ve  │
     * │ `pickImage` varsayılana düşüyordu. Sunucudan gelen ilk      │
     * │ sayfa ham `Article` olduğu için orada sorun görünmüyor —    │
     * │ hata yalnızca kaydırınca ortaya çıkıyordu.                   │
     * │                                                               │
     * │ ⚠ İKİSİ BİRDEN DÖNÜYOR. Tüketicilerden birini diğerinin     │
     * │   şekline çevirmek, o bileşenin kart tasarımını da          │
     * │   değiştirme riski taşıyordu (bkz. SonsuzGrid başlığındaki  │
     * │   "TASARIM DEĞİŞMİYOR" notu). Alan eklemek hiçbir şeyi      │
     * │   bozmuyor.                                                   │
     * │                                                               │
     * │ 43: kategori ve konum sayfaları da artık ForYou kullanıyor   │
     * │   (kart/liste görünüm seçici); SonsuzGrid kaldırıldı. Ham    │
     * │   alanlar eski sürümle açık kalan sekmeler için duruyor.     │
     * └───────────────────────────────────────────────────────────────┘
     */
    cover: a.cover ?? null,
    cover_url: a.cover_url ?? null,
    thumb: pickImage(a.cover, "thumb", a.cover_url),
    card: pickImage(a.cover, "card", a.cover_url),
    color: a.cover?.dominant_color ?? null,
    ai: a.ai?.ozet ?? null,
  }));

  return NextResponse.json({
    items,
    hasMore: items.length === limit && offset + limit < tavan,
  });
}
