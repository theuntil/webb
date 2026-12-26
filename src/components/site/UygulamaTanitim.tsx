import { assetUrl } from "@/lib/media";
import type { SiteSettings } from "@/lib/types";
import MagazaLogosu from "./MagazaLogosu";
import { varsayilanDil, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";

/* ══════════════════════════════════════════════════════════════
   UYGULAMA TANITIM BLOĞU (57: sade Wise düzeni)

   Ana sayfada öne çıkanların üstünde, haber sayfasında
   yorumların üstünde, hakkımızda sayfasının en altında.

   Solda büyük başlık ve mağaza kartları; masaüstünde sağda
   telefon görseli. Blok alçak: yüksekliği yazı sütunu belirler.

   ┌─ GÖRSEL ALTA YAPIŞIK, BLOĞU DOLDURMUYOR ⚠️ (57) ──────────┐
   │ Görsel bloğun alt kenarına boşluksuz oturuyor ama boyu    │
   │ bloğun ~%86'sı: üstte nefes payı kalıyor, blok görsel     │
   │ yüzünden uzamıyor (görsel mutlak konumlu, akışta değil).  │
   │ Telefonda görsel YOK (yer kaplıyordu); `display:none`     │
   │ olduğu için tembel görsel hiç indirilmiyor.                │
   └──────────────────────────────────────────────────────────────┘

   ┌─ RENKLER TERS ⚠️ ──────────────────────────────────────────┐
   │ Site koyu temadayken bu kutu AÇIK, açık temadayken KOYU.  │
   │ Sayfadan ayrışsın ve bir reklam değil, davet gibi         │
   │ dursun diye. `[data-theme]` seçicileriyle CSS'te.          │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export default async function UygulamaTanitim({
  settings, baslik, locale,
}: {
  settings: SiteSettings;
  /** Varsayılan başlık panelden geliyor; istenirse geçersiz kılınır */
  baslik?: string;
  locale?: Locale;
}) {
  const d = await getDictionary(locale ?? varsayilanDil());
  const s = settings as SiteSettings & Record<string, string | null>;

  const gorsel = assetUrl(s.app_promo_key);

  /*
   * ⚠ MAĞAZA KARTLARI — SADECE LOGO DEĞİL.
   * Küçük logo + "Hemen indirin" üst satırı + mağaza adı (alt bilgideki
   * yapı); panelden yüklenen hazır rozetlerin en-boy oranları farklıydı.
   */
  const magazalar = ([
    { tur: "ios",     ad: "App Store",   alt: "Hemen indirin",
      url: s.app_store_url,   logo: assetUrl(s.app_store_badge_key) },
    { tur: "android", ad: "Google Play", alt: "Hemen indirin",
      url: s.play_store_url,  logo: assetUrl(s.play_store_badge_key) },
    { tur: "huawei",  ad: "AppGallery",  alt: "Hemen indirin",
      url: s.app_gallery_url, logo: assetUrl(s.app_gallery_badge_key) },
  ] as const).filter((m) => m.url);

  /* ⚠ HİÇBİR MAĞAZA TANIMLI DEĞİLSE BASILMIYOR: indirme düğmesi olmayan blok okura bir şey vermez */
  if (magazalar.length === 0) return null;

  /* ⚠ PANELDEN KAPATILABİLİR (Reels kartından ayrı) */
  if (settings.app_promo_site_enabled === false) return null;

  /*
   * ┌─ BAŞLIK HER ZAMAN VAR (57) ⚠️ ─────────────────────────────┐
   * │ Blok büyük başlıkla açılıyor. Panelden (Mobil uygulama ›  │
   * │ Web tanıtımı › Blok başlığı) geliyor; boşsa sözlükteki     │
   * │ "Uygulamamızı indirin". `??` değil, boşluk kırpılarak:     │
   * │ panelden `""` gelebiliyor. `\n` ile elle satır kırılır.   │
   * └──────────────────────────────────────────────────────────────┘
   */
  const hamBaslik = (baslik ?? s.app_promo_title ?? "").trim() || d.common.appPromoTitle;
  const satirlar = hamBaslik.split(/\\n|\n/).map((x) => x.trim()).filter(Boolean);

  return (
    <section className="kb-app-tanitim" aria-label={d.nav.app}>
      <div className="kb-app-metin">
        <h2 className="kb-app-baslik">
          {satirlar.map((satir, i) => (
            <span key={i} style={{ display: "block" }}>{satir}</span>
          ))}
        </h2>

        <div className="kb-app-rozetler">
          {magazalar.map((m) => (
            <a
              key={m.ad}
              href={m.url!}
              target="_blank"
              rel="noopener noreferrer"
              className="kb-app-rozet"
              aria-label={`${m.ad} — hemen indir`}
            >
              <span className="kb-app-rozet-logo">
                {/* 54: rozet yüklenmemişse mağazanın kendi logosu (yansız simge değil) */}
                {m.logo ? (
                  <img src={m.logo} alt="" loading="lazy" />
                ) : (
                  <MagazaLogosu tur={m.tur} boyut={24} />
                )}
              </span>

              <span className="kb-app-rozet-yazi">
                <span>{m.alt}</span>
                <strong>{m.ad}</strong>
              </span>
            </a>
          ))}
        </div>
      </div>

      {gorsel && (
        <div className="kb-app-gorsel" aria-hidden>
          <img src={gorsel} alt="" loading="lazy" decoding="async" />
        </div>
      )}
    </section>
  );
}
