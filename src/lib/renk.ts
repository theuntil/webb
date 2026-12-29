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

const KOYU_ZEMIN: RGB = [11, 12, 10];        // koyu temanın sayfa zemini (#0B0C0A)

/*
 * 63: KATEGORİ RENGİ YAZI OLARAK — panelde seçilen kategori renkleri (#3B82F6, #65A30D…) kart ve listedeki
 * kategori adında doğrudan yazı rengi oluyordu; beyaz ve açık gri kartta 3:1 civarındaydı (okunmuyordu).
 * Aynı ton, beyaz ve en açık kart zemini (#EEEFEC) üstünde ≥ 4.5:1 olana dek koyulaştırılıyor.
 */
const ACIK_KART: RGB = [0xEE, 0xEF, 0xEC];
export function katYazisi(girdi: string | null | undefined): string | null {
  const c = hexCoz(girdi);
  if (!c) return null;
  const beyaz: RGB = [255, 255, 255];
  let x: RGB = c;
  for (let i = 0; i < 40 && Math.min(karsitlik(x, beyaz), karsitlik(x, ACIK_KART)) < 4.5; i++) {
    x = [x[0] * 0.92, x[1] * 0.92, x[2] * 0.92];
  }
  return hex(x);
}
const SIYAH_YAZI = "#0E0F0C";
const BEYAZ_YAZI = "#FFFFFF";

/**
 * 41: dolgu rengi üstündeki yazı — siyah mı beyaz mı (hangisi daha okunursa).
 * Wise gibi: açık yeşil düğmede koyu yazı, koyu düğmede beyaz yazı. Vurgu rengi
 * artık koyulaştırılmadan düğme ve seçili menü zemini olarak basılıyor.
 */
export function uzerindekiYazi(girdi: string | null | undefined): string | null {
  const c = hexCoz(girdi);
  if (!c) return null;
  const s = hexCoz(SIYAH_YAZI)!;
  return karsitlik(c, s) >= karsitlik(c, [255, 255, 255]) ? SIYAH_YAZI : BEYAZ_YAZI;
}

/** 41: koyu zeminde okunur (≥ 4.5:1) yazı rengi — koyu ton beyaza doğru açılır */
export function koyudaOkunur(girdi: string | null | undefined): string | null {
  const c = hexCoz(girdi);
  if (!c) return null;
  let x: RGB = c;
  for (let i = 0; i < 40 && karsitlik(x, KOYU_ZEMIN) < 4.5; i++) {
    x = [x[0] + (255 - x[0]) * 0.1, x[1] + (255 - x[1]) * 0.1, x[2] + (255 - x[2]) * 0.1];
  }
  return hex(x);
}

/** Geçerli #RRGGBB ise büyük harfle, değilse null */
export function renkDuzelt(girdi: string | null | undefined): string | null {
  const c = hexCoz(girdi);
  return c ? hex(c) : null;
}

/**
 * 63: kategori adının satır içi stili — açık ve koyu tema için iki okunur ton (CSS değişkeni; `.kb-kat-renk` sınıfıyla).
 * Geçersiz renkte undefined (sınıfın öntanımlı rengi kalır).
 */
export function katRenkDegiskenleri(girdi: string | null | undefined): Record<string, string> | undefined {
  const acik = katYazisi(girdi), koyu = koyudaOkunur(girdi);
  return acik && koyu ? { "--kat-a": acik, "--kat-k": koyu } : undefined;
}
