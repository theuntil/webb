/**
 * Adım akışlarının (giriş, kayıt, şifre sıfırlama, profil tamamlama) üst çubuğu.
 *
 * Panelin kurulum ve davet ekranlarındaki çubuğun (panel: src/lib/akis-cubugu.ts)
 * aynısı: en çok dört adım adı görünür, geçerli adım ilerledikçe şerit kayar,
 * dolu kısım geçerli adımın noktasına kadar uzanır. Renkler burada değil, CSS'te
 * (tema ve panelden seçilen vurgu rengi geçerli olsun diye).
 *
 * Saf fonksiyon — test: src/lib/test-akis-cubugu.ts
 */
export interface AkisNoktasi {
  etiket: string;
  i: number;
  /** geçerli adım; dar ekranda yalnız o görünür */
  on: boolean;
  /** dört adımlık pencerenin içinde mi */
  gorunur: boolean;
}

export interface AkisCubugu {
  toplam: number;
  /** 1 tabanlı geçerli adım (bittiyse toplam) */
  simdi: number;
  /** adım değişince içerik yeniden canlanır ve başa kaydırılır */
  anahtar: string;
  /** çubuğun genişliği (görünen adım sayısına göre) */
  genislik: string;
  /** dolu kısmın genişliği */
  dolu: string;
  /** gri kısmın başladığı yer (dolu kısımla arasında 6 px boşluk) */
  kalanSol: string;
  /** etiket şeridinin genişliği (görünmeyen adımlar dahil) */
  seritGenislik: string;
  /** şeridin kayması (yüzde; sağdan sola dillerde CSS işaretini çevirir) */
  kaydir: string;
  noktalar: AkisNoktasi[];
}

export function akisCubugu(etiketler: readonly string[], gecerli: number, bitti = false): AkisCubugu {
  const n = etiketler.length;
  const c = Math.max(1, Math.min(Math.trunc(gecerli) || 1, Math.max(n, 1)));
  const i0 = c - 1;
  const m = Math.min(n, 4);
  const st = n > m ? Math.min(Math.max(i0 - 1, 0), n - m) : 0;
  const pos = bitti ? m - 1 : i0 - st;
  const pc = bitti || m < 2 ? 100 : pos === 0 ? 5 : Math.round((pos / (m - 1)) * 100);
  return {
    toplam: n,
    simdi: bitti ? n : c,
    anahtar: bitti ? "f" : `s${c}`,
    genislik: `${Math.max(1, m - 1) * 132}px`,
    dolu: `${pc}%`,
    kalanSol: pc >= 100 ? "100%" : `calc(${pc}% + 6px)`,
    seritGenislik: `${m > 1 ? ((n - 1) / (m - 1)) * 100 : 100}%`,
    kaydir: `-${n > 1 ? (st / (n - 1)) * 100 : 0}%`,
    noktalar: etiketler.map((etiket, i) => ({
      etiket,
      i,
      on: !bitti && i === i0,
      gorunur: i >= st && i < st + m,
    })),
  };
}
