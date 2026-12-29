import { NextResponse } from "next/server";
import { kip, yonetimeUlasiliyor } from "@/lib/yapilandirma/sunucu";
import { webDurumu } from "@/lib/yapilandirma/paket";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * 30m · kurulum ekranının durumu. Kimlik doğrulaması yok; bu yüzden
 * yalnız kip ve yönetime ulaşılıp ulaşılmadığı döner (adres, sürüm,
 * anahtar, hata ayrıntısı YOK). Bağlıyken yönetime bakılmaz.
 */
export async function GET() {
  const k = kip();
  const d = webDurumu();
  const govde = k === "bagli"
    ? { kip: k, iptal: false, bagliBekliyor: false, yonetim: true }
    : { kip: k, iptal: d.iptal, bagliBekliyor: k === "kurulum" && d.bagli && !d.iptal, yonetim: await yonetimeUlasiliyor() };
  return NextResponse.json(govde, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
