/**
 * Yerleşik servis ayarları (36) — site_settings.hizmet_ayar.
 *
 * Panel yazar (kuzeybati-admin › lib/hizmet-ayar.ts aynı değer listesi), site okur. Veritabanı kısıtı
 * (kb_hizmet_ayar_gecerli) liste dışı değeri reddeder; yazılmayan değer varsayılandır (eski davranış).
 */
export type HizmetAyarAnahtari = "weather" | "prayer" | "quake" | "onthisday";
export type OlayTuru = "olaylar" | "dogumlar" | "olumler";

export interface HizmetAyarlari {
  weather: { gun: 3 | 5 | 7; saatlik: boolean };
  /** 51: ramazan — açıkken ana sayfadaki şeridin başında iftara (iftardan sonra sahura) kalan süre */
  prayer: { yontem: 13 | 3 | 2 | 4 | 5; ikindi: "standart" | "hanefi"; ramazan: boolean };
  quake: { min: 1 | 2 | 3 | 4; gun: 1 | 3 | 7 };
  onthisday: { turler: OlayTuru[]; adet: 3 | 5 };
}

export const HIZMET_AYAR_VARSAYILAN: HizmetAyarlari = {
  weather: { gun: 7, saatlik: true },
  prayer: { yontem: 13, ikindi: "standart", ramazan: false },
  quake: { min: 1, gun: 3 },
  onthisday: { turler: ["olaylar"], adet: 3 },
};

export const NAMAZ_YONTEMLERI: ReadonlyArray<{ deger: HizmetAyarlari["prayer"]["yontem"]; ad: string }> = [
  { deger: 13, ad: "Diyanet İşleri Başkanlığı" },
  { deger: 3, ad: "Müslüman Dünya Birliği" },
  { deger: 4, ad: "Ümmü'l-Kurâ (Mekke)" },
  { deger: 5, ad: "Mısır Genel Araştırma Kurumu" },
  { deger: 2, ad: "Kuzey Amerika İslam Birliği" },
];

export const OLAY_TURLERI: ReadonlyArray<{ deger: OlayTuru; etiket: string }> = [
  { deger: "olaylar", etiket: "Olaylar" },
  { deger: "dogumlar", etiket: "Doğumlar" },
  { deger: "olumler", etiket: "Ölümler" },
];

type Nesne = Record<string, unknown>;
const nesne = (x: unknown): x is Nesne => !!x && typeof x === "object" && !Array.isArray(x);
function birden<T>(v: unknown, izinli: readonly T[], yedek: T): T {
  return izinli.includes(v as T) ? (v as T) : yedek;
}

/** Veritabanındaki değer → eksiksiz ayarlar (bozuk ya da eksik alan varsayılana döner) */
export function hizmetAyarOku(x: unknown): HizmetAyarlari {
  const k = nesne(x) ? x : {};
  const V = HIZMET_AYAR_VARSAYILAN;
  const w = nesne(k.weather) ? k.weather : {};
  const p = nesne(k.prayer) ? k.prayer : {};
  const q = nesne(k.quake) ? k.quake : {};
  const o = nesne(k.onthisday) ? k.onthisday : {};
  const turler = Array.isArray(o.turler)
    ? OLAY_TURLERI.map((t) => t.deger).filter((t) => (o.turler as unknown[]).includes(t))
    : [];
  return {
    weather: {
      gun: birden(w.gun, [3, 5, 7] as const, V.weather.gun),
      saatlik: typeof w.saatlik === "boolean" ? w.saatlik : V.weather.saatlik,
    },
    prayer: {
      yontem: birden(p.yontem, NAMAZ_YONTEMLERI.map((y) => y.deger), V.prayer.yontem),
      ikindi: birden(p.ikindi, ["standart", "hanefi"] as const, V.prayer.ikindi),
      ramazan: typeof p.ramazan === "boolean" ? p.ramazan : V.prayer.ramazan,
    },
    quake: {
      min: birden(q.min, [1, 2, 3, 4] as const, V.quake.min),
      gun: birden(q.gun, [1, 3, 7] as const, V.quake.gun),
    },
    onthisday: {
      turler: turler.length ? turler : [...V.onthisday.turler],
      adet: birden(o.adet, [3, 5] as const, V.onthisday.adet),
    },
  };
}

/** Namaz yönteminin okura gösterilen adı */
export function namazYontemAdi(yontem: number): string {
  return NAMAZ_YONTEMLERI.find((y) => y.deger === yontem)?.ad ?? NAMAZ_YONTEMLERI[0]!.ad;
}

/** Tarihte bugün: beslemenin hangi listeleri okunacak (seçilmiş olaylar her zaman olaylarla birlikte) */
export function vikiListeleri(turler: readonly OlayTuru[]): string[] {
  const l: string[] = [];
  if (turler.includes("olaylar")) l.push("selected", "events");
  if (turler.includes("dogumlar")) l.push("births");
  if (turler.includes("olumler")) l.push("deaths");
  return l.length ? l : ["selected", "events"];
}
