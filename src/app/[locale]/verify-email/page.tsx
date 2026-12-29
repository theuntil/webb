import type { Metadata } from "next";
import { assertLocale, href } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { createPublicClient } from "@/lib/supabase/server";
import Icon from "@/components/ui/Icon";
import VerifiedRedirect from "@/components/auth/VerifiedRedirect";
import Link from "next/link";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { robots: { index: false } };
}

/**
 * DOĞRULAMA BAĞLANTISI
 *
 * Maildeki bağlantı buraya gelir. Oturum GEREKMEZ: kullanıcı
 * maili başka cihazda açmış olabilir. Token tek kullanımlık ve
 * 15 dakikalık, kimlik yerine geçiyor.
 *
 * Kodu elle girmek isteyen hesap sayfasını kullanır; bu sayfa
 * yalnızca bağlantı yolu.
 */
export default async function VerifyEmailPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ locale: raw }, q] = await Promise.all([params, searchParams]);
  const locale = assertLocale(raw);
  const dict = await getDictionary(locale);

  /*
   * ┌─ DOĞRULANDI EKRANI SANİYELER SONRA HATAYA DÖNÜYORDU ⚠️ ───┐
   * │ Bu sayfa `force-dynamic` ve token'ı HER ÇİZİMDE harcıyor. │
   * │ `verify_email` tek kullanımlık:                             │
   * │                                                               │
   * │   çizim 1 → true   → "Hesabınız doğrulandı"                │
   * │   çizim 2 → false  → hata ekranı                            │
   * │                                                               │
   * │ Sayfa kendini bir daha çizdiği anda (geri/ileri, yenileme, │
   * │ ön yükleme, React yeniden bağlanması) ekran hataya dönüyor  │
   * │ — oysa hesap GERÇEKTEN doğrulanmış oluyor. Kullanıcının     │
   * │ anlattığı da buydu: "doğruluyor ama sonra hata çıkıyor".    │
   * │                                                               │
   * │ Çözüm: `verify_email` false dönerse, hesabın ZATEN          │
   * │ doğrulanmış olup olmadığı soruluyor. Doğrulanmışsa ekran    │
   * │ başarı gösteriyor; bu, aynı token'ın ikinci kez             │
   * │ kullanılması demek, hata değil.                              │
   * └───────────────────────────────────────────────────────────────┘
   *
   * ⚠ GÜVENLİK ZAYIFLAMIYOR. Token yine tek kullanımlık ve yine
   *   tek doğrulama yapıyor. Değişen tek şey, TÜKETİLMİŞ bir
   *   token'ın "başarısız" değil "zaten yapıldı" sayılması.
   *   Geçersiz ya da süresi dolmuş token hâlâ hata veriyor.
   */
  let ok = false;
  if (q.token) {
    const sb = createPublicClient();
    const { data } = await sb.rpc("verify_email", { p_token: q.token });
    ok = data === true;

    if (!ok) {
      const { data: zaten } = await sb.rpc("email_dogrulandi_mi", { p_token: q.token });
      ok = zaten === true;
    }
  }

  return (
    <div style={{
      minHeight: "100dvh", display: "flex",
      alignItems: "center", justifyContent: "center",
      padding: "32px var(--gut)", textAlign: "center", background: "var(--s1)",
    }}>
      <div style={{ maxWidth: 480 }}>
        <span style={{
          width: 80, height: 80, borderRadius: 999, margin: "0 auto 22px",
          display: "grid", placeItems: "center",
          background: ok ? "var(--ai-bg)" : "rgba(203,39,47,.1)",
          color: ok ? "var(--ai-fg)" : "var(--dn)",
          animation: ok ? "kbPop .45s cubic-bezier(.32,.72,0,1)" : undefined,
        }}>
          <Icon name={ok ? "verified" : "warn"} size={32} />
        </span>

        <h1 style={{ fontSize: 40, lineHeight: 1.05, fontWeight: 800, letterSpacing: "-.04em", textWrap: "balance" }}>
          {ok ? dict.profile.verifiedTitle : dict.common.error}
        </h1>
        <p style={{ fontSize: 17, color: "var(--tx2)", marginTop: 12, lineHeight: 1.5 }}>
          {ok ? dict.profile.verifiedSub : dict.profile.verifyFailed}
        </p>

        {ok ? (
          <VerifiedRedirect
            to={href(locale, "home")}
            label={dict.profile.redirecting}
          />
        ) : (
          <Link href={href(locale, "account")} style={{
            display: "inline-flex", alignItems: "center", marginTop: 24, height: 56, padding: "0 28px",
            borderRadius: 999, background: "var(--btn)", color: "var(--btn-fg)",
            fontSize: 16, fontWeight: 600,
          }}>{dict.nav.account}</Link>
        )}
      </div>

      <style>{`
        @keyframes kbPop {
          from { transform: scale(.6); opacity: 0 }
          to   { transform: scale(1);  opacity: 1 }
        }
      `}</style>
    </div>
  );
}
