/* ══════════════════════════════════════════════════════════════
   INSTAGRAM GÖNDERİSİ — GÖRSEL ADRESİNİ AYIKLAMA (50)

   Saf işlevler (ağa çıkmaz): gönderinin herkese açık gömme
   sayfasından (`/p/<kod>/embed/`) medya görselinin adresi bulunuyor.
   Ağ ve önbellek `ig-onizleme.ts`te (yalnız sunucu); bu dosya
   sınanabilsin diye ayrı.

   ⚠ YALNIZ INSTAGRAM'IN GÖRSEL SUNUCULARI. Sayfadan çıkan adres
     `*.cdninstagram.com` ya da `*.fbcdn.net` değilse kullanılmıyor:
     sunucumuz başka bir adrese istek atmaya yönlendirilemez.

   Yönetim panelinde (kuzeybati-admin › src/lib/ig-ayristir.ts) aynı
   dosyanın kopyası var; biri değişirse öbürü de.
   ══════════════════════════════════════════════════════════════ */

const KOD = /^[A-Za-z0-9_-]{5,64}$/;
const IZINLI_SUNUCU = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i;

/** Gönderi kodu (instagram.com/p/<kod>) biçimce geçerli mi */
export function igKoduGecerli(kod: unknown): kod is string {
  return typeof kod === "string" && KOD.test(kod);
}

/** HTML öznitelik değerindeki kaçışları çöz (&amp; → &, &#x2F; → /, &#47; → /) */
export function htmlKacisCoz(s: string): string {
  return s
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d{1,7});/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** Adres Instagram'ın görsel sunucularından biri mi (yalnız https) */
export function igGorselAdresiIzinli(adres: string): boolean {
  try {
    const u = new URL(adres);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && IZINLI_SUNUCU.test(u.hostname);
  } catch {
    return false;
  }
}

function oznitelik(etiket: string, ad: string): string | null {
  const m = new RegExp(`\\s${ad}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(etiket);
  return m ? (m[2] ?? m[3] ?? null) : null;
}

/**
 * Gömme sayfasındaki medya görseli. Önce `EmbeddedMediaImage` sınıflı
 * görsel (gönderinin kendisi), yoksa `og:image`. İzinli sunucuda
 * olmayan aday atlanıyor.
 */
export function igGorselAdresiCoz(html: string): string | null {
  if (typeof html !== "string" || !html) return null;
  const adaylar: string[] = [];
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const etiket = m[0];
    const sinif = oznitelik(etiket, "class") ?? "";
    if (!/\bEmbeddedMediaImage\b/.test(sinif)) continue;
    const src = oznitelik(etiket, "src");
    if (src) adaylar.push(src);
  }
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const etiket = m[0];
    const ozellik = oznitelik(etiket, "property") ?? oznitelik(etiket, "name") ?? "";
    if (ozellik.toLowerCase() !== "og:image") continue;
    const icerik = oznitelik(etiket, "content");
    if (icerik) adaylar.push(icerik);
  }
  for (const a of adaylar) {
    const adres = htmlKacisCoz(a.trim());
    if (igGorselAdresiIzinli(adres)) return adres;
  }
  return null;
}

/** Görsel türü kabul ediliyor mu (yalnız resim biçimleri; SVG yok) */
export function igGorselTuruIzinli(tur: string | null): boolean {
  return !!tur && /^image\/(jpeg|png|webp|gif|avif)(;|$)/i.test(tur.trim());
}
