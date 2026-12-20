import type { Metadata } from "next";
import { assertLocale, href } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { createPublicClient } from "@/lib/supabase/server";
import BultenSonuc from "@/components/site/BultenSonuc";
import BultenKabuk from "@/components/site/BultenKabuk";
import { bultenYolu } from "@/lib/bulten-yol";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  /* 51: bağlantıdaki jeton başka sitelere gönderen bilgisiyle gitmesin */
  return { robots: { index: false }, referrer: "no-referrer" };
}

/**
 * BÜLTEN ONAYI
 *
 * Onay mailindeki bağlantı buraya geliyor. Oturum GEREKMEZ:
 * okur maili başka bir cihazda açmış olabilir. Kimlik yerine
 * `confirm_token` geçiyor ve o yalnızca abonenin kendi
 * postasında duruyor.
 *
 * ⚠ İKİNCİ TIKLAMA HATA DEĞİL. `confirm_newsletter` zaten
 *   onaylanmış bir jeton için de `true` dönüyor; yoksa okur
 *   bağlantıya tekrar bastığında "geçersiz bağlantı" görür ve
 *   aboneliğinin düştüğünü sanırdı. (Aynı tuzağa `verify-email`
 *   sayfasında düşülmüştü, bkz. oradaki not.)
 */
export default async function BultenOnayPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ locale: raw }, q] = await Promise.all([params, searchParams]);
  const locale = assertLocale(raw);
  const dict = await getDictionary(locale);
  const t = dict.bulten;

  let ok = false;
  if (q.token) {
    const { data } = await createPublicClient()
      .rpc("confirm_newsletter", { p_token: q.token });
    ok = data === true;
  }

  return (
    <BultenKabuk locale={locale}>
    <BultenSonuc
      ok={ok}
      baslik={ok ? t.onayBaslik : dict.common.error}
      metin={ok ? t.onayMetin : t.onayHata}
      eylemAdres={ok && q.token
        ? bultenYolu(locale, "bulten-tercih", q.token)
        : href(locale, "home")}
      eylemEtiket={ok ? t.tercihBaslik : dict.nav.home}
    />
    </BultenKabuk>
  );
}
