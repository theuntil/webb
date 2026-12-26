import { NextResponse } from "next/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Sağlık ucu (Docker HEALTHCHECK). Gövde "ok" kalıyor (denetimler ona
 * bakıyor); yama 312: paket sürümü başlıkta (tek kaynak: SURUM dosyası).
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

let surum: string | null = null;
function surumOku(): string {
  if (surum !== null) return surum;
  try {
    const t = readFileSync(join(process.cwd(), "SURUM"), "utf8").trim();
    surum = /^[0-9A-Za-z._-]{3,40}$/.test(t) ? t : "bilinmiyor";
  } catch {
    surum = "geliştirme";
  }
  return surum;
}

export function GET() {
  return new NextResponse("ok", {
    status: 200,
    headers: { "cache-control": "no-store", "content-type": "text/plain", "x-kb-surum": encodeURIComponent(surumOku()) },
  });
}
