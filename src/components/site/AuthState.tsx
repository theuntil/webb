"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { assetUrl } from "@/lib/media";
import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon, { type IconName } from "@/components/ui/Icon";
import AcilirKutu from "@/components/ui/AcilirKutu";
import Link from "next/link";

/** Hesap menüsündeki tek bir kısayol */
type Kisayol = { ad: string; ikon: IconName; yol: string };

/**
 * HEADER'DA OTURUM DURUMU
 *
 * Giriş yapmış kullanıcıya "Giriş yap" düğmesi gösteriliyordu.
 * Sebep: header sunucuda önbelleklenen bir bileşen, oturum ise
 * kişiye özel — sunucu tarafında okunamaz.
 *
 * Çözüm istemcide: oturum kontrol edilir ve düğme buna göre
 * çizilir. `onAuthStateChange` ile giriş/çıkış anında da
 * güncellenir; sayfa yenilemeye gerek kalmaz.
 *
 * İlk boyamada hangisinin çizileceği bilinmediği için yer tutucu
 * gösterilir — yanlış düğmeyi gösterip sonra değiştirmek daha
 * kötü olurdu.
 */
export default function AuthState({
  locale, dict,
}: {
  locale: Locale;
  dict: Dictionary;
}) {
  const [state, setState] = useState<"loading" | "in" | "out">("loading");
  const [avatar, setAvatar] = useState<string | null>(null);

  /*
   * ┌─ KUTU PORTAL'A TAŞINDI ⚠️ ─────────────────────────────────┐
   * │ Menü `position: absolute` ile avatarın kabına göre        │
   * │ konumlanıyordu. O kap header'ın 54px'lik satırının        │
   * │ içindeydi ve o satır `overflow: hidden` taşıyordu —       │
   * │ kutu düğmenin 8px altında açıldığı için kırpılıyor ve     │
   * │ hiç görünmüyordu. "Menü içeriğin altında kalıyor" diye    │
   * │ görünen şey buydu.                                          │
   * │                                                              │
   * │ Açılma/kapanma animasyonunu bekleten `basildi` durumu da  │
   * │ kalktı: `AcilirKutu` kendi açılma animasyonunu taşıyor ve │
   * │ kapanınca DOM'dan hemen çıkıyor. İki ayrı durumu elde     │
   * │ tutmak gereksiz karmaşıklıktı.                             │
   * └──────────────────────────────────────────────────────────────┘
   */
  const [acik, setAcik] = useState(false);
  const dugme = useRef<HTMLButtonElement>(null);
  const [initial, setInitial] = useState("?");

  useEffect(() => {
    const sb = supabaseBrowser();
    let alive = true;

    async function load() {
      const { data } = await sb.auth.getUser();
      if (!alive) return;

      if (!data.user) {
        setState("out");
        return;
      }
      setState("in");

      const { data: p } = await sb
        .from("my_profile")
        .select("display_name, avatar_url, avatar_key")
        .maybeSingle();

      if (!alive || !p) return;
      setInitial((p.display_name ?? "?").slice(0, 1).toLocaleUpperCase("tr"));
      setAvatar(p.avatar_url ?? avatarUrl(p.avatar_key));
    }

    void load();

    /*
     * ┌─ HEADER İKİ KEZ YÜKLENİYORDU ⚠️ ───────────────────────────┐
     * │ `load()` bir kez doğrudan çağrılıyor, sonra              │
     * │ `onAuthStateChange` de çağırıyordu.                        │
     * │                                                              │
     * │ Supabase bu dinleyiciyi ABONE OLUR OLMAZ `INITIAL_SESSION` │
     * │ olayıyla tetikliyor — yani sayfa açılışında olay hemen    │
     * │ geliyor ve `load()` ikinci kez çalışıyordu. Avatar         │
     * │ yükleniyor, bitiyor, tekrar yükleniyor.                    │
     * │                                                              │
     * │ İlk olay atlanıyor; zaten yukarıda yüklendi. Sonraki      │
     * │ giriş/çıkış olayları normal işleniyor.                     │
     * └──────────────────────────────────────────────────────────────┘
     */
    let ilkOlay = true;

    const { data: sub } = sb.auth.onAuthStateChange((_event: string, session: { user?: unknown } | null) => {
      if (!alive) return;

      if (ilkOlay) {
        ilkOlay = false;
        /* Oturum yoksa durumu yine de kesinleştir */
        if (!session?.user) { setState("out"); setAvatar(null); }
        return;
      }

      if (session?.user) void load();
      else { setState("out"); setAvatar(null); }
    });

    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  if (state === "loading") {
    // Yer tutucu: yanlış düğmeyi gösterip değiştirmekten iyidir
    return (
      <span
        aria-hidden
        style={{
          width: 34, height: 34, borderRadius: 999,
          background: "var(--s2)", flexShrink: 0,
          animation: "kbPulse 1.4s ease-in-out infinite",
        }}
      />
    );
  }

  if (state === "out") {
    return (
      <Link
        data-only="desktop"
        href={href(locale, "login")}
        className="kb-hap"
        style={{ flexShrink: 0 }}
      >
        {dict.nav.login}
      </Link>
    );
  }

  /*
   * Çıkış: oturum kapatılıp sayfa yenileniyor. Yenileme şart —
   * sunucuda üretilen bölümler (hesap kartı, kişisel akış)
   * eski oturumla kalırdı.
   */
  async function cikis() {
    const sb = supabaseBrowser();
    /* 66: çıkış yalnız bu tarayıcıdan (uygulamadaki ve öbür cihazlardaki oturum sürer) */
    await sb.auth.signOut({ scope: "local" });
    window.location.reload();
  }


  /*
   * ┌─ `as IconName` CAST'I KALDIRILDI ⚠️ ───────────────────────┐
   * │ Yazar kısayolları şöyle yazılıyordu:                      │
   * │     ikon: "edit" as IconName                                │
   * │                                                              │
   * │ Cast, derleyiciye "bu ad geçerli" diye SÖZ VERİYOR ama    │
   * │ denetlemiyor. `edit` diye bir ikon tanımlı değildi ve      │
   * │ "Yeni haber" satırı ikonsuz çiziliyordu — derleme sessiz. │
   * │                                                              │
   * │ `satisfies` ile ad gerçekten denetleniyor: olmayan bir     │
   * │ ikon yazılırsa derleme DURUYOR. Cast'in çözdüğü sorun      │
   * │ (koşullu dizide `string`e genişleme) da çözülüyor.         │
   * └──────────────────────────────────────────────────────────────┘
   */
  const kisayollar: Kisayol[] = [
    { ad: dict.profile.myProfile, ikon: "user",     yol: href(locale, "account") },
    { ad: dict.nav.saved,         ikon: "bookmark", yol: `${href(locale, "account")}?tab=saved` },
    { ad: dict.nav.liked,         ikon: "heart",    yol: `${href(locale, "account")}?tab=likes` },
    /*
     * 30k: SİTEDE YAZAR HAREKETİ YOK. Yazar ve yönetici kısayolları
     *   ("Haberlerim", "Yeni haber") kaldırıldı; personel yalnız yönetim
     *   panelinin kendi adresinde çalışıyor. Menü herkes için okur menüsü.
     */
  ];

  return (
    <div style={{ display: "inline-flex", flexShrink: 0 }}>
      <button
        ref={dugme}
        type="button"
        onClick={() => setAcik((v) => !v)}
        title={dict.nav.account}
        aria-label={dict.nav.account}
        aria-expanded={acik}
        style={{
          width: 34, height: 34, borderRadius: 999, flexShrink: 0,
          overflow: "hidden", display: "grid", placeItems: "center",
          background: "var(--s2)", color: "var(--tx)",
          fontSize: 14, fontWeight: 800, padding: 0, cursor: "pointer",
          border: acik ? "1px solid var(--tx)" : "1px solid var(--bd)",
          transition: "border-color .16s ease",
        }}
      >
        {avatar ? (
          <img src={avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          initial
        )}
      </button>

      {/*
        HESAP AÇILIR KUTUSU

        ⚠ DÜĞMEDEN BÜYÜYEREK AÇILIYOR.
        `AcilirKutu` içindeki `transform-origin` sağ üstte, yani
        kutunun kaynağı avatarın kendisi. "Pat" diye belirmek
        yerine düğmeden çıkıyor.
      */}
      <AcilirKutu
        open={acik}
        onClose={() => setAcik(false)}
        capRef={dugme}
        genislik={240}
        etiket={dict.nav.account}
      >
        {kisayollar.map((k) => (
          <Link
            key={k.ad}
            href={k.yol}
            onClick={() => setAcik(false)}
            role="menuitem"
            style={{
              display: "flex", alignItems: "center", gap: 11,
              padding: "10px 12px", borderRadius: 14,
              color: "var(--tx)", textDecoration: "none",
              fontSize: 14, fontWeight: 600,
            }}
          >
            <Icon name={k.ikon} size={17} strokeWidth={1.7} />
            {k.ad}
          </Link>
        ))}

        {/*
          ⚠ ÇIKIŞ AYRILIYOR.
          Kısayollarla aynı görünseydi yanlışlıkla basılırdı;
          üstünde ince bir çizgi ve farklı renk var.
        */}
        <span style={{
          display: "block", height: 1, margin: "6px 4px",
          background: "var(--bd)",
        }} />

        <button
          type="button"
          onClick={() => void cikis()}
          role="menuitem"
          style={{
            display: "flex", alignItems: "center", gap: 11, width: "100%",
            padding: "10px 12px", borderRadius: 14,
            border: "none", background: "transparent", cursor: "pointer",
            color: "var(--dn)", fontSize: 14, fontWeight: 600,
            textAlign: "start",
          }}
        >
          {/* `login` ikonu ters çevrilerek çıkış anlamı veriliyor */}
          <span style={{ display: "inline-flex", transform: "scaleX(-1)" }}>
            <Icon name="login" size={17} strokeWidth={1.7} />
          </span>
          {dict.nav.logout}
        </button>
      </AcilirKutu>
    </div>
  );
}

/** Supabase Storage'daki avatar için genel adres */
function avatarUrl(key: string | null | undefined): string | null {
  // Avatarlar artık R2'de; adres CDN tabanından kurulur
  return assetUrl(key);
}
