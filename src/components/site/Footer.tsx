import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { SiteSettings, NavItem } from "@/lib/types";
import { navByLocation, type AltbilgiPolitikasi } from "@/lib/settings";
import { navLabel, navHref } from "./NavLink";
import { assetUrl } from "@/lib/media";
import SosyalBaglantilar from "./SosyalBaglantilar";
import MagazaLogosu from "./MagazaLogosu";
import Link from "next/link";
import { CerezTercihDugmesi } from "./CerezBandi";

/*
 * ⚠ GİZLİLİK VE KULLANIM ŞARTLARI BURADAN ÇIKARILDI.
 *
 * O metinler artık `policies` tablosunda — sürümlü ve onay
 * takipli. Footer'daki "Politikalar" bağlantısı hepsini
 * listeliyor. Burada da durmaları aynı içeriğin iki ayrı
 * adresten açılması demekti: `/sayfa/gizlilik` (eski, sürümsüz)
 * ve `/politikalar/gizlilik` (yeni). Arama motoru için
 * yinelenen içerik, okur için kafa karışıklığı.
 */
/*
 * ⚠ ETİKETLER ARTIK SÖZLÜKTE.
 * Dört dil burada elle tutuluyordu; aynı metinler sözlüğe
 * taşındı (footer.about / imprint / contact / advertise), böylece
 * yeni bir dil eklenince bu dosyada değişiklik gerekmiyor.
 */
const CORPORATE: {
  slug: string;
  anahtar: "about" | "imprint" | "contact" | "advertise";
}[] = [
  { slug: "hakkimizda", anahtar: "about" },
  { slug: "kunye", anahtar: "imprint" },
  { slug: "iletisim", anahtar: "contact" },
  { slug: "reklam", anahtar: "advertise" },
];

/*
 * ⚠ NUMARA BİÇİMİ: bağlantı ülke koduyla (wa.me ve tel: yurt dışından da açılsın), ekranda `90` öneki
 * GÖSTERİLMİYOR — okur numarayı yerel biçimde tanıyor (0533 443 49 78). Boşluk, parantez ve tire atılır;
 * baştaki 0 düşüp 90 eklenir.
 */
function uluslararasi(ham: string): string | null {
  const r = ham.replace(/[^0-9]/g, "");
  if (!r) return null;
  return r.startsWith("90") ? r : r.startsWith("0") ? `90${r.slice(1)}` : `90${r}`;
}
function yerelGosterim(ham: string): string {
  const r0 = ham.replace(/[^0-9]/g, "");
  const r = r0.startsWith("90") ? r0.slice(2) : r0;
  const yerel = r.startsWith("0") ? r : `0${r}`;
  return yerel.length === 11
    ? `${yerel.slice(0, 4)} ${yerel.slice(4, 7)} ${yerel.slice(7, 9)} ${yerel.slice(9)}`
    : yerel;
}

/** Prototipteki footer: tek satır bağlantı dizisi + telif */
export default function Footer({
  locale, dict, settings, nav, politikalar = [],
}: {
  locale: Locale;
  dict: Dictionary;
  settings: SiteSettings;
  nav: NavItem[];
  /** yama 312: panelde "Altbilgide bağlantı" açık politikalar */
  politikalar?: AltbilgiPolitikasi[];
}) {
  /*
   * ⚠ KAPALI REKLAM SAYFASINA BAĞLANTI VERİLMİYOR (yama 276 · O15).
   *   Sayfa `ads_page_enabled` kapalıyken (öntanımlı) 404 dönüyor; alt
   *   bilgi bağlantıyı yine de her sayfada dört dilde basıyordu — 475
   *   sayfalık taramadaki tek kırık bağlantılar bunlardı. Hem yedek
   *   listeden hem panelden eklenen menü öğesinden süzülüyor.
   */
  const reklamAcik = Boolean(settings.ads_page_enabled);
  const items = navByLocation(nav, "footer")
    .filter((i) => reklamAcik || !(i.kind === "page" && i.target_slug === "reklam"));
  const kurumsal = CORPORATE.filter((c) => reklamAcik || c.slug !== "reklam");

  /*
   * MAĞAZA BAĞLANTILARI
   *
   * ⚠ YALNIZCA DOLU OLANLAR.
   * Panelden girilmemiş mağazanın kartı basılmıyor; boş bir
   * düğme kullanıcıyı hiçbir yere götürmez ve güven kaybettirir.
   * Üçü de boşsa şerit tamamen gizleniyor.
   */
  const magazalar = ([
    {
      tur: "ios", ad: "App Store", alt: "iPhone ve iPad",
      url: settings.app_store_url,
      rozet: settings.app_store_badge_key,
    },
    {
      tur: "android", ad: "Google Play", alt: "Android",
      url: settings.play_store_url,
      rozet: settings.play_store_badge_key,
    },
    {
      tur: "huawei", ad: "AppGallery", alt: "Huawei",
      url: settings.app_gallery_url,
      rozet: settings.app_gallery_badge_key,
    },
  ] as const).filter((m) => m.url);

  /*
   * WHATSAPP İHBAR HATTI
   *
   * ⚠ NUMARA İKİ KAYNAKTAN.
   * Öncelik `sosyal_whatsapp`; yalnızca telefon girilmişse
   * `contact_phone` kullanılıyor. İkisi de boşsa kart çıkmıyor.
   *
   * `wa.me` yalnızca rakam kabul ediyor — boşluk, parantez ve
   * tire temizleniyor. Baştaki 0 atılıp 90 ekleniyor; yoksa
   * bağlantı yurt dışından açılmıyor.
   */
  /*
   * ⚠ `??` DEĞİL, BOŞLUK KIRPILARAK (54).
   * Panel boş WhatsApp alanını `""` olarak kaydediyor; `??` boş dizeyi "dolu" sayıp
   * telefona hiç düşmüyordu — telefon girili olduğu hâlde kart çıkmıyordu.
   */
  const waHam = settings.sosyal_whatsapp?.trim() || settings.contact_phone?.trim() || "";
  const waNumara = uluslararasi(waHam);
  const waGosterim = yerelGosterim(waHam);

  /*
   * TELEFON KARTI (55)
   *
   * ⚠ WHATSAPP NUMARASI AYRIYSA TELEFON HİÇ GÖRÜNMÜYORDU.
   * Kart yalnız WhatsApp içindi: Ayarlar › Sosyal medya'da WhatsApp numarası
   * girilmişse Ayarlar › Genel'deki telefon alt bilgide hiçbir yerde yoktu.
   * Telefon WhatsApp numarasından farklıysa ayrı kart (tel: bağlantısı);
   * aynıysa tek kart yeter (WhatsApp kartı o numarayı zaten gösteriyor).
   */
  const telHam = settings.contact_phone?.trim() || "";
  const telNumara = uluslararasi(telHam);
  const telGoster = telNumara && telNumara !== waNumara ? yerelGosterim(telHam) : null;

  return (
    <footer
      /*
       * ┌─ İÇERİKLE AYNI GENİŞLİKTE ⚠️ ──────────────────────────────┐
       * │ Footer tam genişlikteydi; yan reklam şeritleri sayfa      │
       * │ sonunda onun üstünden geçiyordu.                            │
       * │                                                              │
       * │ Önce JS ile footer ölçülüp şerit kısaltılıyordu — çalışan │
       * │ ama karmaşık bir çözümdü.                                   │
       * │                                                              │
       * │ Doğrusu bu: footer da ana içerikle aynı `--max`           │
       * │ genişliğinde ve ortalanmış. Şeritler yanındaki boşlukta   │
       * │ kalıyor, çakışma diye bir durum oluşmuyor. Sayfa da       │
       * │ baştan sona aynı hizada görünüyor.                          │
       * └──────────────────────────────────────────────────────────────┘
       */
      /*
       * 55: masaüstünde içerikten bir tık geniş (--max-alt, kimlik.css); telefonda ve ara boyutta içerikle aynı.
       * ⚠ `width: 100%` ŞART: gövde dikey flex (footer en altta) — otomatik yan boşluklu öğe içeriği kadar
       *   daralıyordu (1440 px ekranda 880 px; sınır hiç devreye girmiyordu).
       */
      style={{
        borderTop: "1px solid var(--bd)",
        marginTop: 40,
        width: "100%",
        maxWidth: "var(--max-alt, var(--max))",
        marginInline: "auto",
      }}
    >
      {/*
        UYGULAMA ŞERİDİ

        ⚠ MASAÜSTÜNDE YATAY, MOBİLDE ALT ALTA.
        Yan yana üç geniş kart footer'ın yarısını kaplıyordu;
        alt alta dizince de masaüstünde gereksiz uzuyordu.
        Şimdi kartlar küçük ve `flex-wrap` ile geniş ekranda
        yan yana, dar ekranda alt alta geçiyor.
      */}
      {(magazalar.length > 0 || waNumara || telGoster) && (
        <div style={{
          maxWidth: "var(--max-head)", marginInline: "auto",
          padding: "22px var(--gut) 0",
        }}>
          <div className="kb-footer-kartlar" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {magazalar.map((m) => {
              const r = assetUrl(m.rozet);
              return (
                <a
                  key={m.ad}
                  href={m.url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "9px 13px", borderRadius: 16,
                    background: "var(--s1)", border: "1px solid var(--bd-kart)",
                    textDecoration: "none", color: "var(--tx)",
                    flex: "0 1 auto",
                  }}
                >
                  <span style={{
                    display: "grid", placeItems: "center",
                    height: 22, minWidth: 22, flexShrink: 0,
                  }}>
                    {/* 54: rozet yüklenmemişse mağazanın kendi logosu (yansız simge değil) */}
                    {r ? (
                      <img src={r} alt="" style={{ height: 22, width: "auto", display: "block" }} />
                    ) : (
                      <MagazaLogosu tur={m.tur} boyut={22} />
                    )}
                  </span>

                  <span style={{ minWidth: 0 }}>
                    <span style={{
                      display: "block", fontSize: 12.5, fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}>
                      {m.ad}
                    </span>
                    <span style={{
                      display: "block", fontSize: 11, color: "var(--mu)", marginTop: 1,
                      whiteSpace: "nowrap",
                    }}>
                      {m.alt}
                    </span>
                  </span>
                </a>
              );
            })}

            {telGoster && telNumara && (
              <a
                href={`tel:+${telNumara}`}
                className="kb-footer-tel"
                style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "9px 13px", borderRadius: 16,
                  background: "var(--s1)", border: "1px solid var(--bd-kart)",
                  textDecoration: "none", color: "var(--tx)",
                  flex: "0 1 auto",
                }}
              >
                <span style={{
                  display: "grid", placeItems: "center",
                  height: 22, minWidth: 22, flexShrink: 0,
                }}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
                    strokeLinejoin="round" aria-hidden>
                    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
                  </svg>
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, whiteSpace: "nowrap" }}>
                    {dict.footer.phone}
                  </span>
                  <span style={{ display: "block", fontSize: 11, color: "var(--mu)", marginTop: 1, whiteSpace: "nowrap" }}>
                    {telGoster}
                  </span>
                </span>
              </a>
            )}

            {/*
              İHBAR HATTI

              ⚠ MASAÜSTÜNDE EN SONDA, MOBİLDE EN ÜSTTE.
              Mağaza kartlarıyla aynı ölçüde. Mobilde okur
              footer'a indiğinde ilk bunu görsün diye sıra
              CSS ile ters çevriliyor (`order`).
            */}
            {waNumara && (
              <a
                href={`https://wa.me/${waNumara}`}
                target="_blank"
                rel="noopener noreferrer"
                className="kb-footer-wa"
                style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "9px 13px", borderRadius: 16,
                  background: "var(--s1)", border: "1px solid var(--bd-kart)",
                  textDecoration: "none", color: "var(--tx)",
                  flex: "0 1 auto",
                }}
              >
                {/*
                  ⚠ İKİ AYRI DÜZEN.

                  Masaüstü: mağaza kartlarıyla birebir aynı —
                  solda ikon, sağda "WhatsApp", altında numara.
                  "İhbar hattı" yazısı kartı diğerlerinden geniş
                  yapıyordu.

                  Mobil: ikon ve etiket üstte, numara altta büyük
                  ve ortalı (CSS ile).
                */}
                <span className="kb-wa-ikon" style={{
                  display: "grid", placeItems: "center",
                  height: 22, minWidth: 22, flexShrink: 0,
                  color: "#25D366",
                }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
                    strokeLinejoin="round" aria-hidden>
                    <path d="M20.5 11.6a8.4 8.4 0 0 1-12.4 7.4L3.5 20.5l1.6-4.5A8.4 8.4 0 1 1 20.5 11.6z" />
                  </svg>
                </span>

                <span className="kb-wa-metin" style={{ minWidth: 0 }}>
                  <span className="kb-wa-etiket" style={{
                    display: "block", fontSize: 12.5, fontWeight: 700,
                    whiteSpace: "nowrap",
                  }}>
                    WhatsApp
                  </span>
                  {/*
                    ⚠ NUMARA YEŞİL — ETİKET NORMAL METİN RENGİ.
                    Numara gri (`--mu`) idi ve ikincil bilgi gibi
                    duruyordu; ihbar hattında asıl aranan o.
                  */}
                  <span className="kb-wa-numara" style={{
                    display: "block", fontSize: 11, color: "#25D366",
                    fontWeight: 700, marginTop: 1, whiteSpace: "nowrap",
                  }}>
                    {waGosterim}
                  </span>
                </span>
              </a>
            )}
          </div>
        </div>
      )}

      <div
        style={{
          maxWidth: "var(--max-head)", marginInline: "auto",
          padding: "18px var(--gut) 22px",
        }}
        className="kb-footer-alt"
      >
        {/*
          ⚠ SOSYAL DÜĞMELER BAĞLANTILARIN BAŞINDA.
          Ayrı bir şerit olarak üstte duruyordu; footer üç
          katmanlı görünüyordu. Masaüstünde aynı satırın
          başına alındı, mobilde bağlantıların ALTINA
          geçiyor (CSS ile).
        */}
        <div className="kb-footer-sosyal">
          <SosyalBaglantilar settings={settings} boyut={32} />
        </div>

        <div className="kb-footer-linkler">
      {items.length
        ? items.map((i) => (
            <Link key={i.id} href={navHref(i, locale)} style={{ color: "var(--mu)" }}>
              {navLabel(i, locale, dict)}
            </Link>
          ))
        : kurumsal.map((c) => (
            <Link
              key={c.slug}
              href={href(locale, "page", c.slug)}
              style={{ color: "var(--mu)" }}
            >
              {dict.footer[c.anahtar]}
            </Link>
          ))}

      {/*
        ⚠ POLİTİKALAR VE YAZARLAR SABİT.
        Bunlar panelden yönetilen içeriğe açılan iki liste
        sayfası; `nav_items`'a bırakılsaydı yönetici silmeyi
        unutunca ya da eklemeyi atlayınca yasal metinlere
        erişim tamamen kapanabilirdi.
      */}
      <Link href={href(locale, "politikalar")} style={{ color: "var(--mu)" }}>
        {dict.footer.policies}
      </Link>
      {politikalar.map((p) => (
        <Link key={p.slug} href={href(locale, "politikalar", p.slug)} style={{ color: "var(--mu)" }}>
          {p.title?.[locale] || p.title?.tr || p.slug}
        </Link>
      ))}
      <Link href={href(locale, "category")} style={{ color: "var(--mu)" }}>
        {dict.kategoriler.baslik}
      </Link>
      <Link href={href(locale, "yazarlar")} style={{ color: "var(--mu)" }}>
        {dict.footer.authors}
      </Link>
      {/* yama 312: ölçüm kimliği varsa çerez bandı yeniden açılabilir */}
      {(settings.analytics_id || settings.meta_pixel_id) && (
        <span style={{ color: "var(--mu)" }}>
          <CerezTercihDugmesi etiket={dict.cerez.tercihler} />
        </span>
      )}

        </div>

        <span className="kb-footer-telif">
          {/* yama 312: panel › Genel › Altbilgi metni (boşsa yıl ve site adı) */}
          {settings.telif_metni?.trim()
            ? settings.telif_metni.replace(/\{yil\}/g, String(new Date().getFullYear()))
            : `© ${new Date().getFullYear()} ${settings.site_name}`}
        </span>
      </div>
    </footer>
  );
}
