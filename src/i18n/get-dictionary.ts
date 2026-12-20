import "server-only";
import { cache } from "react";
import { TEMEL_DIL, type Locale } from "./config";
import { createPublicClient } from "@/lib/supabase/server";
import { metinleriUygula, type Duz } from "./metin-birlestir";
import temel from "./dictionaries/tr.json";

/**
 * SİTENİN SÖZLÜĞÜ (yama 314)
 *
 * Kodda yalnız Türkçe sözlük var (tr.json — çevirilerin kaynağı). Öteki her
 * dilin metinleri veritabanındaki DİL PAKETİNDE: panelde yapay zekâyla
 * çevrilir, incelenir, düzeltilir (Ayarlar › Dil). Okur tarafı paketi
 * `public_dil_paketi(dil)` ucundan alıyor — yalnız YAYINDAKİ dilin "site"
 * metinleri (taslak dilin incelenmemiş çevirisi okura gitmez).
 *
 * ┌─ KATMANLAR ─────────────────────────────────────────────────────────┐
 * │ 1. tr.json                                                            │
 * │ 2. Türkçe değişiklikler (panel)        → Türkçe sözlük               │
 * │ 3. dilin paketi (Türkçe olmayan dilde) → paketteki anahtar o dilde;  │
 * │    pakette olmayan ya da boş bırakılan anahtar Türkçe kalır           │
 * │ Bilinmeyen anahtar yok sayılır; sözlüğün biçimi panelden bozulamaz   │
 * │ (metin-birlestir.ts).                                                  │
 * └──────────────────────────────────────────────────────────────────────┘
 * ⚠ Okunamazsa (ağ, eski veritabanı) Türkçe sözlük kullanılır; site hiçbir
 *   durumda metinsiz kalmaz. Okuma önbellekli istemciyle (aynı istekte tek
 *   gidiş, kısa veri önbelleği — lib/supabase/server.ts OKUMA_RPC).
 */
export type Dictionary = typeof temel;

const paket = cache(async (dil: string): Promise<Duz> => {
  try {
    const { data, error } = await createPublicClient().rpc("public_dil_paketi", { p_dil: dil });
    if (error || !data || typeof data !== "object" || Array.isArray(data)) return {};
    const out: Duz = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
});

const turkce = cache(async (): Promise<Dictionary> =>
  metinleriUygula(temel as Dictionary, TEMEL_DIL, await paket(TEMEL_DIL), null));

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  const tr = await turkce();
  if (locale === TEMEL_DIL) return tr;
  return metinleriUygula(tr, locale, await paket(locale), { sozluk: tr, degisiklik: undefined });
}
