/**
 * 73 — X gönderisinin özetini süzer (saf; test-x-ayristir.ts sınıyor). Kaynak: X'in gömme hizmetinin yanıtı
 * (`tweet-result`). Yanıttaki hiçbir alan olduğu gibi geçmez:
 *   • metin düz metindir (HTML kaçışları çözülür), bağlantılar yalnız https; t.co kısaltması yerine X'in verdiği
 *     görünen adres yazılır, hedefi asıl adrestir; medya bağlantısı metinden çıkar;
 *   • görseller yalnız X'in görsel sunucusundan (https://pbs.twimg.com/…);
 *   • hassas işaretli gönderide medya verilmez (metin ve "X'te aç" kalır).
 */

export interface XParca { t: string; a?: string }
export interface XFotograf { url: string; w: number | null; h: number | null }
export interface XGonderisi {
  no: string;
  ad: string;
  kullanici: string;
  avatar: string | null;
  dogrulanmis: boolean;
  /** düz metin (okunan hâli) */
  metin: string;
  /** metin parçaları; bağlantılı olanın hedefi `a` */
  parcalar: XParca[];
  tarih: string | null;
  fotograflar: XFotograf[];
  video: { kapak: string; w: number | null; h: number | null } | null;
  adres: string;
  alinti: { ad: string; kullanici: string; metin: string } | null;
}

const X_NO = /^[1-9][0-9]{0,18}$/;
const X_AD = /^[A-Za-z0-9_]{1,15}$/;
const GORSEL = /^https:\/\/pbs\.twimg\.com\/[A-Za-z0-9_./%-]{1,300}(\?[A-Za-z0-9_=&.-]{0,100})?$/;

export function xNoGecerli(no: unknown): no is string {
  return typeof no === "string" && X_NO.test(no);
}

const nesne = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const dizi = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const metinAl = (v: unknown, sinir: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, sinir) : "");
const olcu = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 100000 ? Math.round(v) : null);

function kacisCoz(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, k: string) => ({ amp: "&", lt: "<", gt: ">", quot: "\"", "#39": "'", apos: "'" })[k] ?? "");
}

function gorsel(v: unknown): string | null {
  return typeof v === "string" && GORSEL.test(v) && !v.includes("..") ? v : null;
}

function httpsBaglanti(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 2048) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname ? u.href : null;
  } catch {
    return null;
  }
}

interface Varlik { bas: number; son: number; t: string; a?: string; at?: true }

/** Metin ve varlıklar → parçalar (dizinler kod noktası cinsinden; X'in görüntü aralığı uygulanır) */
function parcala(ham: Record<string, unknown>): XParca[] {
  const kaynak = typeof ham.text === "string" ? ham.text.slice(0, 4000) : typeof ham.full_text === "string" ? ham.full_text.slice(0, 4000) : "";
  const kod = Array.from(kaynak);
  const aralik = dizi(ham.display_text_range);
  const bas0 = typeof aralik[0] === "number" ? Math.max(0, Math.min(kod.length, aralik[0] as number)) : 0;
  const son0 = typeof aralik[1] === "number" ? Math.max(bas0, Math.min(kod.length, aralik[1] as number)) : kod.length;
  const e = nesne(ham.entities) ?? {};
  const varliklar: Varlik[] = [];
  const dizin = (o: Record<string, unknown>): [number, number] | null => {
    const d = dizi(o.indices);
    const a = d[0], b = d[1];
    return typeof a === "number" && typeof b === "number" && a >= 0 && b > a && b <= kod.length ? [a, b] : null;
  };
  for (const x of dizi(e.urls)) {
    const o = nesne(x); if (!o) continue;
    const i = dizin(o); if (!i) continue;
    const hedef = httpsBaglanti(o.expanded_url);
    const gorunen = metinAl(o.display_url, 120);
    varliklar.push({ bas: i[0], son: i[1], t: gorunen || (hedef ?? ""), a: hedef ?? undefined });
  }
  for (const x of dizi(e.user_mentions)) {
    const o = nesne(x); if (!o) continue;
    const i = dizin(o); if (!i) continue;
    const ad = typeof o.screen_name === "string" && X_AD.test(o.screen_name) ? o.screen_name : null;
    if (ad) varliklar.push({ bas: i[0], son: i[1], t: `@${ad}`, a: `https://x.com/${ad}` });
  }
  for (const x of dizi(e.hashtags)) {
    const o = nesne(x); if (!o) continue;
    const i = dizin(o); if (!i) continue;
    const t = metinAl(o.text, 100);
    if (t && !/[\s#/?]/.test(t)) varliklar.push({ bas: i[0], son: i[1], t: `#${t}`, a: `https://x.com/hashtag/${encodeURIComponent(t)}` });
  }
  /* medya bağlantısı (t.co) metinden çıkar */
  for (const x of dizi(e.media)) {
    const o = nesne(x); if (!o) continue;
    const i = dizin(o); if (i) varliklar.push({ bas: i[0], son: i[1], t: "", at: true });
  }
  varliklar.sort((p, q) => p.bas - q.bas);
  const out: XParca[] = [];
  let k = bas0;
  const ekle = (t: string, a?: string) => {
    if (!t) return;
    const son = out[out.length - 1];
    if (son && !son.a && !a) son.t += t;
    else out.push(a ? { t, a } : { t });
  };
  for (const v of varliklar) {
    if (v.bas < k || v.bas >= son0) continue;
    ekle(kacisCoz(kod.slice(k, v.bas).join("")));
    if (!v.at) ekle(v.t || kacisCoz(kod.slice(v.bas, v.son).join("")), v.a);
    k = v.son;
  }
  if (k < son0) ekle(kacisCoz(kod.slice(k, son0).join("")));
  /* baştaki ve sondaki boşluk */
  if (out.length) {
    out[0]!.t = out[0]!.t.replace(/^\s+/, "");
    out[out.length - 1]!.t = out[out.length - 1]!.t.replace(/\s+$/, "");
  }
  return out.filter((p) => p.t.length > 0).slice(0, 200);
}

export function xGonderisiAyristir(ham: unknown, no: string): XGonderisi | null {
  const o = nesne(ham);
  if (!o || !xNoGecerli(no)) return null;
  if (typeof o.__typename === "string" && o.__typename !== "Tweet") return null;
  if (o.id_str !== no) return null;
  const u = nesne(o.user);
  const kullanici = u && typeof u.screen_name === "string" && X_AD.test(u.screen_name) ? u.screen_name : null;
  if (!u || !kullanici) return null;
  const ad = metinAl(u.name, 80) || kullanici;
  const avatarHam = gorsel(u.profile_image_url_https);
  const avatar = avatarHam ? avatarHam.replace(/_normal(\.[a-z]{3,4})$/i, "_bigger$1") : null;
  const parcalar = parcala(o);
  const metin = parcalar.map((p) => p.t).join("");
  const tarihHam = typeof o.created_at === "string" ? Date.parse(o.created_at) : NaN;
  const hassas = o.possibly_sensitive === true;
  const fotograflar: XFotograf[] = [];
  let video: XGonderisi["video"] = null;
  if (!hassas) {
    for (const x of dizi(o.mediaDetails).slice(0, 4)) {
      const m = nesne(x); if (!m) continue;
      const url = gorsel(m.media_url_https);
      if (!url) continue;
      const bilgi = nesne(m.original_info) ?? {};
      const w = olcu(bilgi.width), h = olcu(bilgi.height);
      if (m.type === "photo") fotograflar.push({ url: url.includes("?") ? url : `${url}?name=medium`, w, h });
      else if ((m.type === "video" || m.type === "animated_gif") && !video) video = { kapak: url, w, h };
    }
  }
  let alinti: XGonderisi["alinti"] = null;
  const q = nesne(o.quoted_tweet);
  const qu = q ? nesne(q.user) : null;
  if (q && qu && typeof qu.screen_name === "string" && X_AD.test(qu.screen_name)) {
    const qm = metinAl(kacisCoz(typeof q.text === "string" ? q.text : ""), 600).replace(/\s*https:\/\/t\.co\/[A-Za-z0-9]+\s*$/u, "");
    alinti = { ad: metinAl(qu.name, 80) || qu.screen_name, kullanici: qu.screen_name, metin: qm };
  }
  if (!metin && !fotograflar.length && !video) return null;
  return {
    no, ad, kullanici, avatar,
    dogrulanmis: u.is_blue_verified === true || u.verified === true,
    metin, parcalar,
    tarih: Number.isFinite(tarihHam) ? new Date(tarihHam).toISOString() : null,
    fotograflar, video,
    adres: `https://x.com/${kullanici}/status/${no}`,
    alinti,
  };
}
