import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { assertLocale, href } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getSiteSettings } from "@/lib/settings";
import { getCityOptions } from "@/lib/queries";
import { createAuthedClient } from "@/lib/supabase/server";
import { guvenliSonraki } from "@/lib/giris-akisi";
import GirisAkisi from "@/components/auth/GirisAkisi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(assertLocale(locale));
  return { title: dict.auth.login, robots: { index: false } };
}

/**
 * GİRİŞ — panelin kurulum ekranı düzeninde iki adım (e-posta → şifre).
 * `?next=` (site içi yol) verilirse girişten sonra oraya dönülür.
 */
export default async function LoginPage({
  params, searchParams,
}: { params: Promise<{ locale: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale: raw } = await params;
  const locale = assertLocale(raw);
  const sp = (await searchParams) ?? {};
  const sonraki = guvenliSonraki(typeof sp.next === "string" ? sp.next : null);

  const sb = await createAuthedClient();
  const { data: auth } = await sb.auth.getUser();
  if (auth.user) redirect(sonraki ?? href(locale, "account"));

  const [settings, cities] = await Promise.all([getSiteSettings(), getCityOptions()]);

  return (
    <GirisAkisi
      kip="sayfa"
      ilkMod="giris"
      locale={locale}
      sehirler={cities}
      kayitAcik={settings.registration_enabled}
      kayitMesaji={settings.registration_message}
      sonraki={sonraki}
    />
  );
}
