import { NextResponse, type NextRequest } from "next/server";
import { dovizSerisiTarihli, kurlar, piyasaHazir } from "@/lib/piyasa/client";
import { createPublicClient } from "@/lib/supabase/server";
import { hizSiniri, istekKimligi, asiriIstekYaniti } from "@/lib/rate-limit";

export const revalidate = 3600;

/**
 * Tek sembolün tarihli günlük serisi — iOS piyasa grafiği.
 *
 *   GET /api/piyasa/seri?kod=USD&gun=90
 *   → { kod, seri: [{ tarih: "2026-11-10", deger: 41.26 }, …] }   (eskiden yeniye)
 *
 * ┌─ İKİ KAYNAK ⚠️ ──────────────────────────────────────────────┐
 * │ 1. Döviz (3 harf): TCMB EVDS — resmî, uzun geçmiş.          │
 * │ 2. Diğerleri (altin, gumus, BTC…) ya da EVDS boşsa:         │
 * │    kendi kaydımız `piyasa_gecmis` (yama 173; `/api/piyasa`  │
 * │    her okumada yazıyor).                                     │
 * │ Hangisi daha uzunsa o döner. Hiçbiri yoksa boş dizi —       │
 * │ uygulama "grafik için yeterli geçmiş yok" der, uydurmaz.    │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ GİRDİ DOĞRULANIYOR: kod yalnızca harf/rakam (veritabanı
 *   fonksiyonunun kuralıyla aynı), gün 2–730 arası.
 */
/*
 * 74 — ARALIK: `?aralik=1g|1h|1a|3a|1y`
 *   1g → son 24 saat (5 dk noktalar) · 1h → son 7 gün (saatlik) — kendi gün içi serimiz (`piyasa_seri`; bot her
 *   anlık görüntüde yazar) · 1a/3a/1y → günlük (EVDS ya da kendi günlük kaydımız; hangisi uzunsa).
 *   `tarih` gün içinde tam zaman (ISO), günlükte "YYYY-AA-GG". `aralik` yoksa eski `gun` davranışı.
 */
const ARALIK_GUN: Record<string, number> = { "1a": 31, "3a": 93, "1y": 366 };

async function aralikSerisi(kod: string, aralik: string): Promise<NextResponse | null> {
  const sb = createPublicClient();
  const { data, error } = await sb.rpc("piyasa_seri_oku", { p_kod: kod, p_aralik: aralik });
  if (error) return null;   // veritabanı eski: günlük yola düşülür
  const ham = ((data ?? {}) as { seri?: { t?: string; v?: number | string }[] }).seri ?? [];
  let seri = ham
    .map((n) => ({ tarih: String(n.t ?? ""), deger: Number(n.v) }))
    .filter((n) => n.tarih && Number.isFinite(n.deger) && n.deger > 0);
  const gun = ARALIK_GUN[aralik];
  if (gun && /^[A-Za-z]{3}$/.test(kod) && piyasaHazir()) {
    try {
      const kur = (await kurlar([kod.toUpperCase()]))[0];
      const birim = kur?.unit && kur.unit > 0 ? kur.unit : 1;
      const evds = await dovizSerisiTarihli(kod, gun, birim);
      if (evds.length > seri.length) seri = evds;
    } catch {
      /* EVDS yoksa kendi serimiz */
    }
  }
  const gunIci = aralik === "1g" || aralik === "1h";
  return NextResponse.json(
    { kod, aralik, seri },
    { headers: { "Cache-Control": gunIci ? "public, s-maxage=120, stale-while-revalidate=300" : "public, s-maxage=3600, stale-while-revalidate=21600" } },
  );
}

export async function GET(req: NextRequest) {
  /* yama 276: her farklı kod/gün çifti dış seri servisine gidiyor */
  const bekle = hizSiniri("piyasa-seri", istekKimligi(req), 60, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);

  const kodHam = (req.nextUrl.searchParams.get("kod") ?? "").trim();
  const gunHam = Number(req.nextUrl.searchParams.get("gun") ?? "30");
  if (!/^[A-Za-z][A-Za-z0-9]{1,23}$/.test(kodHam)) {
    return NextResponse.json({ error: "kod" }, { status: 400 });
  }
  const aralik = (req.nextUrl.searchParams.get("aralik") ?? "").trim().toLowerCase();
  if (aralik) {
    if (!["1g", "1h", "1a", "3a", "1y"].includes(aralik)) {
      return NextResponse.json({ error: "aralik" }, { status: 400 });
    }
    const yanit = await aralikSerisi(kodHam, aralik);
    if (yanit) return yanit;
  }
  const gun = aralik && ARALIK_GUN[aralik] ? ARALIK_GUN[aralik]!
    : Number.isFinite(gunHam) ? Math.min(730, Math.max(2, Math.round(gunHam))) : 30;

  let evds: { tarih: string; deger: number }[] = [];
  if (/^[A-Za-z]{3}$/.test(kodHam) && piyasaHazir()) {
    try {
      const kur = (await kurlar([kodHam.toUpperCase()]))[0];
      const birim = kur?.unit && kur.unit > 0 ? kur.unit : 1;
      evds = await dovizSerisiTarihli(kodHam, gun, birim);
    } catch {
      evds = [];
    }
  }

  let kendi: { tarih: string; deger: number }[] = [];
  try {
    const bas = new Date(Date.now() - gun * 86_400_000).toISOString().slice(0, 10);
    const sb = createPublicClient();
    const { data } = await sb
      .from("piyasa_gecmis")
      .select("gun, deger")
      .eq("kod", kodHam)
      .gte("gun", bas)
      .order("gun", { ascending: true })
      .limit(800);
    kendi = (data ?? [])
      .map((s: { gun: string; deger: number | string }) => ({ tarih: String(s.gun).slice(0, 10), deger: Number(s.deger) }))
      .filter((n) => Number.isFinite(n.deger) && n.deger > 0);
  } catch {
    kendi = [];
  }

  const seri = evds.length >= kendi.length ? evds : kendi;
  return NextResponse.json(
    { kod: kodHam, seri },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600" } },
  );
}
