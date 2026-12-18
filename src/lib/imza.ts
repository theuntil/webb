/* ══════════════════════════════════════════════════════════════
   KÜNYE GÖRSELİ (43) — haberin sahibinin yuvarlak görseli

   ┌─ AJANS LOGOSU SİTEDE HİÇ GÖRÜNMÜYORDU ⚠️ ──────────────────┐
   │ Site yalnız `sources.logo_key`e bakıyordu. İki boşluk vardı: │
   │  • Panel AA ve İHA için kendi hazır logolarını gösteriyor    │
   │    (anahtar boşken); sitenin elinde o dosyalar yoktu.        │
   │  • Panelde yazılan kurum haberleri (kaynaksız, yazarsız,     │
   │    künyesi "Haber Merkezi" gibi bir metin) hiçbir kaynağa    │
   │    bağlı olmadığı için kurumun logosu hiç aranmıyordu.       │
   │ Şimdi tek yerde çözülüyor (`queries.ts › imzaEkle`), bütün   │
   │ listeler ve haber sayfası aynı sonucu kullanıyor:            │
   │   yazarlı haber   → yazarın fotoğrafı                         │
   │   ajans haberi    → ajansın logosu (yoksa hazır logo)          │
   │   kurum haberi    → kurumun logosu (panel › Ajanslar › kurum  │
   │                     kaydının logo kutuları), yoksa sitenin    │
   │                     kare simgeleri (uygulama simgesi, favicon)│
   │ Koyu zemin (manşet, koyu tema) için ayrı logo; yoksa aynısı. │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
import { assetUrl } from "./media";
import type { ImzaGorseli } from "./types";

/** `public_sources` görünümünden kullanılan alanlar */
export interface ImzaKaynagi {
  id: string;
  slug: string;
  logo_key: string | null;
  logo_dark_key: string | null;
  is_agency: boolean;
}

/** Paneldeki hazır ajans logoları (`kuzeybati-admin › veri/alan/temel.ts › AJANS_LOGOSU`) — sitede `public/ajans/` */
export const HAZIR_AJANS_LOGOSU: Readonly<Record<string, readonly [string, string]>> = {
  aa: ["/ajans/aa.png", "/ajans/aa-beyaz.png"],
  iha: ["/ajans/iha.png", "/ajans/iha-beyaz.png"],
};

/** Sistemin kurduğu kurum kaydı (panelde Ajanslar sayfasındaki "Kurum" türündeki kaynak) */
export const KURUM_SLUG = "kuzeybati";

export function kaynakGorseli(k: ImzaKaynagi): ImzaGorseli | null {
  const hazir = HAZIR_AJANS_LOGOSU[k.slug];
  const acik = assetUrl(k.logo_key) ?? hazir?.[0] ?? null;
  if (!acik) return null;
  const koyu = assetUrl(k.logo_dark_key) ?? (k.logo_key ? acik : hazir?.[1] ?? acik);
  return { acik, koyu, foto: false };
}

/**
 * Kurum haberlerinin görseli: kurum kaydının logosu; yüklenmemişse sitenin kare
 * simgeleri (uygulama simgesi, favicon). Geniş yazı logosu yuvarlakta okunmadığı
 * için kullanılmıyor.
 */
export function kurumGorseli(
  kaynaklar: readonly ImzaKaynagi[],
  ayar: { app_icon_key?: string | null; favicon_key?: string | null; favicon_dark_key?: string | null } | null,
): ImzaGorseli | null {
  const evler = kaynaklar.filter((k) => !k.is_agency);
  const kurum = evler.find((k) => k.slug === KURUM_SLUG) ?? evler[0] ?? null;
  const logo = kurum ? kaynakGorseli(kurum) : null;
  if (logo) return logo;
  const simge = assetUrl(ayar?.app_icon_key ?? null);
  if (simge) return { acik: simge, koyu: simge, foto: false };
  const fav = assetUrl(ayar?.favicon_key ?? null) ?? assetUrl(ayar?.favicon_dark_key ?? null);
  const favKoyu = assetUrl(ayar?.favicon_dark_key ?? null) ?? fav;
  return fav && favKoyu ? { acik: fav, koyu: favKoyu, foto: false } : null;
}

/** Tek haberin künye görseli */
export function imzaCoz(
  a: { author_username?: string | null; author_avatar?: string | null; source_id?: string | null },
  kaynaklar: ReadonlyMap<string, ImzaKaynagi>,
  kurum: ImzaGorseli | null,
): ImzaGorseli | null {
  if (a.author_username) {
    const foto = assetUrl(a.author_avatar ?? null);
    return foto ? { acik: foto, koyu: foto, foto: true } : null;
  }
  if (a.source_id) {
    const k = kaynaklar.get(a.source_id);
    return k ? kaynakGorseli(k) : null;
  }
  return kurum;
}
