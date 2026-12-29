/**
 * 63 — HİZMET UÇLARININ GİRDİSİ (/api/weather, /api/prayer)
 *
 * Uygulamalar şehir adıyla (ve iOS koordinatla) soruyor. Girdi sınırlı:
 *   • şehir adı: harf ile başlar; harf, boşluk, nokta, kesme, tire; en çok 60 karakter
 *     (uzun ya da garip girdi her seferinde dışarıya istek ve yeni önbellek kaydı açmasın)
 *   • koordinat: yalnız DOLU ve aralıkta olan sayı; iki ondalığa yuvarlanır (≈1 km)
 *
 * ┌─ KOORDİNAT YOKKEN 0,0 GİDİYORDU ⚠️ ─────────────────────────────┐
 * │ `Number(null)` 0 veriyor: yalnız `?city=` soran mobil uygulama │
 * │ Gine Körfezi'nin (0°, 0°) havasını şehrin adıyla görüyordu.    │
 * │ Boş ya da eksik koordinat artık "yok": şehir adından bulunur.  │
 * └─────────────────────────────────────────────────────────────────┘
 */
const SEHIR = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{0,59}$/u;

export function sehirAdi(ham: string | null | undefined): string | null {
  const s = String(ham ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  return SEHIR.test(s) ? s : null;
}

function koordinat(ham: string | null | undefined, sinir: number): number | null {
  const s = String(ham ?? "").trim();
  if (!s || !/^-?\d{1,3}(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || Math.abs(n) > sinir) return null;
  return Math.round(n * 100) / 100;
}

/** İkisi birden geçerliyse çift; biri eksik ya da bozuksa ikisi de yok (şehir adından bulunur) */
export function koordinatlar(lat: string | null | undefined, lon: string | null | undefined): { lat: number | null; lon: number | null } {
  const a = koordinat(lat, 90), b = koordinat(lon, 180);
  return a === null || b === null ? { lat: null, lon: null } : { lat: a, lon: b };
}
