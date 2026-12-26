import { NextResponse, type NextRequest } from "next/server";
import { getDutyPharmacies, getNearbyPharmacies, pharmacyConfigured, safeSlug } from "@/lib/pharmacy";
import { istekKimligi } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * KONUMA (ya da İLE) GÖRE NÖBETÇİ ECZANE
 *
 *   ?lat=&lng=&radius=   koordinatın çevresi (kişiye özel)
 *   ?il=&ilce=           şehrin bütün nöbetçileri — sitenin ana sayfası
 *                        ve hizmet sayfasıyla aynı liste (`getDutyPharmacies`).
 *                        Mobil uygulama şehir modunda bunu sorar.
 *
 * Tarayıcı yalnızca koordinat ya da il adı gönderir; API anahtarı burada,
 * sunucuda kalır. Anahtarı istemciye vermek kotanın başkaları
 * tarafından tüketilmesi demekti.
 *
 * KENDİ HIZ SINIRIMIZ
 *   Sağlayıcının kotası dakikada 100 istek. Bu uç nokta herkese
 *   açık olduğu için biri arka arkaya çağırıp kotayı bitirebilir.
 *   IP başına dakikada 12 istek: normal kullanım için fazlasıyla
 *   yeterli, kötüye kullanım için değil.
 */
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 12;
const hits = new Map<string, { count: number; reset: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = hits.get(ip);

  if (!rec || now > rec.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    // Bellek sınırsız büyümesin: süresi geçmiş kayıtları ara ara temizle
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now > v.reset) hits.delete(k);
    }
    return false;
  }
  rec.count += 1;
  return rec.count > MAX_PER_WINDOW;
}

export async function GET(req: NextRequest) {
  if (!pharmacyConfigured()) {
    return NextResponse.json({ error: "disabled" }, { status: 503 });
  }

  /*
   * ⚠ ZİNCİRİN SONU — bkz. `src/lib/rate-limit.ts` içindeki
   * `istekKimligi` notu. İlk değeri okumak, isteği gönderenin
   * yazdığı dizgeyi anahtar yapmak demekti: başlığı her
   * istekte değiştiren biri sınırı tamamen atlıyordu.
   */
  const ip = istekKimligi(req) ?? "unknown";

  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: "rate" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const sp = req.nextUrl.searchParams;

  /*
   * İL MODU — `safeSlug` yalnızca küçük harf/rakam/tire ve 1-81 plaka
   * kabul eder; adres sağlayıcıya ondan sonra eklenir (SSRF yok).
   */
  if (sp.has("il")) {
    const il = safeSlug(sp.get("il"));
    if (!il) return NextResponse.json({ error: "bad" }, { status: 400 });
    const { result, error } = await getDutyPharmacies(il, safeSlug(sp.get("ilce")));
    if (!result) {
      const status = error === "bad" || error === "notfound" ? 404 : error === "rate" ? 429 : 502;
      return NextResponse.json({ error: error ?? "down" }, { status });
    }
    return NextResponse.json(result, {
      // Herkes için aynı liste; nöbet günde bir değişir
      headers: { "Cache-Control": "public, max-age=300" },
    });
  }

  /* 63: eksik koordinat 0,0 sayılmıyor (Number(null) = 0): boşsa istek geçersiz, sağlayıcıya gidilmez */
  if (!sp.get("lat")?.trim() || !sp.get("lng")?.trim()) return NextResponse.json({ error: "bad" }, { status: 400 });
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  const radius = Number(sp.get("radius") ?? 5000);

  const { result, error } = await getNearbyPharmacies(lat, lng, radius);
  if (!result) {
    const status = error === "bad" ? 400 : error === "rate" ? 429 : 502;
    return NextResponse.json({ error: error ?? "down" }, { status });
  }

  return NextResponse.json(result, {
    // Kişiye özel sonuç: paylaşılan önbelleğe girmesin
    headers: { "Cache-Control": "private, max-age=120" },
  });
}
