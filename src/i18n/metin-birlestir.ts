/**
 * Panelden yapılan metin değişikliklerini hazır sözlüğün üstüne koyar.
 *
 * ┌─ KURALLAR ─────────────────────────────────────────────────────┐
 * │ • Yalnız sözlükte ZATEN yazı olan anahtar değişir. Bilinmeyen  │
 * │   anahtar (ya da "__proto__" gibi bir ad) sessizce yok sayılır;│
 * │   sözlüğün biçimi panelden bozulamaz.                          │
 * │ • Boş metin "çevrilmedi" demek: okur o yazıyı ana dilde        │
 * │   (Türkçe; varsa Türkçe değişikliğiyle) görür. Türkçe için boş │
 * │   metin yok sayılır (ana dil boş kalamaz).                     │
 * │ • Değişiklik yoksa sözlük olduğu gibi döner (kopya yok).       │
 * └─────────────────────────────────────────────────────────────────┘
 */
export type Duz = Record<string, string>;

const sahip = (o: unknown, k: string): boolean =>
  o !== null && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);

/** Noktalı anahtarın sözlükteki yazısı; yoksa undefined */
export function metinOku(sozluk: unknown, anahtar: string): string | undefined {
  let o: unknown = sozluk;
  for (const p of anahtar.split(".")) {
    if (!sahip(o, p)) return undefined;
    o = (o as Record<string, unknown>)[p];
  }
  return typeof o === "string" ? o : undefined;
}

function metinYaz(sozluk: unknown, anahtar: string, deger: string): void {
  const parca = anahtar.split(".");
  let o: unknown = sozluk;
  for (const p of parca.slice(0, -1)) {
    if (!sahip(o, p)) return;
    o = (o as Record<string, unknown>)[p];
  }
  const son = parca[parca.length - 1];
  if (sahip(o, son) && typeof (o as Record<string, unknown>)[son] === "string") {
    (o as Record<string, unknown>)[son] = deger;
  }
}

export function metinleriUygula<T extends object>(
  sozluk: T,
  dil: string,
  degisiklik: Duz | undefined,
  ana: { sozluk: object; degisiklik: Duz | undefined } | null,
): T {
  const girdiler = Object.entries(degisiklik ?? {});
  if (girdiler.length === 0) return sozluk;
  const kopya = structuredClone(sozluk);
  for (const [anahtar, metin] of girdiler) {
    if (typeof metin !== "string" || metinOku(sozluk, anahtar) === undefined) continue;
    if (metin !== "") { metinYaz(kopya, anahtar, metin); continue; }
    if (dil === "tr" || !ana) continue;
    const anaDegisik = ana.degisiklik?.[anahtar];
    const anaMetin = typeof anaDegisik === "string" && anaDegisik !== "" ? anaDegisik : metinOku(ana.sozluk, anahtar);
    if (anaMetin !== undefined) metinYaz(kopya, anahtar, anaMetin);
  }
  return kopya;
}
