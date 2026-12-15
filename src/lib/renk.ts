/**
 * Vurgu rengi (yama 312 · panel › Ayarlar › Marka).
 *
 * Panelin renk seçenekleri açık tonlar (#9FE870, #FFD7EF…). Sitede
 * vurgu rengi bağlantı yazısı ve beyaz yazılı düğme zemini olarak
 * kullanılıyor; açık ton olduğu gibi basılsa beyaz zeminde okunmazdı.
 * Seçilen ton, beyaza karşı WCAG AA (4.5:1) sağlanana kadar
 * koyulaştırılıyor: aynı renk ailesi, okunur yazı.
 */
type RGB = [number, number, number];

export function hexCoz(hex: string | null | undefined): RGB | null {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex ?? "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function kanal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function parlaklik([r, g, b]: RGB): number {
  return 0.2126 * kanal(r) + 0.7152 * kanal(g) + 0.0722 * kanal(b);
}

export function karsitlik(a: RGB, b: RGB): number {
  const [x, y] = [parlaklik(a), parlaklik(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const hex = ([r, g, b]: RGB) => "#" + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("").toUpperCase();

/** Beyaz zeminde okunur (≥ 4.5:1) vurgu rengi; geçersiz girişte null */
export function okunurVurgu(girdi: string | null | undefined): string | null {
  const c = hexCoz(girdi);
  if (!c) return null;
  const beyaz: RGB = [255, 255, 255];
  let x: RGB = c;
  for (let i = 0; i < 40 && karsitlik(x, beyaz) < 4.5; i++) {
    x = [x[0] * 0.92, x[1] * 0.92, x[2] * 0.92];
  }
  return hex(x);
}
