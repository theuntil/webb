import { NextResponse, type NextRequest } from "next/server";
import { getBildirimOnizleme } from "@/lib/queries";
import { assertLocale } from "@/i18n/config";
import { hizSiniri, istekKimligi, asiriIstekYaniti } from "@/lib/rate-limit";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM DAVETİNİN TELEFONU İÇİN GERÇEK HABER (yama 276 · bölüm 35)

   GET /api/bildirim-onizleme?sehir=<slug>&dil=<tr|en|ru|ar>
     → { ogeler: [{ id, baslik, zaman }] }   (en çok 3)

   ⚠ Önbellekli (60 sn, sonra 5 dk bayat sunuluyor): davet her
     okurda bir kez açılıyor ama binlerce okurda aynı yanıt.
   ⚠ Şehir yalnız slug biçimindeyse kullanılıyor; değilse yok sayılıp
     son dakikaya düşülüyor (hata değil — pencere yine dolu açılsın).
   ══════════════════════════════════════════════════════════════ */

export const dynamic = "force-dynamic";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+){0,7}$/;

export async function GET(req: NextRequest) {
  const bekle = hizSiniri("bildirim-onizleme", istekKimligi(req), 120, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);

  const sp = req.nextUrl.searchParams;
  const dil = assertLocale(sp.get("dil") ?? "tr");
  const hamSehir = (sp.get("sehir") ?? "").trim().toLowerCase();
  const sehir = hamSehir.length <= 64 && SLUG.test(hamSehir) ? hamSehir : null;

  const ogeler = await getBildirimOnizleme(sehir, dil);
  return NextResponse.json(
    { ogeler: ogeler.slice(0, 3) },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
