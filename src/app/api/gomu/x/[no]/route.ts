import { NextResponse } from "next/server";
import { xGonderisi } from "@/lib/x-onizleme";
import { xNoGecerli } from "@/lib/x-ayristir";
import { asiriIstekYaniti, hizSiniri, istekKimligi } from "@/lib/rate-limit";

/*
 * 73: haberdeki X gönderisinin süzülmüş özeti (lib/x-onizleme.ts) — uygulama gönderiyi yerli kartla çizer.
 * Okurun cihazı X'in betiğini ya da çerçevesini yüklemez; yalnız gönderinin görselleri X'in görsel sunucusundan gelir.
 * ?dil=xx: X'in yanıt dili (tarih ve çeviri yok; yalnız iki harf).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  if (!xNoGecerli(no)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  /* aynı okurun aynı dakikada en çok 60 gönderi özeti (bellekten gelenler de sayılıyor) */
  const bekle = hizSiniri("x-gonderi", istekKimligi(req), 60, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);
  const dil = new URL(req.url).searchParams.get("dil") ?? "tr";
  const g = await xGonderisi(no, dil);
  if (!g) {
    return NextResponse.json({ error: "notFound" }, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  }
  return NextResponse.json(g, {
    headers: {
      "Cache-Control": "public, max-age=600, s-maxage=1800, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
