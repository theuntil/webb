import { NextResponse, type NextRequest } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { dilKodlari, href } from "@/i18n/config";
import { dilKaydi, dilKaydiniTazele } from "@/i18n/kayit-sunucu";
import { yenilemeSirri } from "@/lib/yapilandirma/ayar";
import { icSirDogru } from "@/lib/yapilandirma/ic";
import { jsonGovde } from "@/lib/govde";

/**
 * Bot bir haberi yazdıktan sonra burayı çağırır; ISR önbelleği
 * 60 saniyeyi beklemeden tazelenir.
 *
 *   POST /api/revalidate
 *   { "secret": "...", "slug": "deprem-haberi" }
 *
 * Sır SABİT ZAMANLI karşılaştırılıyor: normal !== karşılaştırması
 * ilk farklı karakterde döner ve zamanlama ölçülerek sır karakter
 * karakter tahmin edilebilir.
 */
/*
 * ┌─ UZUNLUK DA SIZDIRMAMALI ⚠️ ───────────────────────────────┐
 * │ `if (a.length !== b.length) return false` erken dönüyordu: │
 * │ karşılaştırma sabit zamanlı olsa bile UZUNLUK bir kehanet  │
 * │ veriyordu. Saldırgan 1, 2, 3… karakter deneyerek sırrın    │
 * │ kaç karakter olduğunu öğreniyor, çevrimdışı tahmin alanını │
 * │ daraltıyordu.                                                │
 * │                                                              │
 * │ Artık iki değerin SHA-256 özeti karşılaştırılıyor: özetler │
 * │ her zaman 32 bayt, yani uzunluk farkı gözlenemiyor.        │
 * │ `timingSafeEqual` da gerçek sabit zamanlı karşılaştırma.   │
 * └──────────────────────────────────────────────────────────────┘
 */
function safeEqual(a: string, b: string) {
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb);
}

/**
 * ⚠ `paths` SINIRLI. Önce `for (const p of body.paths ?? [])`
 * sınırsızdı: bir milyon elemanlı dizi sunucuyu `revalidatePath`
 * çağrılarıyla kilitliyordu. Botun bir turda tazelediği yol
 * sayısı onlarla ölçülür; 200 fazlasıyla yeter.
 */
const EN_FAZLA_YOL = 200;

/**
 * Tazelenecek yol SİTE İÇİNDE mi?
 *
 * `revalidatePath` keyfi dizge alıyor; şema ya da çift eğik
 * çizgiyle başlayan değerler önbellek anahtarlarını kirletiyor.
 * Yalnızca tek "/" ile başlayan düz yol geçiyor.
 */
function gecerliYol(p: unknown): p is string {
  return typeof p === "string"
    && p.length <= 512
    && /^\/[^/\\]/.test(p)
    && !p.includes("..");
}

export async function POST(req: NextRequest) {
  /*
   * 30m: sır panelde otomatik üretiliyor ve ayar paketiyle geliyor
   * (eski REVALIDATE_SECRET yalnız geçiş). Ayrıca sitenin KENDİ açılış
   * başına iç sırrı (`x-kb-ic`): açılışta ve okura giden ayarlar
   * değişince bütün önbellek buradan tazeleniyor.
   */
  const ic = icSirDogru(req.headers.get("x-kb-ic"));
  const expected = yenilemeSirri();
  if (!expected && !ic) {
    return NextResponse.json({ error: "yapilandirilmamis" }, { status: 503 });
  }

  let body: { secret?: string; slug?: string; paths?: string[]; hepsi?: boolean };
  try {
    body = await jsonGovde<typeof body>(req);
  } catch {
    return NextResponse.json({ error: "Geçersiz gövde" }, { status: 400 });
  }

  const given = body.secret ?? req.headers.get("x-revalidate-secret") ?? "";
  if (!ic && !(expected && safeEqual(given, expected))) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }

  /*
   * HEPSİ: imaj ortam değişkeni olmadan derlendiği için derlemede
   * üretilen sayfalar (site haritası, manifest, piyasa/skor uçları)
   * ayarsızdı; açılışta ve ayar değişince hepsi tazeleniyor.
   */
  if (body.hepsi === true) {
    /* yama 314: panelde dil yayınlandı/kaldırıldı olabilir — kayıt beklemeden tazelensin */
    await dilKaydiniTazele();
    revalidatePath("/", "layout");
    for (const p of ["/sitemap.xml", "/haber-haritasi.xml", "/robots.txt", "/manifest.webmanifest", "/api/markets", "/api/piyasa", "/api/scores"]) {
      revalidatePath(p);
    }
    return NextResponse.json({ revalidated: ["*"], at: new Date().toISOString() });
  }

  const done: string[] = [];
  await dilKaydi();
  for (const locale of dilKodlari()) {
    revalidatePath(href(locale, "home"));
    done.push(href(locale, "home"));
    if (body.slug) {
      const p = href(locale, "news", body.slug);
      revalidatePath(p);
      done.push(p);
    }
  }
  const istenen = Array.isArray(body.paths) ? body.paths.slice(0, EN_FAZLA_YOL) : [];
  let atlanan = 0;
  for (const p of istenen) {
    if (!gecerliYol(p)) { atlanan += 1; continue; }
    revalidatePath(p);
    done.push(p);
  }

  return NextResponse.json({
    revalidated: done,
    skipped: atlanan,
    truncated: Array.isArray(body.paths) && body.paths.length > EN_FAZLA_YOL,
    at: new Date().toISOString(),
  });
}
