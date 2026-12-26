import { NextResponse, type NextRequest } from "next/server";
import { getWeather } from "@/lib/services";
import { koordinatlar, sehirAdi } from "@/lib/hizmet-girdi";
import { asiriIstekYaniti, hizSiniri, istekKimligi } from "@/lib/rate-limit";

export const revalidate = 1800;

export async function GET(req: NextRequest) {
  /* 63: kimlik başına sınır — her farklı şehir/koordinat dışarıya istek ve yeni önbellek kaydı demek */
  const bekle = hizSiniri("hizmet-hava", istekKimligi(req), 240, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);
  const sp = req.nextUrl.searchParams;
  const ham = sp.get("city");
  if (!ham || !ham.trim()) {
    return NextResponse.json({ error: "city parametresi gerekli" }, { status: 400 });
  }
  const city = sehirAdi(ham);
  if (!city) {
    return NextResponse.json({ error: "Şehir adı geçersiz" }, { status: 400 });
  }
  /* 63: eksik ya da boş koordinat 0,0 sayılmıyor; şehir adından bulunuyor (lib/hizmet-girdi) */
  const { lat, lon } = koordinatlar(sp.get("lat"), sp.get("lon"));

  const data = await getWeather(city, lat, lon);
  if (!data) {
    return NextResponse.json({ error: "Hava durumu alınamadı" }, { status: 502 });
  }
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" },
  });
}
