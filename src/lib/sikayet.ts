/**
 * ŞİKÂYET (30k) — istemci yardımcıları.
 *
 * Sebepler veritabanındaki `sikayet_et` listesiyle AYNI (iOS'taki
 * `SikayetSebebi` de bu yedi değer). Liste değişirse üç yer birlikte değişir.
 */
export const SIKAYET_SEBEPLERI = ["spam", "taciz", "nefret", "yaniltici", "uygunsuz", "telif", "diger"] as const;
export type SikayetSebebi = (typeof SIKAYET_SEBEPLERI)[number];
export type SikayetTuru = "haber" | "yorum";
export type SikayetIletisi = "bulunamadi" | "askida" | "girisGerekli" | "kendi" | "sinir" | "dogrulaOnce" | "kapali" | "hata";

/**
 * Veritabanı hatası → sözlük anahtarı (ileti metni değil kod ve kalıp)
 * 43: KB438 (e-posta doğrulaması gerekli) ve KB442 (şikâyet panelden kapalı) "hata"ya düşüyordu;
 *     okur yalnız "gönderilemedi" görüyordu.
 */
export function sikayetHatasi(e: { code?: string; message?: string } | null): SikayetIletisi {
  const kod = e?.code ?? "";
  const m = e?.message ?? "";
  if (kod === "KB438") return "dogrulaOnce";
  if (kod === "KB442") return "kapali";
  if (kod === "P0002") return "bulunamadi";
  if (kod === "42501") return /askı/i.test(m) ? "askida" : "girisGerekli";
  if (kod === "22023" && /Kendi/i.test(m)) return "kendi";
  if (kod === "P0001" && /Saatlik/i.test(m)) return "sinir";
  return "hata";
}
