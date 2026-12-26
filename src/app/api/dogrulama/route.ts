import { NextResponse, type NextRequest } from "next/server";
import { createAuthedClient, createTokenClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * DOĞRULAMA KODU GÖNDER
 *
 * ┌─ KOD ARTIK BU UCA HİÇ GELMİYOR ⚠️ (yama 214) ───────────────┐
 * │ Eskiden `request_email_verification` kodu YANITTA          │
 * │ döndürüyordu ve bu uç onu mail servisine iletiyordu. Aynı  │
 * │ RPC okura açık olduğu için herkes kodu PostgREST'ten        │
 * │ doğrudan alıp posta kutusuna bakmadan adresini              │
 * │ "doğrulanmış" yapabiliyordu.                                 │
 * │                                                              │
 * │ Şimdi `eposta_dogrulama_iste` kodu üretip doğrudan posta    │
 * │ kuyruğuna (`mail_queue`, kendi mail servisimiz) yazıyor;    │
 * │ yanıtta yalnızca adres ve durum var.                         │
 * └──────────────────────────────────────────────────────────────┘
 *
 * Mobil uygulama çerez gönderemiyor: `Authorization: Bearer`
 * varsa ondan, yoksa çerezden (`/api/yukleme` ile aynı kural).
 * iOS uygulaması RPC'yi zaten doğrudan çağırıyor; bu uç site için.
 */
async function istemciSec(req: NextRequest) {
  const baslik = req.headers.get("authorization") ?? "";
  if (baslik.toLowerCase().startsWith("bearer ")) {
    const jeton = baslik.slice(7).trim();
    if (jeton) return createTokenClient(jeton);
  }
  return createAuthedClient();
}

export async function POST(req: NextRequest) {
  const sb = await istemciSec(req);
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const dil = req.headers.get("x-locale") ?? null;
  const { data, error } = await sb.rpc("eposta_dogrulama_iste", { p_locale: dil });
  if (error) {
    console.error("[dogrulama] RPC hatası:", error.code, error.message);
    return NextResponse.json({ error: "db_error" }, { status: 500 });
  }

  const j = (data ?? {}) as { ok?: boolean; sebep?: string; email?: string; bekle?: number };
  if (!j.ok) {
    /* Bileşenin tanıdığı kodlara çevriliyor; tanımadığı "genel hata" olur */
    switch (j.sebep) {
      case "mail_kapali":
        return NextResponse.json({ error: "mail_disabled" }, { status: 503 });
      case "bekle":
        return NextResponse.json({ error: "wait", bekle: j.bekle ?? 120 }, { status: 429 });
      case "zaten":
        return NextResponse.json({ error: "already_verified" }, { status: 409 });
      default:
        return NextResponse.json({ error: j.sebep ?? "send_failed" }, { status: 400 });
    }
  }

  // Kod yanıtta YOK; yalnızca hangi adrese gittiği
  return NextResponse.json({ status: "sent", email: maskEmail(j.email ?? "") });
}

function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  if (user.length <= 2) return `${user[0] ?? ""}***@${domain}`;
  return `${user[0]}${"*".repeat(Math.min(user.length - 2, 6))}${user.at(-1)}@${domain}`;
}
