import { dilOneki, type Locale } from "@/i18n/config";

/**
 * BÜLTEN SAYFALARININ ADRESİ
 *
 * ⚠ `href(locale, "home")` KULLANILAMIYOR. O yardımcı varsayılan
 *   dilde boş dizge, diğerlerinde `/en` döndürüyor; sonuna düz
 *   metin eklenince İngilizcede `/enbulten-tercih` çıkıyordu
 *   (ölçüldü). Bülten yolları `segments` sözlüğünde de yok —
 *   üç dile çevrilmiyorlar, maildeki bağlantı tek biçim.
 */
export type BultenSayfa = "bulten-onay" | "bulten-cikis" | "bulten-tercih";

export function bultenYolu(locale: Locale, sayfa: BultenSayfa, token?: string): string {
  const onek = dilOneki(locale);
  const soru = token ? `?token=${encodeURIComponent(token)}` : "";
  return `${onek}/${sayfa}${soru}`;
}
