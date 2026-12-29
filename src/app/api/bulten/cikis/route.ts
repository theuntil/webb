import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * TEK TIKLA ÇIKIŞ — POSTA İSTEMCİSİ İÇİN (RFC 8058)
 *
 * ┌─ NEDEN AYRI BİR UÇ ⚠️ ──────────────────────────────────────┐
 * │ Maildeki `List-Unsubscribe-Post` başlığı Gmail/Outlook'un   │
 * │ mesajın üstüne koyduğu "Abonelikten çık" düğmesini          │
 * │ çalıştırıyor ve o düğme adrese **POST** atıyor.             │
 * │                                                              │
 * │ `/bulten-cikis` bir Next.js sayfası; sayfalar POST           │
 * │ karşılamıyor ve istemci 405 alıp "çıkarılamadı" diyordu.    │
 * │ Bu yüzden başlık bu uca bakıyor, mailin gövdesindeki        │
 * │ insan-gözüyle-tıklanan bağlantı ise sayfaya.                 │
 * │                                                              │
 * │ ⚠ GET DE KARŞILANIYOR ama iş yapmıyor: sayfaya              │
 * │   yönlendiriyor. Bazı istemciler başlıktaki adresi önce     │
 * │   GET ile yokluyor; orada çıkış yapsaydık okur hiç          │
 * │   dokunmadan listeden düşerdi.                               │
 * └──────────────────────────────────────────────────────────────┘
 */
function jetonAl(req: NextRequest): string {
  return (req.nextUrl.searchParams.get("token") ?? "").trim();
}

export async function POST(req: NextRequest) {
  const jeton = jetonAl(req);
  if (!/^[0-9a-f]{32,128}$/i.test(jeton)) {
    return new NextResponse(null, { status: 400 });
  }

  await createPublicClient().rpc("unsubscribe_newsletter", { p_token: jeton });

  /*
   * ⚠ HER DURUMDA 200. Jeton geçersizse ya da abone zaten
   *   çıkmışsa da istemciye başarı dönüyor: RFC 8058'e göre
   *   hata kodu gören istemci kullanıcıya "çıkarılamadı"
   *   diyor, oysa sonuç aynı — o adrese bülten gitmiyor.
   *   Ayrıca hata/başarı ayrımı, geçerli jetonları deneyerek
   *   bulmaya çalışan birine bilgi verirdi.
   */
  return new NextResponse(null, { status: 200 });
}

export async function GET(req: NextRequest) {
  const jeton = jetonAl(req);
  const yol = jeton
    ? `/bulten-cikis?token=${encodeURIComponent(jeton)}`
    : "/bulten-cikis";
  return NextResponse.redirect(new URL(yol, req.nextUrl.origin), 302);
}
