import { href, type Locale } from "@/i18n/config";

/**
 * Şehir bağlantısının TEK kaynağı (30r · tek yapı): şehir sayfası konum sayfasıdır.
 * Konum adresi biliniyorsa doğrudan oraya (/konum/turkiye/bursa); bilinmiyorsa eski adres
 * (/bursa) — o da kalıcı yönlenir, bağlantı kırılmaz.
 */
export function sehirAdresi(locale: Locale, sehir: { slug: string; konum_yol?: string | null }): string {
  return sehir.konum_yol ? href(locale, "konum", sehir.konum_yol) : href(locale, "city", sehir.slug);
}
