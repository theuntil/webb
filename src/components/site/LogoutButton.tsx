"use client";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function LogoutButton({
  label, homeHref, className, tehlike, ikon,
}: {
  label: string;
  homeHref: string;
  /**
   * Dış sınıf — hesap panelinde düğme, menü maddesi gibi
   * görünüyor. Verilmezse eski "btn" biçimi kalıyor, yani
   * başka yerlerdeki kullanım değişmiyor.
   */
  className?: string;
  /** Kırmızı yazı (hesap panelindeki "Çıkış yap") */
  tehlike?: boolean;
  ikon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={className ?? "btn"}
      {...(tehlike ? { "data-tehlike": "" } : {})}
      onClick={async () => {
        await supabaseBrowser().auth.signOut({ scope: "local" });
        window.location.href = homeHref;
      }}
    >
      {ikon}
      {className ? <span className="kb-acc-md-ad">{label}</span> : label}
    </button>
  );
}
