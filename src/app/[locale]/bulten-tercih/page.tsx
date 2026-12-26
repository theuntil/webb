import type { Metadata } from "next";
import { assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import BultenTercih from "@/components/site/BultenTercih";
import BultenKabuk from "@/components/site/BultenKabuk";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  /* 51: bağlantıdaki jeton başka sitelere gönderen bilgisiyle gitmesin */
  return { robots: { index: false }, referrer: "no-referrer" };
}

/**
 * BÜLTEN TERCİHLERİ
 *
 * Gövde istemci bileşeninde: okur burada seçim yapıyor ve
 * kaydediyor, sunucudan tek seferlik bir çizim yetmiyor.
 * Sayfanın kendisi yalnızca jetonu geçiriyor.
 */
export default async function BultenTercihPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ locale: raw }, q] = await Promise.all([params, searchParams]);
  const locale = assertLocale(raw);
  const dict = await getDictionary(locale);

  if (!q.token) {
    return (
      <BultenKabuk locale={locale}>
        <p className="muted" style={{ textAlign: "center" }}>
          {dict.bulten.onayHata}
        </p>
      </BultenKabuk>
    );
  }

  /*
   * ⚠ KABUK SUNUCUDA, GÖVDE İSTEMCİDE.
   *   Logo ve ortalama sunucu bileşeninde kalıyor; tercih
   *   gövdesi `"use client"`. Kabuğu istemciye taşısaydık
   *   `getSiteSettings()` tarayıcıya düşerdi.
   */
  return (
    <BultenKabuk locale={locale} genis>
      <BultenTercih locale={locale} dict={dict} token={q.token} />
    </BultenKabuk>
  );
}
