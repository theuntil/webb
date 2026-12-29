/**
 * HABER GÖVDESİ (58) — `articles.body` blok dizisinin tek tanımı.
 *
 * ⚠ BU DOSYA PANELDE VE SİTEDE AYNIDIR (kuzeybati-admin/src/lib/haber-govde.ts ↔ kuzeybati-web/src/lib/haber-govde.ts).
 *   Birini değiştirirken ötekini de aynı yap; sunucudaki doğrulayıcı (`kb_govde_dogrula`, yama 338) aynı kuralları uygular.
 *
 * Blok biçimi eski istemcilerle uyumlu: her metin bloğunda `text` DÜZ metindir (uygulamalar, arama, sesli anlatım onu
 * okur). Biçim (kalın, italik, bağlantı) isteğe bağlı `runs` dizisindedir; `runs` parçalarının birleşimi `text`e eşittir.
 * Listede `items` ve eski uygulamalar için düz `text` ("• madde" satırları) birlikte durur. Görsel ve haber kartında
 * metin yoktur: eski uygulama onları atlar, metin eksiksiz görünür.
 * 73: video, ses ve dosya blokları (yama 351) da metinsiz: anahtar, tür (mime), ad, süre ve boyutu sunucu yazar
 * (`haber_govde_gorselleri` satırından); eski uygulama atlar.
 */

export type Parca = { t: string; b?: true; i?: true; a?: string };
export type ParagrafBlok = { type: "paragraph"; text: string; runs?: Parca[] };
export type BaslikBlok = { type: "heading"; text: string; level?: 2 | 3 };
export type AlintiBlok = { type: "quote"; text: string; runs?: Parca[] };
export type ListeOgesi = { text: string; runs?: Parca[] };
export type ListeBlok = { type: "list"; ordered?: true; items: ListeOgesi[]; text: string };
export type GorselBlok = {
  type: "image"; id: string; key?: string; kucuk?: string; w?: number; h?: number; alt?: string; caption?: string;
};
export type HaberKartiBlok = { type: "article"; id: string };
export type AyiriciBlok = { type: "divider" };
/** 73: metin içi video (poster: kapak karesi, haberin klasöründe) */
export type VideoBlok = {
  type: "video"; id: string; key?: string; mime?: string; poster?: string; w?: number; h?: number; sure?: number; caption?: string;
};
/** 73: metin içi ses (mp3, m4a…) */
export type SesBlok = { type: "audio"; id: string; key?: string; mime?: string; ad?: string; sure?: number; caption?: string };
/** 73: metin içi dosya (pdf, txt, belge…; indirilir) */
export type DosyaBlok = { type: "file"; id: string; key?: string; mime?: string; ad?: string; boyut?: number; caption?: string };
export type MedyaBlok = VideoBlok | SesBlok | DosyaBlok;
export type GovdeBlok = ParagrafBlok | BaslikBlok | AlintiBlok | ListeBlok | GorselBlok | HaberKartiBlok | AyiriciBlok | MedyaBlok;
export type MetinliBlok = ParagrafBlok | BaslikBlok | AlintiBlok | ListeBlok;

/* Sınırlar — sunucudaki `kb_govde_dogrula` ile aynı */
export const GOVDE_SINIR = {
  blok: 2000,
  metin: 50_000,
  baslik: 300,
  listeOgesi: 300,
  parca: 2000,
  gorsel: 60,
  haberKarti: 30,
  baglanti: 2048,
  alt: 300,
  altyazi: 600,
  /* 73 (yama 351) */
  video: 20,
  ses: 30,
  dosya: 30,
  dosyaAdi: 160,
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Panelin yüklediği metin içi görselin anahtarı: haberin klasöründe tek dosya */
const GORSEL_ANAHTARI = /^news\/[0-9]{4}\/[0-9]{2}\/[0-9]{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[A-Za-z0-9._-]{1,160}$/;

export function kimlikGecerli(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

export function gorselAnahtariGecerli(v: unknown): v is string {
  return typeof v === "string" && GORSEL_ANAHTARI.test(v) && !v.includes("..");
}

/** 73: video, ses ve dosya da aynı klasörde (admin_medya_yolu) */
export const medyaAnahtariGecerli = gorselAnahtariGecerli;

/** 73: içerik türü (mime) biçimi — hangi türlerin kabul edildiğini sunucu denetler (kb_govde_medya_turu_gecerli) */
export function mimeGecerli(v: unknown): v is string {
  return typeof v === "string" && /^(?:video|audio|application|text)\/[a-z0-9][a-z0-9.+-]{0,99}$/.test(v);
}

/* ══════════════════════════ BAĞLANTI ══════════════════════════ */

const HTTP = /^https?:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?(?:[/?#][^\s]*)?$/i;
const MAILTO = /^mailto:[^\s@<>"'()]+@[^\s@<>"'()]+$/i;
const TEL = /^tel:\+?[0-9][0-9().-]{2,30}$/i;
const GORECELI = /^\/(?![/\\])[^\s\\]*$/;
const KONTROL = /[\u0000-\u0020\u007f-\u009f\u2028\u2029]/;

/**
 * Bağlantı güvenli mi: http(s), mailto, tel ya da sitenin kendi yolu ("/…"). `javascript:`, `data:` vb. yok;
 * kullanıcı bilgisi (`https://a@b`) ve boşluk/denetim karakteri yok. Sunucudaki `kb_baglanti_gecerli` ile aynı.
 */
export function baglantiGuvenli(h: unknown): h is string {
  if (typeof h !== "string" || h.length === 0 || h.length > GOVDE_SINIR.baglanti) return false;
  if (KONTROL.test(h)) return false;
  return HTTP.test(h) || MAILTO.test(h) || TEL.test(h) || GORECELI.test(h);
}

/**
 * Editöre yazılan adresi güvenli bağlantıya çevirir; olmuyorsa null.
 *   "ornek.com/x" → "https://ornek.com/x" · "ad@alan.com" → "mailto:ad@alan.com" · "/gundem/x" aynen
 *   Sitenin kendi adresi (siteKoku) göreli yola iner: alan adı değişse de bağlantı kırılmaz.
 */
export function baglantiDuzelt(girdi: string, siteKoku?: string | null): string | null {
  let s = String(girdi ?? "").trim();
  if (!s) return null;
  if (s.startsWith("/") && !s.startsWith("//")) return baglantiGuvenli(s) ? s : null;
  if (/^(mailto|tel):/i.test(s)) {
    s = s.replace(/^mailto:/i, "mailto:").replace(/^tel:/i, "tel:");
    if (s.startsWith("tel:")) s = s.replace(/\s+/g, "");
    return baglantiGuvenli(s) ? s : null;
  }
  if (s.startsWith("//")) s = "https:" + s;
  else if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:\/\//i.test(s)) {
    /* "ornek.com:8080/x" şema değil; "javascript:…", "data:…" vb. şema → reddedilir */
    if (!/^[A-Za-z0-9.-]+\.[A-Za-z]{2,}:[0-9]{1,5}(?:[/?#]|$)/.test(s)) return null;
    s = "https://" + s;
  } else if (!/^https?:\/\//i.test(s)) {
    if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(s)) {
      const m = "mailto:" + s;
      return baglantiGuvenli(m) ? m : null;
    }
    if (!/^[^\s/?#]+\.[^\s/?#]{2,}/.test(s)) return null;
    s = "https://" + s;
  }
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if ((u.protocol !== "http:" && u.protocol !== "https:") || u.username || u.password || !u.hostname) return null;
  if (siteKoku) {
    try {
      const k = new URL(siteKoku);
      if (k.host && k.host.toLowerCase() === u.host.toLowerCase()) {
        const yol = (u.pathname || "/") + u.search + u.hash;
        if (baglantiGuvenli(yol)) return yol;
      }
    } catch {
      /* site kökü bozuksa olduğu gibi */
    }
  }
  const h = u.href;
  return baglantiGuvenli(h) ? h : null;
}

/** Bağlantı sitenin dışına mı (yeni sekmede açılır) */
export function disBaglanti(h: string, siteKoku?: string | null): boolean {
  if (h.startsWith("/")) return false;
  if (!/^https?:/i.test(h)) return false;
  if (!siteKoku) return true;
  try {
    return new URL(h).host.toLowerCase() !== new URL(siteKoku).host.toLowerCase();
  } catch {
    return true;
  }
}

/* ══════════════════════════ PARÇALAR ══════════════════════════ */

function parca(t: string, b: boolean, i: boolean, a: string | undefined): Parca {
  const p: Parca = { t };
  if (b) p.b = true;
  if (i) p.i = true;
  if (a) p.a = a;
  return p;
}

function ayniBicim(x: Parca, y: Parca): boolean {
  return !!x.b === !!y.b && !!x.i === !!y.i && (x.a ?? "") === (y.a ?? "");
}

/** Boş parçaları atar, aynı biçimli komşuları birleştirir */
export function parcalariSadelestir(p: readonly Parca[]): Parca[] {
  const out: Parca[] = [];
  for (const x of p) {
    if (!x || typeof x.t !== "string" || x.t.length === 0) continue;
    const son = out[out.length - 1];
    if (son && ayniBicim(son, x)) son.t += x.t;
    else out.push(parca(x.t, !!x.b, !!x.i, x.a));
  }
  return out;
}

export function parcalarMetni(p: readonly Parca[]): string {
  return p.map((x) => x.t).join("");
}

/** Biçim var mı (yoksa `runs` yazılmaz; satır sonu da biçim sayılır: sitede <br> olur) */
export function bicimVar(p: readonly Parca[]): boolean {
  return p.some((x) => x.b || x.i || !!x.a || x.t.includes("\n"));
}

/** Ham `runs` → doğrulanmış parçalar; metinle uyuşmuyorsa ya da bozuksa null */
function parcalariOku(ham: unknown, metin: string): Parca[] | null {
  if (!Array.isArray(ham) || ham.length === 0 || ham.length > GOVDE_SINIR.parca) return null;
  const out: Parca[] = [];
  for (const x of ham) {
    if (!x || typeof x !== "object") return null;
    const o = x as Record<string, unknown>;
    if (typeof o.t !== "string" || o.t.length === 0) return null;
    const a = typeof o.a === "string" && baglantiGuvenli(o.a) ? o.a : undefined;
    out.push(parca(o.t, o.b === true, o.i === true, a));
  }
  const s = parcalariSadelestir(out);
  if (parcalarMetni(s) !== metin) return null;
  return bicimVar(s) ? s : null;
}

/* ══════════════════════════ OKUMA (VERİTABANINDAN) ══════════════════════════ */

const metinAl = (o: Record<string, unknown>): string => {
  const ham = typeof o.text === "string" ? o.text
    : typeof o.content === "string" ? o.content
    : typeof o.html === "string" ? o.html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ") : "";
  return ham;
};

/** Eski (biçimsiz) blokta tek satır sonu sitede boşluktu: editörde de boşluk olur */
const tekSatir = (s: string): string => s.replace(/\s*\n\s*/g, " ").replace(/[ \t]{2,}/g, " ").trim();

function metinBlokuOku(o: Record<string, unknown>, tur: "paragraph" | "quote"): ParagrafBlok | AlintiBlok | null {
  const ham = metinAl(o);
  const runs = parcalariOku(o.runs, ham);
  if (runs) {
    if (!ham.trim()) return null;
    const metin = ham.slice(0, GOVDE_SINIR.metin);
    if (metin !== ham) return { type: tur, text: tekSatir(metin) };
    return { type: tur, text: ham, runs };
  }
  const t = tekSatir(ham).slice(0, GOVDE_SINIR.metin);
  return t ? { type: tur, text: t } : null;
}

function listeOgesiOku(x: unknown): ListeOgesi | null {
  if (typeof x === "string") {
    const t = tekSatir(x);
    return t ? { text: t } : null;
  }
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const ham = metinAl(o);
  const runs = parcalariOku(o.runs, ham);
  if (runs && ham.trim()) return { text: ham, runs };
  const t = tekSatir(ham);
  return t ? { text: t } : null;
}

/** Listenin eski uygulamalar için düz metni */
export function listeMetni(items: readonly ListeOgesi[], sirali: boolean): string {
  return items.map((x, i) => `${sirali ? `${i + 1}.` : "•"} ${tekSatir(x.text)}`).join("\n");
}

export function liste(items: ListeOgesi[], sirali: boolean): ListeBlok {
  const l: ListeBlok = { type: "list", items, text: listeMetni(items, sirali) };
  if (sirali) l.ordered = true;
  return l;
}

const sayi = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n) : undefined;
};

const kisaMetin = (v: unknown, sinir: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = tekSatir(v).slice(0, sinir);
  return t || undefined;
};

/** 73: süre (saniye, en çok iki ondalık) ve bayt */
const sure = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : undefined;
};
const bayt = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 && n < 1e11 ? Math.round(n) : undefined;
};

function medyaOku(o: Record<string, unknown>, tip: "video" | "audio" | "file"): MedyaBlok[] {
  if (!kimlikGecerli(o.id)) return [];
  const id = o.id.toLowerCase();
  const key = medyaAnahtariGecerli(o.key) ? o.key : undefined;
  const mime = mimeGecerli(o.mime) ? o.mime : undefined;
  const cap = kisaMetin(o.caption, GOVDE_SINIR.altyazi);
  if (tip === "video") {
    const v: VideoBlok = { type: "video", id };
    if (key) v.key = key;
    if (mime) v.mime = mime;
    if (medyaAnahtariGecerli(o.poster)) v.poster = o.poster;
    const w = sayi(o.w), h = sayi(o.h);
    if (w && h) { v.w = w; v.h = h; }
    const s = sure(o.sure);
    if (s) v.sure = s;
    if (cap) v.caption = cap;
    return [v];
  }
  const ad = kisaMetin(o.ad, GOVDE_SINIR.dosyaAdi);
  if (tip === "audio") {
    const a: SesBlok = { type: "audio", id };
    if (key) a.key = key;
    if (mime) a.mime = mime;
    if (ad) a.ad = ad;
    const s = sure(o.sure);
    if (s) a.sure = s;
    if (cap) a.caption = cap;
    return [a];
  }
  const f: DosyaBlok = { type: "file", id };
  if (key) f.key = key;
  if (mime) f.mime = mime;
  if (ad) f.ad = ad;
  const b = bayt(o.boyut);
  if (b) f.boyut = b;
  if (cap) f.caption = cap;
  return [f];
}

function blokOku(x: unknown): GovdeBlok[] {
  if (typeof x === "string") {
    return x.split(/\n{2,}/).map(tekSatir).filter(Boolean).map((t) => ({ type: "paragraph" as const, text: t }));
  }
  if (!x || typeof x !== "object") return [];
  const o = x as Record<string, unknown>;
  const tip = typeof o.type === "string" ? o.type.toLowerCase() : "paragraph";
  switch (tip) {
    case "heading": case "header": case "h2": case "h3": case "h4": case "subheading": case "title": {
      const t = tekSatir(metinAl(o)).slice(0, GOVDE_SINIR.baslik);
      if (!t) return [];
      const seviye = o.level === 3 || o.level === "3" || tip === "h3" || tip === "h4" ? 3 : undefined;
      return [seviye ? { type: "heading", text: t, level: 3 } : { type: "heading", text: t }];
    }
    case "quote": case "blockquote": case "alinti": {
      const b = metinBlokuOku(o, "quote");
      return b ? [b] : [];
    }
    case "list": case "bullet": case "listitem": case "list_item": {
      const ham = Array.isArray(o.items) ? o.items : null;
      const items = (ham ?? [o]).map(listeOgesiOku).filter((v): v is ListeOgesi => !!v).slice(0, GOVDE_SINIR.listeOgesi);
      if (items.length === 0) return [];
      return [liste(items, o.ordered === true)];
    }
    case "image": {
      if (!kimlikGecerli(o.id)) return [];
      const g: GorselBlok = { type: "image", id: o.id.toLowerCase() };
      if (gorselAnahtariGecerli(o.key)) g.key = o.key;
      if (gorselAnahtariGecerli(o.kucuk)) g.kucuk = o.kucuk;
      const w = sayi(o.w), h = sayi(o.h);
      if (w && h) { g.w = w; g.h = h; }
      const alt = kisaMetin(o.alt, GOVDE_SINIR.alt), cap = kisaMetin(o.caption, GOVDE_SINIR.altyazi);
      if (alt) g.alt = alt;
      if (cap) g.caption = cap;
      return [g];
    }
    case "article": {
      return kimlikGecerli(o.id) ? [{ type: "article", id: o.id.toLowerCase() }] : [];
    }
    case "video": case "audio": case "file":
      return medyaOku(o, tip);
    case "divider": case "hr":
      return [{ type: "divider" }];
    default: {
      /* paragraph ve bilinmeyen metinli bloklar paragraf; metinsiz bilinmeyen (ör. botun "media" işareti) atlanır */
      const b = metinBlokuOku(o, "paragraph");
      return b ? [b] : [];
    }
  }
}

/**
 * Veritabanındaki gövde (her biçim) → doğrulanmış blok dizisi. Bozuk parça atılır, sayfa çökmez.
 * Tek nesne (`{"text": …}`), düz metin ve `blocks`/`content` sarmalı da okunur.
 */
export function govdeOku(ham: unknown): GovdeBlok[] {
  let dizi: unknown[] = [];
  if (Array.isArray(ham)) dizi = ham;
  else if (typeof ham === "string") dizi = [ham];
  else if (ham && typeof ham === "object") {
    const o = ham as Record<string, unknown>;
    const ic = ["blocks", "bloklar", "content", "icerik"].map((k) => o[k]).find(Array.isArray);
    dizi = Array.isArray(ic) ? ic : [o];
  }
  const out: GovdeBlok[] = [];
  let gorsel = 0, kart = 0, video = 0, ses = 0, dosya = 0;
  for (const x of dizi) {
    for (const b of blokOku(x)) {
      if (b.type === "image" && ++gorsel > GOVDE_SINIR.gorsel) continue;
      if (b.type === "article" && ++kart > GOVDE_SINIR.haberKarti) continue;
      if (b.type === "video" && ++video > GOVDE_SINIR.video) continue;
      if (b.type === "audio" && ++ses > GOVDE_SINIR.ses) continue;
      if (b.type === "file" && ++dosya > GOVDE_SINIR.dosya) continue;
      out.push(b);
      if (out.length >= GOVDE_SINIR.blok) return out;
    }
  }
  return out;
}

/* ══════════════════════════ DÜZ METİN ══════════════════════════ */

/** Bloğun okunan (sesli anlatım, arama) parçaları, sayfadaki sırayla: liste maddeleri ayrı ayrı */
export function okunanParcalar(b: GovdeBlok): string[] {
  switch (b.type) {
    case "paragraph": case "quote": case "heading": return b.text.trim() ? [b.text] : [];
    case "list": return b.items.map((x) => x.text).filter((t) => t.trim());
    default: return [];
  }
}

/** Düz metin: bloklar boş satırla, liste maddeleri satır satır */
export function govdeDuzMetin(bloklar: readonly GovdeBlok[]): string {
  return bloklar
    .map((b) => (b.type === "list" ? b.items.map((x) => x.text).join("\n") : okunanParcalar(b).join("\n")))
    .filter((t) => t.trim())
    .join("\n\n");
}

export function govdeKelimeSayisi(bloklar: readonly GovdeBlok[]): number {
  return govdeDuzMetin(bloklar).split(/\s+/).filter(Boolean).length;
}

/* ══════════════════════════ SATIR İÇİ İŞARETLER ══════════════════════════ */

const HARF = /[\p{L}\p{N}]/u;

function isaretAyristir(s: string, b: boolean, i: boolean, a: string | undefined, out: Parca[]): void {
  let tampon = "";
  const bosalt = () => {
    if (tampon) { out.push(parca(tampon, b, i, a)); tampon = ""; }
  };
  let k = 0;
  while (k < s.length) {
    const c = s[k]!;
    if (c === "\\" && k + 1 < s.length && /[\\*_[\]()]/.test(s[k + 1]!)) {
      tampon += s[k + 1];
      k += 2;
      continue;
    }
    if (c === "[" && a === undefined) {
      const m = /^\[((?:\\.|[^\]\\])+)\]\(([^()\s]+)\)/.exec(s.slice(k));
      if (m) {
        bosalt();
        isaretAyristir(m[1]!, b, i, baglantiGuvenli(m[2]) ? m[2] : undefined, out);
        k += m[0].length;
        continue;
      }
    }
    if (s.startsWith("***", k) && !b && !i) {
      const son = s.indexOf("***", k + 3);
      if (son > k + 3 && !/\s/.test(s[k + 3]!) && !/\s/.test(s[son - 1]!)) {
        bosalt();
        isaretAyristir(s.slice(k + 3, son), true, true, a, out);
        k = son + 3;
        continue;
      }
    }
    if (s.startsWith("**", k) && !b) {
      const son = s.indexOf("**", k + 2);
      if (son > k + 2 && !/\s/.test(s[k + 2]!) && !/\s/.test(s[son - 1]!)) {
        bosalt();
        isaretAyristir(s.slice(k + 2, son), true, i, a, out);
        k = son + 2;
        continue;
      }
    }
    if ((c === "*" || c === "_") && !i && !(c === "*" && s[k + 1] === "*")) {
      const once = k > 0 ? s[k - 1]! : " ";
      if (!(c === "_" && HARF.test(once))) {
        let son = -1;
        for (let j = k + 1; j < s.length; j++) {
          if (s[j] === "\\") { j++; continue; }
          if (s[j] === c && !(c === "*" && (s[j + 1] === "*" || s[j - 1] === "*"))) { son = j; break; }
        }
        if (son > k + 1 && !/\s/.test(s[k + 1]!) && !/\s/.test(s[son - 1]!)
            && !(c === "_" && HARF.test(s[son + 1] ?? " "))) {
          bosalt();
          isaretAyristir(s.slice(k + 1, son), b, true, a, out);
          k = son + 1;
          continue;
        }
      }
    }
    tampon += c;
    k++;
  }
  bosalt();
}

/** "**kalın**, *italik*, [bağlantı](https://…)" → parçalar (güvensiz bağlantı düz metin kalır) */
export function satirIciAyristir(s: string): Parca[] {
  const out: Parca[] = [];
  isaretAyristir(s, false, false, undefined, out);
  return parcalariSadelestir(out);
}

function kacis(t: string): string {
  let o = "";
  for (let k = 0; k < t.length; k++) {
    const c = t[k]!;
    if (c === "\\" || c === "*" || c === "[" || c === "]") o += "\\" + c;
    else if (c === "_" && !(HARF.test(t[k - 1] ?? " ") && HARF.test(t[k + 1] ?? " "))) o += "\\_";
    else o += c;
  }
  return o;
}

function parcaMd(p: Parca): string {
  if (!p.t.trim()) return p.t;
  const bas = /^\s*/.exec(p.t)![0], son = /\s*$/.exec(p.t)![0];
  let ic = p.t.slice(bas.length, p.t.length - son.length);
  if (ic) {
    ic = kacis(ic);
    if (p.b && p.i) ic = `***${ic}***`;
    else if (p.b) ic = `**${ic}**`;
    else if (p.i) ic = `*${ic}*`;
    if (p.a) ic = `[${ic}](${p.a.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
  }
  return bas + ic + son;
}

/** Parçalar → işaretli metin (yapay zekâ çevirisi ve çeviri alanı için) */
export function parcalarMd(p: readonly Parca[] | undefined, metin: string): string {
  if (!p || p.length === 0) return kacis(metin);
  return p.map(parcaMd).join("");
}

/* ══════════════════════════ İŞARETLİ METİN (ÇEVİRİ) ══════════════════════════ */

/** Görsel, haber kartı, ayırıcı, video, ses ve dosyanın çeviri metnindeki yer tutucusu: "[[görsel 1]]" */
export function yerTutucu(b: GovdeBlok, sira: number): string {
  const ad = b.type === "image" ? "görsel" : b.type === "article" ? "haber" : b.type === "video" ? "video"
    : b.type === "audio" ? "ses" : b.type === "file" ? "dosya" : "ayırıcı";
  return `[[${ad} ${sira}]]`;
}

const metinsiz = (b: GovdeBlok): b is GorselBlok | HaberKartiBlok | AyiriciBlok | MedyaBlok =>
  b.type === "image" || b.type === "article" || b.type === "divider" || b.type === "video" || b.type === "audio" || b.type === "file";

/**
 * Bloklar → işaretli metin: "## başlık", "> alıntı", "- madde", "**kalın**", "[bağlantı](…)"; görsel, kart ve
 * ayırıcı "[[görsel 1]]" yer tutucusu (çeviride yerini korur). Yapay zekâ çevirisine ve çeviri alanına gider.
 */
export function govdeMd(bloklar: readonly GovdeBlok[]): string {
  let n = 0;
  return bloklar.map((b) => {
    switch (b.type) {
      case "paragraph": return parcalarMd(b.runs, b.text);
      case "heading": return `${b.level === 3 ? "###" : "##"} ${kacis(b.text)}`;
      case "quote": return parcalarMd(b.runs, b.text).split("\n").map((s) => `> ${s}`).join("\n");
      case "list": return b.items.map((x, i) => `${b.ordered ? `${i + 1}.` : "-"} ${parcalarMd(x.runs, x.text).replace(/\n/g, " ")}`).join("\n");
      default: return yerTutucu(b, ++n);
    }
  }).filter(Boolean).join("\n\n");
}

const YER_TUTUCU = /^\[\[[^\]\n]*?(\d{1,3})\]\]$/;

function metinBlogu(s: string, tur: "paragraph" | "quote"): ParagrafBlok | AlintiBlok | null {
  const p = satirIciAyristir(s);
  const t = parcalarMetni(p);
  if (!t.trim()) return null;
  return bicimVar(p) ? { type: tur, text: t, runs: p } : { type: tur, text: t };
}

function ogeOku(s: string): ListeOgesi | null {
  const p = satirIciAyristir(s.trim());
  const t = parcalarMetni(p);
  if (!t.trim()) return null;
  return bicimVar(p) ? { text: t, runs: p } : { text: t };
}

/**
 * İşaretli metin → bloklar. "[[… n]]" satırı `yer(n)` ile çözülür (çeviride özgün gövdenin n. görseli/kartı);
 * yer verilmezse ya da bulunmazsa atlanır.
 */
export function mdGovde(metin: string, yer?: (n: number) => GovdeBlok | null): GovdeBlok[] {
  const out: GovdeBlok[] = [];
  for (const ham of String(metin ?? "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/)) {
    const parca = ham.trim();
    if (!parca) continue;
    const yt = YER_TUTUCU.exec(parca);
    if (yt) {
      const b = yer?.(Number(yt[1]));
      if (b) out.push(b);
      continue;
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(parca)) { out.push({ type: "divider" }); continue; }
    const satirlar = parca.split("\n").map((s) => s.trim()).filter(Boolean);
    const bas = /^(#{1,6})\s+(.+)$/.exec(parca);
    if (bas && satirlar.length === 1) {
      const t = tekSatir(parcalarMetni(satirIciAyristir(bas[2]!))).slice(0, GOVDE_SINIR.baslik);
      if (t) out.push(bas[1]!.length >= 3 ? { type: "heading", text: t, level: 3 } : { type: "heading", text: t });
      continue;
    }
    if (satirlar.every((s) => /^>/.test(s))) {
      const b = metinBlogu(satirlar.map((s) => s.replace(/^>\s?/, "")).join(" "), "quote");
      if (b) out.push(b);
      continue;
    }
    if (satirlar.length > 0 && satirlar.every((s) => /^[-*•]\s+/.test(s))) {
      const items = satirlar.map((s) => ogeOku(s.replace(/^[-*•]\s+/, ""))).filter((v): v is ListeOgesi => !!v);
      if (items.length) out.push(liste(items, false));
      continue;
    }
    if (satirlar.length > 0 && satirlar.every((s) => /^\d{1,3}[.)]\s+/.test(s))) {
      const items = satirlar.map((s) => ogeOku(s.replace(/^\d{1,3}[.)]\s+/, ""))).filter((v): v is ListeOgesi => !!v);
      if (items.length) out.push(liste(items, true));
      continue;
    }
    const b = metinBlogu(satirlar.join(" "), "paragraph");
    if (b) out.push(b);
  }
  return out;
}

/**
 * Çeviri gövdesi: çeviri metni (işaretli ya da düz) + özgün gövdenin görselleri, kartları, ayırıcıları.
 * Yer tutucusu olan yerinde durur; olmayan (yapay zekâ düşürdüyse ya da düz çeviri) özgündeki ORANLA yerleşir:
 * özgünde k. metin bloğundan sonra geliyorsa çeviride ⌊k·m/t⌉. bloktan sonra.
 */
export function ceviriGovdesi(ceviri: string, ozgun: readonly GovdeBlok[]): GovdeBlok[] {
  const ekler = ozgun.filter(metinsiz);
  const kullanilan = new Set<number>();
  const bloklar = mdGovde(ceviri, (n) => {
    const b = ekler[n - 1];
    if (!b || kullanilan.has(n - 1)) return null;
    kullanilan.add(n - 1);
    return b;
  });
  if (kullanilan.size === ekler.length) return bloklar;
  const t = ozgun.filter((b) => !metinsiz(b)).length;
  const m = bloklar.filter((b) => !metinsiz(b)).length;
  /* özgünde her ekin önündeki metin bloğu sayısı */
  const yerler: { b: GovdeBlok; k: number }[] = [];
  let sayac = 0, ek = 0;
  for (const b of ozgun) {
    if (!metinsiz(b)) { sayac++; continue; }
    if (!kullanilan.has(ek)) yerler.push({ b, k: sayac });
    ek++;
  }
  const out: GovdeBlok[] = [];
  let metinSirasi = 0;
  const hedef = (k: number) => (t === 0 ? m : Math.min(m, Math.round((k * m) / t)));
  const bekleyen = [...yerler];
  const dok = () => {
    while (bekleyen.length && hedef(bekleyen[0]!.k) <= metinSirasi) out.push(bekleyen.shift()!.b);
  };
  dok();
  for (const b of bloklar) {
    out.push(b);
    if (!metinsiz(b)) { metinSirasi++; dok(); }
  }
  for (const y of bekleyen) out.push(y.b);
  return out;
}

/* ══════════════════════════ ESKİ İŞARETLER ══════════════════════════ */

/*
 * 58 öncesi araç çubuğu metne "**kalın**", "_italik_", "[metin](https://)", "> Alıntı", "- madde" ekliyordu; site
 * bunları düz yazı olarak gösteriyordu. Editör bu işaretleri bulunca "Biçime dönüştür" önerir (kendiliğinden değil).
 */
const ESKI_SATIR_ICI = /\*\*[^*\s][^*]*\*\*|(?:^|[^\p{L}\p{N}_])_[^_\s][^_]*_(?![\p{L}\p{N}])|\[[^\]\n]+\]\((?:https?:\/\/|\/)[^()\s]*\)/u;

export function eskiIsaretVar(bloklar: readonly GovdeBlok[]): boolean {
  return bloklar.some((b) => {
    if (b.type === "paragraph" && !b.runs) return ESKI_SATIR_ICI.test(b.text) || /^(?:>\s|[-•]\s)/.test(b.text);
    if (b.type === "quote" && !b.runs) return ESKI_SATIR_ICI.test(b.text);
    return false;
  });
}

/** Eski işaretleri biçime çevirir: satır içi işaretler parçaya, "> " alıntıya, "- " satırları listeye */
export function eskiIsaretleriCevir(bloklar: readonly GovdeBlok[]): GovdeBlok[] {
  const out: GovdeBlok[] = [];
  for (const b of bloklar) {
    if ((b.type !== "paragraph" && b.type !== "quote") || b.runs) { out.push(b); continue; }
    let t = b.text, tur: "paragraph" | "quote" = b.type;
    if (tur === "paragraph" && /^>\s/.test(t)) { tur = "quote"; t = t.replace(/^>\s+/, ""); }
    if (tur === "paragraph" && /^[-•]\s/.test(t)) {
      const items = t.split(/\s+[-•]\s+(?=\S)/).map((s, i) => ogeOku(i === 0 ? s.replace(/^[-•]\s+/, "") : s))
        .filter((v): v is ListeOgesi => !!v);
      if (items.length) { out.push(liste(items, false)); continue; }
    }
    const yeni = metinBlogu(t, tur);
    if (yeni) out.push(yeni);
  }
  return out;
}

/* ══════════════════════════ ÖZET BİLGİLER ══════════════════════════ */

export function gorselKimlikleri(bloklar: readonly GovdeBlok[]): string[] {
  return bloklar.filter((b): b is GorselBlok => b.type === "image").map((b) => b.id);
}

/** 73: habere yüklenmiş bütün ekler (görsel, video, ses, dosya) — başka haberden yapıştırılan ek bağlanamaz */
export function ekKimlikleri(bloklar: readonly GovdeBlok[]): string[] {
  return bloklar.filter((b): b is GorselBlok | MedyaBlok => b.type === "image" || b.type === "video" || b.type === "audio" || b.type === "file")
    .map((b) => b.id);
}

/** 73: "4,2 MB" · "830 KB" */
export function boyutMetni(b: number | undefined): string {
  if (!b || b <= 0) return "";
  if (b >= 1048576) return `${(b / 1048576).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(b / 1024)).toLocaleString("tr-TR")} KB`;
}

/** 73: "3:05" · "1:02:09" */
export function sureMetni(s: number | undefined): string {
  if (!s || s <= 0) return "";
  const t = Math.round(s), sa = Math.floor(t / 3600), dk = Math.floor((t % 3600) / 60), sn = t % 60;
  const iki = (n: number) => String(n).padStart(2, "0");
  return sa ? `${sa}:${iki(dk)}:${iki(sn)}` : `${dk}:${iki(sn)}`;
}

/** 73: dosya adının uzantısı ("PDF", "TXT") */
export function dosyaUzantisi(ad: string | undefined, key?: string): string {
  const m = /\.([A-Za-z0-9]{1,6})$/.exec(ad || key || "");
  return m ? m[1]!.toUpperCase() : "";
}

export function haberKimlikleri(bloklar: readonly GovdeBlok[]): string[] {
  return [...new Set(bloklar.filter((b): b is HaberKartiBlok => b.type === "article").map((b) => b.id))];
}
