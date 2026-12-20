import type { Metadata } from "next";
import { assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import ResetPassword from "@/components/auth/ResetPassword";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(assertLocale(locale));
  return { title: dict.profile.resetTitle, robots: { index: false } };
}

/** ŞİFRE SIFIRLAMA — e-posta → kod → yeni şifre → hazır (panelin kurulum ekranı düzeninde) */
export default async function ResetPasswordPage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = assertLocale(raw);
  return <ResetPassword locale={locale} />;
}
