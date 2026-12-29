import { igGorsel } from "@/lib/ig-onizleme";
import { igKoduGecerli } from "@/lib/ig-ayristir";
import { asiriIstekYaniti, hizSiniri, istekKimligi } from "@/lib/rate-limit";

/*
 * 50: haberdeki Instagram gönderisinin YALNIZ görseli (lib/ig-onizleme.ts).
 * Okur tarayıcısı Instagram'a gitmiyor; görsel sitenin kökeninden geliyor.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ kod: string }> }) {
  const { kod } = await params;
  if (!igKoduGecerli(kod)) return new Response(null, { status: 400 });
  /* aynı okurun aynı dakikada en çok 60 gönderi görseli (önbellekten gelenler de sayılıyor) */
  const bekle = hizSiniri("ig-gorsel", istekKimligi(req), 60, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);
  const g = await igGorsel(kod);
  if (!g) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  }
  return new Response(g.govde as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": g.tur,
      "Content-Length": String(g.govde.byteLength),
      "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
