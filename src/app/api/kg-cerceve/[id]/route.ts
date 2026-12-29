import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/server";

/**
 * REKLAM KODU ÇERÇEVESİ (32 · G-05)
 *
 * ┌─ NEDEN AYRI ADRES ⚠️ ─────────────────────────────────────────────┐
 * │ Reklam ağının kodu önce `srcDoc` ile çerçeveye konuyordu. srcdoc     │
 * │ belgesi sitenin içerik güvenlik politikasını DEVRALIR: nonce'lu      │
 * │ politikada reklamın satır içi betiği engellenirdi. Ayrı adresten    │
 * │ gelen belgenin politikası kendi başlığıdır:                          │
 * │   • yalnız https kaynak (http, data: betik yok); eklenti yok;        │
 * │   • yalnız bu sitenin sayfası çerçeveler (frame-ancestors 'self');   │
 * │   • çerçeve yine `sandbox` içinde, `allow-same-origin` YOK (opak     │
 * │     köken: sitenin çerezine ve oturumuna erişemez) ve açılır pencere │
 * │     kum havuzundan KAÇAMAZ (allow-popups-to-escape-sandbox kalktı).  │
 * │ Okura yalnız ONAYLI kod gider (public_ads; onay bekleyen kod gitmez).│
 * └──────────────────────────────────────────────────────────────────────┘
 */
export const runtime = "nodejs";

const POLITIKA = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' https:",
  "style-src 'unsafe-inline' https:",
  "img-src https: data:",
  "font-src https: data:",
  "media-src https:",
  "connect-src https:",
  "frame-src https:",
  "form-action https:",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'self'",
].join("; ");

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("bulunamadi", { status: 404 });
  let html: string | null = null;
  try {
    const { data } = await createPublicClient().from("public_ads").select("embed_html").eq("id", id).maybeSingle();
    html = typeof data?.embed_html === "string" && data.embed_html.trim() ? data.embed_html : null;
  } catch {
    html = null;
  }
  if (!html) return new NextResponse("bulunamadi", { status: 404, headers: { "cache-control": "no-store" } });
  const belge = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body>${html}</body></html>`;
  return new NextResponse(belge, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": POLITIKA,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex, nofollow",
      "cache-control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
}
