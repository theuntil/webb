import type { Metadata } from "next";
import { dilKodlari, varsayilanDil, type Locale } from "../i18n/config";

/**
 * Sayfanın `alternates` alanı tek yerden: kanonik + dil eşleri (hreflang) + RSS.
 *
 * ┌─ NEDEN VAR (yama 314) ⚠️ ──────────────────────────────────────────┐
 * │ Next `alternates` alanını birleştirmiyor, DEĞİŞTİRİYOR: sayfa       │
 * │ `alternates: { canonical }` verince yerleşimin dil eşleri ve RSS    │
 * │ bağlantısı siliniyordu — ana sayfada, kategori, şehir, konu, hizmet │
 * │ ve profil sayfalarında hreflang hiç yoktu (uçtan uca sınav buldu).   │
 * │ Yerleşimin eşleri de her sayfaya ANA SAYFAYI gösteriyordu.           │
 * │                                                                        │
 * │  · eşler: yayındaki her dilde AYNI sayfa — `yol(dil)`                │
 * │  · x-default: varsayılan dilin sayfası                                │
 * │  · hreflang dil kodu (fr, fa): bölge kısıtı yok; haber sayfası ve     │
 * │    site haritası da böyle                                             │
 * │  · adresler göreli; kök yerleşimin `metadataBase`'inden (alan adı      │
 * │    girilmemişse göreli kalır)                                          │
 * └────────────────────────────────────────────────────────────────────────┘
 */
export function dilEsleri(
  locale: Locale,
  yol: (dil: Locale) => string,
  siteAdi?: string | null,
): NonNullable<Metadata["alternates"]> {
  const languages: Record<string, string> = {};
  for (const d of dilKodlari()) languages[d] = yol(d);
  languages["x-default"] = yol(varsayilanDil());
  return { canonical: yol(locale), languages, types: rssBaglantisi(siteAdi) };
}

/** Site geneli RSS akışı (`/rss`, middleware `app/rss.xml`'e yazıyor) */
export function rssBaglantisi(siteAdi?: string | null): Record<string, { url: string; title: string }[]> {
  return { "application/rss+xml": [{ url: "/rss", title: siteAdi?.trim() || "RSS" }] };
}
