/**
 * Yerleşik servislerin sitede görüneceği yerler (36) — site_settings.hizmet_gorunum.
 * Panelin yazdığı (kuzeybati-admin lib/hizmet-gorunum.ts) ile aynı kural: yazılmayan yer AÇIK sayılır.
 */
export type HizmetGorunumu = Record<string, Record<string, boolean>>;

/** Panelin servis anahtarı → sitenin anahtarı (deprem: panelde quake) */
export function hizmetAnahtari(k: string): string {
  return k === "quake" ? "earthquake" : k;
}

/** Servis başına seçilebilen yerler (yalnız sitede gerçekten ayrı gösterilen yerler) */
export const HIZMET_YERLERI: Record<string, ReadonlyArray<{ yer: "ana_sayfa" | "haber"; ad: string }>> = {
  weather: [{ yer: "ana_sayfa", ad: "Ana sayfada göster" }, { yer: "haber", ad: "Şehir haberlerinde göster" }],
  prayer: [{ yer: "ana_sayfa", ad: "Ana sayfada göster" }, { yer: "haber", ad: "Şehir haberlerinde göster" }],
  onthisday: [{ yer: "ana_sayfa", ad: "Ana sayfada göster" }, { yer: "haber", ad: "Haber sayfalarında göster" }],
};

export function gorunumOku(x: unknown): HizmetGorunumu {
  const out: HizmetGorunumu = {};
  if (!x || typeof x !== "object" || Array.isArray(x)) return out;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (!/^[a-z]{3,20}$/.test(k) || !v || typeof v !== "object" || Array.isArray(v)) continue;
    const yerler: Record<string, boolean> = {};
    for (const [y, b] of Object.entries(v as Record<string, unknown>)) if (/^[a-z_]{3,20}$/.test(y) && typeof b === "boolean") yerler[y] = b;
    out[k] = yerler;
  }
  return out;
}

/** Bir yer açık mı (yazılmamışsa açık) */
export function hizmetGorunur(g: unknown, hizmet: string, yer: string): boolean {
  return gorunumOku(g)[hizmet]?.[yer] !== false;
}
