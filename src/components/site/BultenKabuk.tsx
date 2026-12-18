import Link from "next/link";
import { assetUrl } from "@/lib/media";
import { getSiteSettings } from "@/lib/settings";
import { href, type Locale } from "@/i18n/config";
import BultenModu from "@/components/site/BultenModu";

/* ══════════════════════════════════════════════════════════════
   BÜLTEN SAYFALARININ KABUĞU

   Üç sayfanın (tercih, çıkış, onay) ortak çerçevesi: üstte
   logo, ortada tek bir kart, başka hiçbir şey.

   ┌─ SİTE KABUĞU YOK ⚠️ ───────────────────────────────────────┐
   │ Bu sayfalara maildeki bağlantıdan, oturum açmadan, tek bir │
   │ iş için geliniyor. Başlık çubuğu, alt bilgi, yan reklam    │
   │ şeritleri ve mobil sekme çubuğu hem o işi gömüyor hem de   │
   │ ekranı kaydırmaya zorluyordu.                                │
   │                                                               │
   │ Kabuk `middleware.ts` ve `lib/sayfa-turu.ts` içindeki       │
   │ "çıplak" listesiyle kapatılıyor; bu bileşen yalnızca        │
   │ geriye kalan boşluğu dolduruyor.                             │
   └───────────────────────────────────────────────────────────────┘

   ┌─ EKRAN KAYMIYOR ⚠️ ────────────────────────────────────────┐
   │ `100dvh` + `overflow:hidden` DEĞİL: içerik uzun olduğunda  │
   │ (tercih ekranı, dar telefonda) kesilirdi. `min-height` ile │
   │ dikey ortalama yapılıyor — kısa içerik tam ortada duruyor  │
   │ ve kaydırma çubuğu hiç çıkmıyor, uzun içerik ise           │
   │ kaydırılabiliyor. Kırpmak kaydırmaktan kötü.               │
   └───────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
export default async function BultenKabuk({
  locale, children, genis,
}: {
  locale: Locale;
  children: React.ReactNode;
  /** Tercih ekranı biraz daha geniş; sonuç ekranları dar. */
  genis?: boolean;
}) {
  const settings = await getSiteSettings();

  const logoLight = assetUrl(settings.logo_light_key);
  const logoDark = assetUrl(settings.logo_dark_key);

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 22,
        padding: "28px var(--gut) 36px",
        background: "var(--bg)",
      }}
    >
      {/* Mobil sekme çubuğu dolgusunu kapatır — bkz. bileşenin kendi notu. */}
      <BultenModu />

      {/*
        ⚠ LOGO SİTEYE BAĞLANTI. Okur "bu da ne" demesin diye
          markayı görüyor; tıklayınca ana sayfaya gidiyor.
          Tema değişimi `[data-logo-light]` / `[data-logo-dark]`
          CSS kuralıyla, JS olmadan — başlık çubuğundaki
          mantığın aynısı.
      */}
      <Link
        href={href(locale, "home")}
        aria-label={settings.site_name}
        style={{ display: "flex", alignItems: "center", flexShrink: 0 }}
      >
        {logoLight || logoDark ? (
          <>
            <img
              data-logo-light
              src={logoLight ?? logoDark!}
              alt={settings.site_name}
              style={{ height: 30, width: "auto" }}
            />
            <img
              data-logo-dark
              src={logoDark ?? logoLight!}
              alt={settings.site_name}
              style={{ height: 30, width: "auto" }}
            />
          </>
        ) : (
          <span style={{
            fontSize: 21, fontWeight: 800, letterSpacing: "-.04em", color: "var(--tx)",
          }}>
            {settings.site_name}
          </span>
        )}
      </Link>

      <div style={{ width: "100%", maxWidth: genis ? 520 : 440 }}>
        {children}
      </div>
    </div>
  );
}
