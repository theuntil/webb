import { NextResponse } from "next/server";
import { getSiteSettings } from "@/lib/settings";
import { assetUrl } from "@/lib/media";

/* ══════════════════════════════════════════════════════════════
   MARKA LOGOSU — SABİT ADRES, POSTAYA UYGUN PNG

   `GET /api/marka-logo` panelde seçili site logosunu döndürür
   (`?tema=dark` koyu karşılığı). Postaların başı bu adresi
   kullanıyor; mail servisinin bildiği tek adres site adresi,
   panelden logo değişince postalar da değişiyor.

   ┌─ POSTADA LOGO YERİNE "Kuzeybatı Haber" YAZIYORDU ⚠️ ─────────┐
   │ Bu uç CDN'deki dosyaya YÖNLENDİRİYORDU. Site logosu SVG      │
   │ (ya da WebP) olunca Gmail ve Outlook görseli hiç çizmiyor,   │
   │ yerine `alt` metnini — marka adını — basıyordu. SVG'yi posta │
   │ istemcilerinin çoğu desteklemiyor.                            │
   │                                                                │
   │ Artık logo sunucuda PNG'ye çevriliyor (sharp; 3x yükseklik — │
   │ retina ekranda net) ve DOĞRUDAN dönüyor. Çevrilen görsel      │
   │ bellekte tutuluyor; Gmail'in görsel vekili de önbellekliyor,  │
   │ her posta açılışı siteye istek değil.                         │
   │                                                                │
   │ ⚠ sharp yoksa (isteğe bağlı paket kurulamadıysa): logo zaten │
   │   PNG/JPEG/GIF ise olduğu gibi geçiyor; değilse eski davranış │
   │   (CDN'ye yönlendirme).                                        │
   └────────────────────────────────────────────────────────────────┘

   ⚠ AÇIK TEMA LOGOSU varsayılan: posta gövdesi beyaz zeminli; koyu
     tema logosu (açık renkli çizim) orada görünmez olurdu.
   ⚠ LOGO TANIMSIZSA 404 — 1x1 saydam piksel değil: "logo yüklendi
     ama görünmüyor" gibi davranıp sorunu gizlerdi.
   ══════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Postada 30 px gösteriliyor; 3 katı retina için yeterli */
const YUKSEKLIK = 90;
const EN_FAZLA_GENISLIK = 900;
const ONBELLEK_MS = 10 * 60_000;
const EN_FAZLA_BAYT = 5 * 1024 * 1024;

type Kayit = { png: Buffer; zaman: number };
const onbellek = new Map<string, Kayit>();

async function pngYap(adres: string): Promise<Buffer | null> {
  const yanit = await fetch(adres, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!yanit.ok) return null;
  const tur = (yanit.headers.get("content-type") ?? "").toLowerCase();
  const ham = Buffer.from(await yanit.arrayBuffer());
  if (ham.length === 0 || ham.length > EN_FAZLA_BAYT) return null;

  try {
    const sharp = (await import("sharp")).default;
    const svg = tur.includes("svg") || /\.svg(\?|$)/i.test(adres);
    /*
     * ⚠ SVG ÇÖZÜNÜRLÜĞÜ. sharp SVG'yi 72 dpi'de çiziyor; küçük
     *   bir görünüm kutusu (örn. 160×40) büyütülünce bulanıklaşırdı.
     *   Yoğunluk, çizim hedef yüksekliğin iki katını verecek kadar.
     */
    let yogunluk = 72;
    if (svg) {
      const m = await sharp(ham).metadata();
      const h = m.height ?? YUKSEKLIK;
      yogunluk = Math.min(2400, Math.max(72, Math.ceil((72 * YUKSEKLIK * 2) / Math.max(1, h))));
    }
    return await sharp(ham, svg ? { density: yogunluk } : undefined)
      .resize({ height: YUKSEKLIK, width: EN_FAZLA_GENISLIK, fit: "inside", withoutEnlargement: !svg })
      .png({ compressionLevel: 9, palette: false })
      .toBuffer();
  } catch {
    /* sharp yok ya da dosya çözülemedi: posta istemcilerinin okuduğu biçimse olduğu gibi */
    if (/image\/(png|jpe?g|gif)/.test(tur)) return ham;
    return null;
  }
}

export async function GET(istek: Request) {
  const tema = new URL(istek.url).searchParams.get("tema") === "dark" ? "dark" : "light";
  const ayar = await getSiteSettings();

  const anahtar = tema === "dark"
    ? (ayar.logo_dark_key ?? ayar.logo_light_key)
    : (ayar.logo_light_key ?? ayar.logo_dark_key);

  const adres = assetUrl(anahtar ?? null);
  if (!adres) {
    return new NextResponse("logo tanimsiz", { status: 404 });
  }

  const anahtarOnbellek = `${tema}|${adres}`;
  const simdi = Date.now();
  let kayit = onbellek.get(anahtarOnbellek);
  if (!kayit || simdi - kayit.zaman > ONBELLEK_MS) {
    const png = await pngYap(adres).catch(() => null);
    if (png) {
      kayit = { png, zaman: simdi };
      onbellek.set(anahtarOnbellek, kayit);
      /* Logo değişince eski anahtarlar birikmesin */
      if (onbellek.size > 8) {
        for (const [k, v] of onbellek) if (simdi - v.zaman > ONBELLEK_MS || onbellek.size > 8) onbellek.delete(k);
      }
    } else if (!kayit) {
      /* Çevrilemedi: en azından tarayıcıda açılan istemciler görsün */
      return NextResponse.redirect(adres, {
        status: 302,
        headers: { "Cache-Control": "public, max-age=600" },
      });
    }
  }

  return new NextResponse(new Uint8Array(kayit.png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(kayit.png.length),
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
