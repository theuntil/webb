import type { Metadata } from "next";
import { assertLocale, href } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { createPublicClient } from "@/lib/supabase/server";
import BultenSonuc from "@/components/site/BultenSonuc";
import BultenKabuk from "@/components/site/BultenKabuk";
import BultenCikisOnay from "@/components/site/BultenCikisOnay";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  /* 51: bağlantıdaki jeton başka sitelere gönderen bilgisiyle gitmesin */
  return { robots: { index: false }, referrer: "no-referrer" };
}

/**
 * ABONELİKTEN ÇIKIŞ
 *
 * Her bültenin altındaki bağlantı. 51: SAYFAYI AÇMAK ÇIKARMAZ — durum yalnız
 * sayfadaki "Abonelikten çık" düğmesiyle (POST, RFC 8058 ucu) değişir. Posta
 * tarayıcıları maildeki bağlantıları okura göstermeden açabiliyor; GET'te çıkış
 * yapmak aboneyi habersizce listeden düşürüyordu. Posta istemcisinin kendi
 * düğmesi (List-Unsubscribe-Post) yine tek tıkla çalışır.
 *
 * Sunucuda yalnız okunur (`newsletter_tercih_oku`, adres maskeli):
 *   jeton geçersiz        → "bağlantı geçersiz"
 *   abone zaten çıkmış    → "çıkmışsın" + tekrar abone ol
 *   abone                 → çıkış onayı (BultenCikisOnay)
 */
const JETON = /^[0-9a-f]{32,128}$/i;
interface TercihOzeti { bulundu?: boolean; cikti?: boolean; eposta?: string; siklik?: string }

export default async function BultenCikisPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ locale: raw }, q] = await Promise.all([params, searchParams]);
  const locale = assertLocale(raw);
  const dict = await getDictionary(locale);
  const t = dict.bulten;
  const jeton = typeof q.token === "string" && JETON.test(q.token) ? q.token : null;

  let tercih: TercihOzeti | null = null;
  if (jeton) {
    const { data } = await createPublicClient().rpc("newsletter_tercih_oku", { p_token: jeton });
    tercih = (data ?? null) as TercihOzeti | null;
  }

  if (!jeton || !tercih?.bulundu) {
    return (
      <BultenKabuk locale={locale}>
        <BultenSonuc ok={false} baslik={dict.common.error} metin={t.cikisHata}
          eylemAdres={href(locale, "home")} eylemEtiket={dict.nav.home} />
      </BultenKabuk>
    );
  }

  if (tercih.cikti) {
    return (
      <BultenKabuk locale={locale}>
        <BultenSonuc
          ok
          zatenCikmisti
          baslik={t.cikmisBaslik}
          metin={t.cikmisMetin}
          eylemAdres={href(locale, "home")}
          eylemEtiket={dict.nav.home}
          geriToken={jeton}
          geriEtiket={t.tekrarAbone}
          geriBasarili={t.tekrarAcildi}
          geriHata={t.geriHata}
        />
      </BultenKabuk>
    );
  }

  return (
    <BultenKabuk locale={locale}>
      <BultenCikisOnay locale={locale} dict={dict} token={jeton} eposta={tercih.eposta ?? ""} gunluk={tercih.siklik !== "haftalik"} />
    </BultenKabuk>
  );
}
