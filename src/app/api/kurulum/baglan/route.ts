import { NextResponse, type NextRequest } from "next/server";
import { kodlaBaglan, kip } from "@/lib/yapilandirma/sunucu";
import { hizSiniri, istekKimligi, asiriIstekYaniti } from "@/lib/rate-limit";
import { jsonGovde } from "@/lib/govde";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * 30m · KURULUM: panelden alınan bağlantı koduyla yönetime bağlan.
 *
 * ┌─ GÜVENLİK ⚠️ ──────────────────────────────────────────────────┐
 * │ • Yalnız bağlı değilken (kurulum ya da eski ortam kipi).        │
 * │ • Aynı köken: başka bir siteden form gönderilemez.              │
 * │ • Hız sınırı: IP başına 10 / 10 dk, toplam 30 / 10 dk. Kod 80   │
 * │   bit; tahmin edilemez. Yönetim de 20 yanlış denemede kodu      │
 * │   iptal eder (panelden yenisi alınır).                          │
 * │ • Yönetim adresi istekten ALINMAZ (iç ağ takma adı): kurulum    │
 * │   kipindeki site yabancı bir sunucuya bağlanamaz.               │
 * └──────────────────────────────────────────────────────────────────┘
 */
function ayniKoken(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "same-origin";
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",").pop()!.trim().toLowerCase();
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (kip() === "bagli") return NextResponse.json({ ok: false, sebep: "zaten_bagli" }, { status: 409 });
  if (!ayniKoken(req)) return NextResponse.json({ ok: false, sebep: "kaynak" }, { status: 403 });

  const ip = istekKimligi(req);
  const b1 = hizSiniri("kurulum-baglan", ip, 10, 10 * 60_000);
  if (b1) return asiriIstekYaniti(b1);
  const b2 = hizSiniri("kurulum-baglan-toplam", "hepsi", 30, 10 * 60_000);
  if (b2) return asiriIstekYaniti(b2);

  let govde: { kod?: unknown };
  try {
    govde = await jsonGovde<{ kod?: unknown }>(req);
  } catch {
    return NextResponse.json({ ok: false, sebep: "kod_bicim" }, { status: 400 });
  }

  /* sitenin kendi adresi (yalnız gerçek bir https alan adıysa yönetime bildirilir) */
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",").pop()!.trim();
  const proto = (req.headers.get("x-forwarded-proto") ?? "").split(",").pop()!.trim() || "https";
  const sonuc = await kodlaBaglan(govde.kod, host ? `${proto}://${host}` : null);
  const durum = sonuc.ok ? 200
    : sonuc.sebep === "kod_bicim" ? 400
      : sonuc.sebep === "zaten_bagli" ? 409
        : sonuc.sebep === "cok_deneme" ? 429
          : sonuc.sebep === "yonetim_yok" ? 503
            : sonuc.sebep === "hata" ? 502 : 403;
  return NextResponse.json(sonuc, { status: durum, headers: { "Cache-Control": "no-store" } });
}
