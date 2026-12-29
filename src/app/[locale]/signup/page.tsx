import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { assertLocale, href } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getSiteSettings } from "@/lib/settings";
import { getCityOptions } from "@/lib/queries";
import { createAuthedClient } from "@/lib/supabase/server";
import { epostaSorunu, guvenliSonraki } from "@/lib/giris-akisi";
import GirisAkisi from "@/components/auth/GirisAkisi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(assertLocale(locale));
  return { title: dict.auth.signup, robots: { index: false } };
}

/**
 * KAYIT — panelin kurulum ekranı düzeninde dört adım (e-posta → şifre → profil → hazır).
 * yama 312: bülten abonesine giden üyelik davetinden gelen adres `?eposta=` (yalnız biçimi geçerliyse).
 */
export default async function SignupPage({
  params, searchParams,
}: { params: Promise<{ locale: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale: raw } = await params;
  const locale = assertLocale(raw);
  const sp = (await searchParams) ?? {};
  const hamEposta = typeof sp.eposta === "string" ? sp.eposta.trim().slice(0, 254) : "";
  const davetEposta = hamEposta && epostaSorunu(hamEposta) === null && !/[<>"']/.test(hamEposta) ? hamEposta : "";
  const sonraki = guvenliSonraki(typeof sp.next === "string" ? sp.next : null);

  const sb = await createAuthedClient();
  const { data: auth } = await sb.auth.getUser();
  if (auth.user) redirect(sonraki ?? href(locale, "account"));

  const [settings, cities] = await Promise.all([getSiteSettings(), getCityOptions()]);

  return (
    <GirisAkisi
      kip="sayfa"
      ilkMod="kayit"
      locale={locale}
      sehirler={cities}
      kayitAcik={settings.registration_enabled}
      kayitMesaji={settings.registration_message}
      ilkEposta={davetEposta}
      sonraki={sonraki}
    />
  );
}
