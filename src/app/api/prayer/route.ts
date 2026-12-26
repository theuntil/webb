import { NextResponse, type NextRequest } from "next/server";
import { getPrayerTimes } from "@/lib/services";
import { sehirAdi } from "@/lib/hizmet-girdi";
import { asiriIstekYaniti, hizSiniri, istekKimligi } from "@/lib/rate-limit";

export const revalidate = 3600;

/** Namaz vakitleri — Aladhan, method 13 (Diyanet İşleri Başkanlığı) */
export async function GET(req: NextRequest) {
  /* 63: kimlik başına sınır ve şehir adı denetimi (lib/hizmet-girdi) */
  const bekle = hizSiniri("hizmet-namaz", istekKimligi(req), 240, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);
  const ham = req.nextUrl.searchParams.get("city");
  const city = ham && ham.trim() ? sehirAdi(ham) : "Ankara";
  if (!city) {
    return NextResponse.json({ error: "Şehir adı geçersiz" }, { status: 400 });
  }
  const data = await getPrayerTimes(city);
  if (!data) {
    return NextResponse.json({ error: "Vakitler alınamadı" }, { status: 502 });
  }
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200" },
  });
}
