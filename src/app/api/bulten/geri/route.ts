import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/server";
import { jsonGovde } from "@/lib/govde";

export const dynamic = "force-dynamic";

/**
 * ÇIKIŞI GERİ ALMA
 *
 * ┌─ NEDEN POST, GET DEĞİL ⚠️ ─────────────────────────────────┐
 * │ Çıkış bağlantısı GET ve tek tık — çıkmak isteyene engel    │
 * │ koymuyoruz. Geri alma ise ekrandaki düğmeyle yapılıyor ve  │
 * │ POST: kurumsal posta tarayıcıları maildeki bağlantıları    │
 * │ okura göstermeden AÇABİLİYOR, ama GET'leri açıyorlar,      │
 * │ POST atmıyorlar. Geri almayı da GET yapsaydık tarayıcı     │
 * │ önce çıkarıp sonra geri alabilir ve abone ne olduğunu      │
 * │ hiç anlamazdı.                                               │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ JETON GÖVDEDE, ADRES ÇUBUĞUNDA DEĞİL. Sorgu dizesindeki
 *   jeton tarayıcı geçmişine, sunucu günlüğüne ve `Referer`
 *   başlığıyla üçüncü taraflara sızabiliyor.
 *
 * ⚠ OTURUM GEREKMİYOR. Kimlik, abonenin kendi postasındaki
 *   jeton. `newsletter_geri_al` SECURITY DEFINER ve yalnızca
 *   VAR OLAN bir satırın çıkış damgasını siliyor — uydurma
 *   jetonla kimse listeye eklenemez.
 */
export async function POST(req: NextRequest) {
  const govde = (await jsonGovde(req).catch(() => ({}))) as { token?: string };
  const jeton = String(govde.token ?? "").trim();

  /*
   * ⚠ BİÇİM DENETİMİ BURADA. Jeton onaltılık ve 32-128 karakter;
   *   bunun dışındaki bir şeyi veritabanına hiç göndermiyoruz.
   */
  if (!/^[0-9a-f]{32,128}$/i.test(jeton)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const { data, error } = await createPublicClient()
    .rpc("newsletter_geri_al", { p_token: jeton });

  if (error) return NextResponse.json({ ok: false }, { status: 400 });
  return NextResponse.json({ ok: data === true });
}
