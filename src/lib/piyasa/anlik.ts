/**
 * ┌─ PİYASA ANLIK GÖRÜNTÜSÜ (yama 278) ───────────────────────────┐
 * │ Piyasa verisini artık işçi (haber-bot) sağlayıcılardan çekip   │
 * │ `piyasa_anlik` tablosuna yazıyor: Piyasalar, MarketCore, TCMB, │
 * │ CoinGecko — panelde öncelik sırasıyla, biri düşerse sıradaki.  │
 * │ Site buradan OKUYOR:                                          │
 * │   • sitede sağlayıcı anahtarı gerekmiyor (anon okuma, herkese  │
 * │     açık veri);                                                │
 * │   • trafik ne olursa olsun sağlayıcıya sabit sayıda istek;     │
 * │   • tek istekle bütün türler, 30 sn önbellek.                  │
 * │ Görüntü yoksa ya da fazla eskiyse site ESKİ YOLA düşüyor       │
 * │ (ortamdaki PIYASA_API_KEY ile doğrudan). Geçişte hiçbir şey   │
 * │ kırılmıyor; görüntüler akınca ortam anahtarı kaldırılabilir.  │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ BU DOSYADA "server-only" YOK: sınav (tsx) doğrudan çağırıyor.
 *   Yalnız client.ts'ten (sunucu) kullanılıyor; anahtar içermiyor.
 */
export interface AnlikSatir {
  tur: string;
  veri: unknown;
  saglayici: string;
  alindi: string;
}

/** Bundan eski görüntü kullanılmıyor (sn) — eski yola düşülüyor */
export const EN_ESKI_SN = {
  kurlar: 6 * 3600,
  madenler: 6 * 3600,
  kripto: 30 * 60,
  altinlar: 24 * 3600,
  seri: 3 * 86_400,
  /* 36: panelde seçilen MarketCore sembollerinin fiyatı */
  teklif: 30 * 60,
} as const;

export type AnlikTur = keyof typeof EN_ESKI_SN;

export interface AnlikAyar { url: string; anahtar: string }

export function anlikAyar(ortam: Record<string, string | undefined> = process.env): AnlikAyar | null {
  const url = (ortam.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anahtar = (ortam.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  return url.startsWith("http") && anahtar ? { url, anahtar } : null;
}

type NextInit = RequestInit & { next?: { revalidate?: number; tags?: string[] } };

/**
 * PostgREST'ten anlık satırlar. Hata/eksik tablo (veritabanı 29b
 * değil) → boş harita; çağıran eski yola düşer.
 */
export async function anlikOku(
  sorgu: string,
  revalidate: number,
  ayar: AnlikAyar | null,
  fetchFn: (u: string, i: NextInit) => Promise<Response> = fetch as never,
): Promise<Map<string, AnlikSatir>> {
  const harita = new Map<string, AnlikSatir>();
  if (!ayar) return harita;
  try {
    const res = await fetchFn(
      `${ayar.url}/rest/v1/piyasa_anlik?select=tur,veri,saglayici,alindi&${sorgu}`,
      {
        headers: { apikey: ayar.anahtar, Authorization: `Bearer ${ayar.anahtar}`, Accept: "application/json" },
        next: { revalidate, tags: ["piyasa-anlik"] },
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return harita;
    const d = (await res.json()) as unknown;
    if (!Array.isArray(d)) return harita;
    for (const s of d as AnlikSatir[]) {
      if (s && typeof s.tur === "string" && typeof s.alindi === "string") harita.set(s.tur, s);
    }
  } catch {
    /* ağ/zaman aşımı: eski yol */
  }
  return harita;
}

/** Görüntü taze mi; değilse null */
export function tazeVeri<T>(s: AnlikSatir | undefined, tur: AnlikTur, simdi = Date.now()): T | null {
  if (!s || s.veri == null) return null;
  const yas = (simdi - new Date(s.alindi).getTime()) / 1000;
  if (!Number.isFinite(yas) || yas < -300 || yas > EN_ESKI_SN[tur]) return null;
  return s.veri as T;
}

export interface TarihliNokta { tarih: string; deger: number }

/** Seriden son `gun` gün; birim ile bölünmüş (JPY 100 gibi) */
export function seriKes(noktalar: TarihliNokta[], gun: number, birim = 1, simdi = Date.now()): TarihliNokta[] {
  const bas = new Date(simdi - gun * 86_400_000).toISOString().slice(0, 10);
  const bolen = birim > 0 ? birim : 1;
  return noktalar
    .filter((n) => n && typeof n.tarih === "string" && n.tarih >= bas && Number.isFinite(n.deger) && n.deger > 0)
    .map((n) => ({ tarih: n.tarih, deger: n.deger / bolen }))
    .sort((a, b) => a.tarih.localeCompare(b.tarih));
}

/** Kod süzgeci (büyük/küçük harf duyarsız); kod yoksa hepsi */
export function kodlaSuz<T>(liste: T[], alan: (x: T) => string | undefined, kodlar?: string[]): T[] {
  if (!kodlar?.length) return liste;
  const k = new Set(kodlar.map((x) => x.toUpperCase()));
  return liste.filter((x) => k.has(String(alan(x) ?? "").toUpperCase()));
}
