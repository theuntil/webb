"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useGiris } from "@/components/auth/GirisPenceresi";
import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon, { type IconName } from "@/components/ui/Icon";

/** Mobil menüdeki tek bir hesap kısayolu */
type Kisayol = { ad: string; ikon: IconName; yol: string };
import Link from "next/link";

/**
 * MOBİL MENÜ — HESAP BÖLÜMÜ
 *
 * ⚠ Girişliyken "Giriş yap / Kayıt ol" düğmeleri duruyordu.
 * Kullanıcı zaten girmiş; ona kayıt teklif etmek kafa
 * karıştırıcıydı. Artık avatar, ad ve çıkış düğmesi var.
 */
export default function MenuHesap({
  locale, dict, cdn, onClose,
}: {
  locale: Locale;
  dict: Dictionary;
  cdn: string;
  onClose: () => void;
}) {
  const sb = supabaseBrowser();
  const { girisIste, girisli, hazir } = useGiris();
  const [profil, setProfil] = useState<{
    ad: string; username: string | null; avatar: string | null;
  } | null>(null);

  useEffect(() => {
    if (!girisli) { setProfil(null); return; }
    let iptal = false;
    void (async () => {
      const { data: u } = await sb.auth.getUser();
      if (!u.user || iptal) return;
      const { data } = await sb.from("profiles")
        .select("display_name, username, avatar_key")
        .eq("id", u.user.id).maybeSingle();
      if (iptal || !data) return;
      const p = data as {
        display_name: string; username: string | null;
        avatar_key: string | null;
      };
      setProfil({
        ad: p.display_name, username: p.username,
        avatar: p.avatar_key,
      });
    })();
    return () => { iptal = true; };
  }, [girisli, sb]);

  async function cikis() {
    await sb.auth.signOut({ scope: "local" });
    window.location.reload();
  }

  /* Oturum durumu bilinene kadar boş: yanlış düğme yanıp sönmesin */
  /* 44: menünün yeni düzeni (Wise) — sınıflar globals.css › .kb-mm-hesap* */
  if (!hazir) return <div className="kb-mm-hesap kb-mm-hesap--bekle" aria-hidden />;

  if (!girisli) {
    return (
      <div className="kb-mm-hesap kb-mm-hesap--misafir">
        <button type="button" className="kb-mm-dugme kb-mm-dugme--ana" onClick={() => { onClose(); girisIste(); }}>
          <Icon name="login" size={18} strokeWidth={1.8} />
          {dict.auth.login}
        </button>
        <button type="button" className="kb-mm-dugme" onClick={() => { onClose(); girisIste(); }}>
          <Icon name="user" size={18} strokeWidth={1.8} />
          {dict.auth.signup}
        </button>
      </div>
    );
  }

  const gorsel = profil?.avatar ? `${cdn.replace(/\/+$/, "")}/${profil.avatar}` : null;
  const yukleniyor = !profil;

  const kisayollar: Kisayol[] = [
    { ad: dict.profile.myProfile, ikon: "user",  yol: href(locale, "account") },
    { ad: dict.nav.saved,         ikon: "bookmark",  yol: `${href(locale, "account")}?tab=saved` },
    { ad: dict.nav.liked,         ikon: "heart", yol: `${href(locale, "account")}?tab=likes` },
  ];

  return (
    <div className="kb-mm-hesap">
      {/* KİŞİ KARTI — kendi kutusunda; hızlı erişim hemen altında */}
      <div className="kb-mm-kisi">
        <Link href={href(locale, "account")} onClick={onClose} className="kb-mm-kisi-bag">
          <span className="kb-mm-avatar" data-bekliyor={yukleniyor ? "" : undefined}>
            {!yukleniyor && (gorsel ? (
              <img src={gorsel} alt="" />
            ) : (profil?.ad ?? "?").charAt(0).toLocaleUpperCase("tr"))}
          </span>
          <span className="kb-mm-kisi-metin">
            {yukleniyor ? (
              <>
                <span className="kb-mm-isk" style={{ width: "62%", height: 15 }} />
                <span className="kb-mm-isk" style={{ width: "40%", height: 12 }} />
              </>
            ) : (
              <>
                <span className="kb-mm-kisi-ad">{profil?.ad}</span>
                {profil?.username ? <span className="kb-mm-kisi-alt">@{profil.username}</span> : null}
              </>
            )}
          </span>
        </Link>
        <button type="button" className="kb-mm-cikis" onClick={() => void cikis()} title={dict.nav.logout} aria-label={dict.nav.logout}>
          {/* Çıkış: `login` ikonu ters çevriliyor */}
          <span aria-hidden><Icon name="login" size={18} /></span>
        </button>
      </div>

      <div className="kb-mm-kisayollar">
        {kisayollar.map((k) => (
          <Link key={k.ad} href={k.yol} onClick={onClose} className="kb-mm-kisayol">
            <Icon name={k.ikon} size={19} strokeWidth={1.7} />
            {k.ad}
          </Link>
        ))}
      </div>
    </div>
  );
}
