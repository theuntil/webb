/**
 * Panelden gelen sembol anahtarının çözümü (şerit, piyasa kartı, kategori şeridi) — 31: ayrı, sınanabilir modül.
 *
 * Panel (Servisler › Piyasalar › Gösterilecek değerler) anahtarları Yahoo biçiminde yazar ve eski kayıtlar da öyle:
 *   USDTRY=X (döviz/TL) · EURUSD=X (31: parite, iki TCMB kurundan) · GRAMALTIN (maden) · BTC-USD (kripto, TL değeri)
 * Bu kaynakta karşılığı olmayan (BIST endeksi, vadeli emtia) "yok" döner ve sitede gösterilmez — uydurma değer yok.
 * Panelin aynı kuralları: kuzeybati-admin/src/lib/piyasa-gosterim.ts (ikisi birlikte değişir).
 */
export type Cozum =
  | { tur: "doviz" | "maden" | "kripto"; kod: string }
  | { tur: "parite"; kod: string; karsi: string }
  | { tur: "yok"; kod: string };

export const MADEN_ESLESME: Record<string, string> = {
  GRAMALTIN: "altin", ALTIN: "altin", XAU: "altin", "GC=F": "altin",
  "XAUUSD=X": "altin", GUMUS: "gumus", XAG: "gumus", "SI=F": "gumus",
  "XAGUSD=X": "gumus", PLATIN: "platin", "PL=F": "platin",
  PALADYUM: "paladyum", "PA=F": "paladyum",
};

/** Bu API'nin hiç sunmadığı türler — sessizce atlanıyor */
export const DESTEKSIZ = /^(XU\d+|BIST|XU100\.IS|BZ=F|CL=F|NG=F|\^)/i;

export const KRIPTO = /^(BTC|ETH|XRP|SOL|ADA|DOGE|AVAX|TRX|DOT|MATIC|LTC|SHIB|PEPE|BNB|LINK|ATOM|UNI|XLM|ETC|FIL|NEAR)$/;

export function cozumle(key: string): Cozum {
  const ham = (key ?? "").trim();
  if (!ham) return { tur: "yok", kod: "" };
  const k = ham.toUpperCase();
  /* Endeks ve emtia vadelileri bu API'de yok */
  if (DESTEKSIZ.test(k)) return { tur: "yok", kod: k };
  if (MADEN_ESLESME[k]) return { tur: "maden", kod: MADEN_ESLESME[k] };
  /* Kripto: "BTC-USD", "BTCUSD", "BTC-TRY" ve sade "BTC" aynı sembol */
  const kripto = k.match(/^([A-Z]{2,6})[-/]?(USD|USDT|TRY)$/);
  const sade = kripto ? kripto[1] : k;
  if (KRIPTO.test(sade)) return { tur: "kripto", kod: sade };
  /* Döviz: "USDTRY=X", "USD/TRY", "USDTRY", "USD" hepsi USD (TL karşılığı) */
  const doviz = k.replace(/=X$/, "").replace(/[-/]/g, "").replace(/TRY$/, "");
  if (/^[A-Z]{3}$/.test(doviz)) return { tur: "doviz", kod: doviz };
  /* 31: parite — "EURUSD=X", "EUR/USD": iki kurun oranı (TCMB kurları TL üzerinden) */
  const p = /^([A-Z]{3})([A-Z]{3})$/.exec(k.replace(/=X$/, "").replace(/[-/]/g, ""));
  if (p && p[1] !== p[2]) return { tur: "parite", kod: p[1]!, karsi: p[2]! };
  return { tur: "yok", kod: k };
}

/**
 * Parite değeri: A/B = (A'nın TL karşılığı) ÷ (B'nin TL karşılığı). TRY'nin karşılığı 1.
 * Değişim: (1 + a%) / (1 + b%) − 1 — iki kurun aynı günkü değişiminden.
 */
export function pariteDegeri(a: { tl: number; pct: number }, b: { tl: number; pct: number }): { deger: number; pct: number } | null {
  if (!(a.tl > 0) || !(b.tl > 0)) return null;
  const pct = ((1 + a.pct / 100) / (1 + b.pct / 100) - 1) * 100;
  return { deger: a.tl / b.tl, pct: Number.isFinite(pct) ? pct : 0 };
}

/**
 * Değerin basamak sayısı: ≥1000 tam sayı, ≥10 iki, 0,01–10 dört (parite, yen), daha küçükler altı–sekiz
 * (PEPE, SHIB gibi mikro fiyatlı kripto sıfır görünmesin).
 */
export function fiyatBasamak(deger: number): number {
  const m = Math.abs(deger);
  if (m === 0) return 2;
  if (m >= 1000) return 0;
  if (m >= 10) return 2;
  if (m >= 0.01) return 4;
  if (m >= 0.0001) return 6;
  return 8;
}

/** 78: panelde sağlayıcıdan (MarketCore) seçilen sembolün seri kodu — veritabanındaki `kb_piyasa_kodu` ile aynı kural */
export function seciliSeriKodu(sembol: string): string {
  return "MC" + sembol.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
}

/**
 * 78: seçilen sembolün para birimi. Sağlayıcı söylediyse o; döviz, maden ve kriptoda sembolün sonundaki birim; Borsa
 * İstanbul TL. Endeks ve bilinmeyenlerde birim yok (yanlış birim yazılmaz).
 */
export function seciliBirim(sembol: string, sinif: string | null, bildirilen: string | null): string | undefined {
  if (sinif === "index") return undefined;
  if (bildirilen && /^[A-Z]{3,5}$/.test(bildirilen)) return bildirilen;
  if (sinif === "bist") return "TRY";
  if (sinif === "forex" || sinif === "crypto" || sinif === "metal") {
    const m = /^[A-Z0-9:._-]{2,}?(TRY|USDT|USD|EUR|GBP|JPY|CHF|CAD|AUD)$/.exec(sembol.toUpperCase());
    return m?.[1] === "USDT" ? "USD" : m?.[1];
  }
  return undefined;
}
