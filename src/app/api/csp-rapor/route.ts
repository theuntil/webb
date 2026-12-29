import { NextResponse, type NextRequest } from "next/server";
import { createAuthedClient } from "@/lib/supabase/server";
import { hizSiniri, istekKimligi } from "@/lib/rate-limit";
import { cspRaporlariniOku } from "@/lib/csp-rapor";
import { olayAnahtari } from "@/lib/yapilandirma/ayar";

/**
 * TARAYICININ CSP İHLAL RAPORU (32 · G-01) — site sayfalarından.
 *
 * Oturum gerekmez. Gövde en çok 16 KB, adres başına dakikada 30 (kimliksiz istekte ortak kova); raporlar
 * veritabanına site sunucusunun kanıtıyla (x-kb-sunucu, yorum amacının anahtarı) yazılır: kanıtsız doğrudan
 * çağrı reddedilir, kaynak başına dakikada en çok 120 satır. Yanıt her zaman 204 (rapor kaybı sayfayı etkilemez).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bos = (durum = 204) => new NextResponse(null, { status: durum });

export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? "0") > 16 * 1024) return bos(413);
  if (hizSiniri("csp-rapor", istekKimligi(req), 30, 60_000) !== null) return bos();
  let metin = "";
  try {
    metin = await req.text();
  } catch {
    return bos();
  }
  if (metin.length > 16 * 1024) return bos(413);
  let govde: unknown = null;
  try {
    govde = JSON.parse(metin);
  } catch {
    return bos();
  }
  const raporlar = cspRaporlariniOku(govde);
  const sir = olayAnahtari("yorum");
  if (!raporlar.length || !sir) return bos();
  try {
    const sb = await createAuthedClient({ "x-kb-sunucu": sir });
    for (const r of raporlar) await sb.rpc("csp_rapor_yaz", { p_kaynak: "site", p_rapor: r });
  } catch {
    /* sessiz: rapor kaybı kabul */
  }
  return bos();
}
