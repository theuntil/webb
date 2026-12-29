/* ══════════════════════════════════════════════════════════════
   REKLAM VERİSİ — ORTAK TÜRLER (50)

   Sunucu (`reklam-paketi.ts`) okuyup sayfaya veriyor; reklam
   bileşenleri yalnız çiziyor. Bu dosya sunucuya özgü değil:
   istemci bileşenleri de türleri ve karıştırma işlevini buradan
   alıyor.
   ══════════════════════════════════════════════════════════════ */

/** Kayan şerit (dikey ray ve dar ekrandaki yatay şerit) — `public_reklamlar`, yer = rail */
export interface SeritReklami {
  id: string;
  gorsel_key: string;
  hedef_url: string;
  sira: number | null;
  created_at: string | null;
}

/** Tek görselli bant — `public_reklamlar`, yer = bant yerlerinden biri */
export interface BantReklami {
  id: string;
  gorsel_key: string;
  mobil_key: string | null;
  hedef_url: string;
}

export type BantYeri = "article_top" | "article_bottom" | "home_top";
export const BANT_YERLERI: readonly BantYeri[] = ["home_top", "article_top", "article_bottom"];

/** Kart reklamı (yuva) — `public_ads` */
export interface YuvaReklami {
  id: string;
  advertiser: string | null;
  image_key: string | null;
  image_dark_key: string | null;
  target_url: string | null;
  headline: string | null;
  body: string | null;
  cta_label: string | null;
  embed_html: string | null;
}

export interface ReklamPaketi {
  serit: SeritReklami[];
  bant: Partial<Record<BantYeri, BantReklami>>;
  yuva: Record<string, YuvaReklami>;
  /**
   * "Rastgele" sıralamanın tohumu. Sunucu her istekte yeni bir tohum
   * veriyor; sunucu çizimi ile tarayıcıdaki ilk çizim AYNI karışımı
   * üretiyor (hidrasyon uyuşmazlığı yok), her açılışta sıra yine değişiyor.
   */
  tohum: number;
}

export const BOS_PAKET: ReklamPaketi = { serit: [], bant: {}, yuva: {}, tohum: 1 };

/** Tohumlu karıştırma (mulberry32 + Fisher–Yates); aynı tohum her yerde aynı sırayı verir */
export function tohumluKaristir<T>(liste: readonly T[], tohum: number): T[] {
  const l = [...liste];
  let a = (tohum >>> 0) || 1;
  const rastgele = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(rastgele() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

/** Panelden seçilen sıra (yama 177): sira · ters · yeni · rastgele */
export type SeritSirasi = "sira" | "ters" | "yeni" | "rastgele";

export function seritSirala(liste: readonly SeritReklami[], sira: SeritSirasi, tohum: number): SeritReklami[] {
  switch (sira) {
    case "ters":
      return [...liste].reverse();
    case "yeni":
      return [...liste].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
    case "rastgele":
      return tohumluKaristir(liste, tohum);
    default:
      return [...liste];
  }
}
