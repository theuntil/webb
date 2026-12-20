import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { assertLocale, href } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getCityOptions } from "@/lib/queries";
import { createAuthedClient } from "@/lib/supabase/server";
import { guvenliSonraki } from "@/lib/giris-akisi";
import CompleteProfile from "@/components/auth/CompleteProfile";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(assertLocale(locale));
  return { title: dict.auth.completeTitle, robots: { index: false } };
}

/**
 * OAuth ile gelen kullanıcıda şehir bilgisi olmaz. Trigger
 * `onboarded_at`i boş bırakır; bu sayfa eksikleri tamamlatır.
 * Zaten tamamlanmışsa hesaba (ya da `next` ile geldiği sayfaya) yönlendirir.
 */
export default async function CompleteProfilePage({
  params, searchParams,
}: { params: Promise<{ locale: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale: raw } = await params;
  const locale = assertLocale(raw);
  const sp = (await searchParams) ?? {};
  const sonraki = guvenliSonraki(typeof sp.next === "string" ? sp.next : null);

  const sb = await createAuthedClient();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) redirect(href(locale, "login"));

  const { data: profile } = await sb
    .from("my_profile")
    .select("first_name, last_name, city_slug, onboarded_at, username")
    .maybeSingle();

  /* 53: kullanıcı adı da zorunlu (giriş dönüşü /auth/callback ile aynı kural) */
  if (profile?.onboarded_at && profile.username) redirect(sonraki ?? href(locale, "account"));

  const cities = await getCityOptions();

  return (
    <CompleteProfile
      locale={locale}
      sehirler={cities}
      initialFirst={profile?.first_name ?? ""}
      initialLast={profile?.last_name ?? ""}
      initialCity={profile?.city_slug ?? ""}
      mevcutKadi={profile?.username ?? ""}
      sonraki={sonraki}
    />
  );
}
