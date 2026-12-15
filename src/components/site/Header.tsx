import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { SiteSettings, NavItem, CityRow } from "@/lib/types";
import { navByLocation } from "@/lib/settings";
import { assetUrl } from "@/lib/media";
import { fetchQuotes } from "@/lib/markets";
import TickerBar from "./TickerBar";
import HeaderTools from "./HeaderTools";
import ProgressBar from "./ProgressBar";
import { getKategoriAdlari, getBreaking } from "@/lib/queries";
import SeritDonusumlu from "./SeritDonusumlu";
import SonDakikaSeridi from "./SonDakikaSeridi";
import NavPills from "./NavPills";
import NavSeridiMobil from "./NavSeridiMobil";
import { sehirAdresi } from "./sehir-adresi";
import HeaderDaralt from "./HeaderDaralt";
import Link from "next/link";
/**
 * Header — prototipteki yapının birebir karşılığı.
 *
 * Sıra: ilerleme çubuğu → piyasa şeridi → üst bar (logo, menü,
 * araçlar) → şehir şeridi (masaüstü) → menü pilleri (mobil).
 *
 * Server Component: menü, logo ve piyasa verisi sunucuda çözülür;
 * tarayıcıya yalnızca etkileşimli parçalar iner.
 */
/**
 * Header satırları TAM GENİŞLİK.
 *
 * Gövde içeriği %70'e sınırlı ama header bu sınıra tabi değil:
 * menü, şehir şeridi ve piyasa şeridi ekranın tamamını kullanır.
 */
const ROW: React.CSSProperties = { maxWidth: "var(--max-head)", marginInline: "auto", width: "100%" };
export default async function Header({
  locale, dict, settings, nav, cities,
}: {
  locale: Locale;
  dict: Dictionary;
  settings: SiteSettings;
  nav: NavItem[];
  cities: CityRow[];
  /*
   * ⚠ `active` ÖZELLİĞİ KALDIRILDI — GERİ EKLEMEYİN.
   * Hangi menü öğesinin seçili olduğunu sayfaların bildirmesi
   * isteniyordu; sayfaların çoğu göndermiyordu ve mobil şeritte
   * her sayfada "Ana sayfa" seçili görünüyordu. Aktif öğe artık
   * adres çubuğundan okunuyor (`nav-aktif.ts`), hiçbir sayfanın
   * bir şey göndermesi gerekmiyor.
   */
}) {
  const items = navByLocation(nav, "header");
  /* Sağlayıcı yanıt vermezse şerit hiç gösterilmez (uydurma fiyat göstermeyiz) */
  const quotes = settings.markets_enabled && settings.ticker_enabled
    ? await fetchQuotes(settings.ticker_symbols)
    : [];
  const stripCities = settings.city_strip_slugs.length
    ? cities.filter((c) => settings.city_strip_slugs.includes(c.slug))
    : cities;
  /* Kategori adlarının çevirileri — menüde dile göre değişiyor */
  const kategoriAdlari = await getKategoriAdlari();

  /*
   * ⚠ ŞERİTTEKİ SON DAKİKA — PİYASAYLA DÖNÜŞÜMLÜ.
   * `getBreaking` istek başına önbellekli (`cache`), yani aynı
   * sayfada başka bir yerde de çağrılsa tek sorgu oluyor.
   * Son dakika haberi yoksa şerit dönüşmüyor, piyasa sabit kalıyor.
   */
  const sonDakika = (await getBreaking(5, locale))
    .filter((h) => h.slug && h.title && h.published_at)
    .map((h) => ({ slug: h.slug, title: h.title, zaman: h.published_at }));

  const logoLight = assetUrl(settings.logo_light_key);
  const logoDark = assetUrl(settings.logo_dark_key);
  return (
    <header
      className="kb-ust"
      style={{
        position: settings.header_sticky ? "sticky" : "static",
        top: 0,
        zIndex: 60,
      }}
    >
      <HeaderDaralt />
      {settings.header_progress_bar && <ProgressBar />}
      {/*
        Borsa şeridi — kaydırınca kapanıyor.
        `data-daralan` işaretini CSS okuyor; JS yükseklik
        hesaplamıyor, geçiş GPU'da yapılıyor.
      */}
      <div data-daralan>
        {/*
          ⚠ KENAR BOŞLUĞU YALNIZCA SON DAKİKADA.

          ┌─ ÖNCE İKİSİNDE DE VARDI ⚠️ ─────────────────────────┐
          │ Dolgu bu kapsayıcıya konulmuştu, yani piyasa şeridi │
          │ de aynı boşluğu alıyordu. Piyasa şeridi KAYAN bir   │
          │ akış: kenardan kenara uzanması gerekiyor, iki yanda │
          │ boşluk olunca akış ortada kesilmiş gibi duruyordu.  │
          │                                                        │
          │ "SON DAKİKA" ise sabit bir damga; onun ekranın tam  │
          │ kenarına değmesi kötü görünüyordu — boşluk ona ait. │
          └────────────────────────────────────────────────────────┘

          Dolgu artık burada değil, `SonDakikaSeridi`'nin kendi
          içinde. Piyasa şeridi tam genişlikte akıyor.
        */}
        <div style={ROW}>
          {/*
            ⚠ İKİ ŞERİT TEK SATIRDA.
            Piyasa ve son dakika beş saniyede bir dönüşüyor;
            ikisini alt alta koymak header'ı iki kat uzatırdı.
            Biri yoksa dönüşüm olmuyor, olan sabit duruyor.
          */}
          {/*
            Şerit satırı, GÖSTERİLECEK bir şey varsa basılıyor.
            Son dakika panelden kapatılmışsa sayılmıyor — yoksa
            boş bir satır header'ı gereksiz uzatırdı.
          */}
          {(quotes.length > 0
            || (settings.son_dakika_enabled && sonDakika.length > 0)) && (
            <SeritDonusumlu
              piyasa={quotes.length > 0 ? (
                <TickerBar quotes={quotes} speedSec={settings.ticker_speed_sec} locale={locale} />
              ) : null}
              sonDakika={settings.son_dakika_enabled && sonDakika.length > 0 ? (
                <SonDakikaSeridi
                  haberler={sonDakika}
                  locale={locale}
                  etiket={dict.home.breaking}
                  /*
                   * ⚠ ARTIK PİYASA ŞERİDİNİN HIZI DEĞİL.
                   * İkisi `ticker_speed_sec`'i paylaşıyordu;
                   * başlıklar sembollerden çok daha uzun olduğu
                   * için aynı hızda ya okunmuyor ya sürünüyordu.
                   * Panelden ayrı ayarlanıyor (yama 175).
                   */
                  hiz={settings.son_dakika_hiz_sn}
                  ilerle={0}
                />
              ) : null}
            />
          )}
        </div>
      </div>
      {/* ---- üst bar ---- */}
      <div
        data-topbar
        style={{
          ...ROW,
          /*
            ⚠ TEK SATIR, SARMA YOK.

            `flexWrap: "wrap"` vardı: dar ekranda içerik ikinci
            satıra taşıyor, header aşağı doğru büyüyor ve dikey
            denge bozuluyordu. Kaydırma modunda şeritler
            kapanınca kalan boşluk da buradan geliyordu.

            Artık sabit yükseklik: üstte ve altta tam olarak
            aynı boşluk kalıyor. Sığmayan öğeler kendi içinde
            kısalıyor (logo ve araçlar `flexShrink: 0`).
          */
          display: "flex", flexWrap: "nowrap", alignItems: "center",

          /*
           * ┌─ `overflow: hidden` KALDIRILDI ⚠️ ─────────────────────┐
           * │ Taşmayı durdurmak için buraya `overflow: hidden`     │
           * │ konmuştu. Yan etkisi ağırdı: hizmetler ve hesap      │
           * │ açılır kutuları bu satırın ÇOCUĞU ve satır sabit     │
           * │ 54px yüksekliğinde. Menü düğmenin 10px altında       │
           * │ açılıyor — yani kırpma kutusunun dışında — ve        │
           * │ görünmez oluyordu. "İçeriğin altında kalıyor" diye   │
           * │ görünen şey buydu; z-index ile ilgisi yoktu,         │
           * │ `overflow` kırpması z-index'ten bağımsız çalışır.    │
           * │                                                        │
           * │ Taşmaya sebep olan tek öğe `NavPills` ve o zaten     │
           * │ kendi içinde `minWidth: 0` + `overflowX: auto`       │
           * │ taşıyor; kırpmayı burada yapmaya gerek yok.          │
           * │                                                        │
           * │ `minWidth: 0` KALIYOR: esnek çocukların içerik       │
           * │ genişliğinin altına inebilmesi buna bağlı.           │
           * │                                                        │
           * │ Açılır kutular ayrıca portal'a taşındı — ileride     │
           * │ buraya biri `overflow` eklerse bir daha kırılmasın.  │
           * └────────────────────────────────────────────────────────┘
           */
          minWidth: 0,

          /* ⚠ 320 px'de 14 px boşlukla satır 5 px taşıyordu (ölçüldü): dar ekranda 8 px */
          gap: "var(--ust-bosluk, 14px)", paddingInline: "var(--gut)", paddingBlock: 0,
          /*
           * Yükseklik CSS değişkeninden geliyor: kaydırma
           * modunda daha kısa oluyor (52 → 48) ve header daha
           * az yer kaplıyor. Satır içi sabit sayı verseydik
           * o davranış mümkün olmazdı.
           */
          height: "var(--topbar-h)",
        }}
      >
        <Link
          href={href(locale, "home")}
          aria-label={settings.site_name}
          style={{ display: "flex", alignItems: "center", flexShrink: 0, height: 28 }}
        >
          {logoLight || logoDark ? (
            <>

              <img
                data-logo-light
                src={logoLight ?? logoDark!}
                alt={settings.site_name}
                style={{ height: 26, width: "auto" }}
              />

              <img
                data-logo-dark
                src={logoDark ?? logoLight!}
                alt={settings.site_name}
                style={{ height: 26, width: "auto" }}
              />
            </>
          ) : (
            <span data-metin-logo style={{ fontSize: 21, fontWeight: 800, letterSpacing: "-.04em", color: "var(--tx)" }}>
              {settings.site_name}
            </span>
          )}
        </Link>
        {/*
          Aktif sekme adres çubuğundan bulunuyor — sayfaların
          `active` göndermesine gerek yok.
        */}
        {/* 36: tasarım kimliği — geniş ekranda arama hapı (aynı arama sayfası, ?q=) */}
        <form action={href(locale, "search")} method="get" role="search" className="kb-ara" style={{ order: 1 }}>
          <input type="search" name="q" placeholder={dict.search.placeholder} aria-label={dict.nav.search} autoComplete="off" enterKeyHint="search" />
          <button type="submit" aria-label={dict.nav.search}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </button>
        </form>
        <HeaderTools
          locale={locale}
          dict={dict}
          settings={settings}
          nav={nav}
          cities={stripCities}
          kategoriAdlari={kategoriAdlari}
        />
      </div>
      {/* ---- 36: gezinme satırı (masaüstü) — kategoriler kendi satırında, kaydırınca kapanır ---- */}
      <div data-only="desktop" data-daralan>
        <div style={{ ...ROW, display: "flex", alignItems: "center", height: 40, paddingInline: "var(--gut)" }}>
          <NavPills items={items} locale={locale} dict={dict} kategoriAdlari={kategoriAdlari} />
        </div>
      </div>
      {/* ---- şehir şeridi (masaüstü) ---- */}
      {settings.city_strip_enabled && stripCities.length > 0 && (
        <div data-only="desktop" data-daralan style={{ borderTop: "1px solid var(--bd)" }}>
        <div
          data-hide-sb
          style={{
            ...ROW,
            display: "flex", gap: 22, overflowX: "auto", overflowY: "hidden",
            alignItems: "center", padding: "9px var(--gut) 12px",
          }}
        >
          {stripCities.map((c) => (
            <Link
              key={c.id}
              href={sehirAdresi(locale, c)}
              style={{
                flex: "1 1 auto", minWidth: "max-content",
                fontSize: 13, fontWeight: 500, color: "var(--mu)",
                whiteSpace: "nowrap", textAlign: "center",
              }}
            >
              {c.name}
            </Link>
          ))}
          <Link
            href={href(locale, "konum")}
            style={{
              flex: "1 1 auto", minWidth: "max-content", color: "var(--ac)",
              fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", textAlign: "center",
            }}
          >
            {dict.nav.allCities} →
          </Link>
        </div>
        </div>
      )}
      {/* ---- menü pilleri (mobil) — kaydırınca kapanır ---- */}
      {/*
        ⚠ İKİ KATMAN ŞART.
        Kapanma `display: grid` ile yapılıyor. Bu öğede satır içi
        `display: flex` vardı ve grid'i eziyordu — şerit hiç
        kapanmıyor, header yüksekliği aynı kalıyordu. Dıştaki
        katman kapanmayı, içteki yerleşimi yapıyor.
      */}
      <div data-only="mobile" data-daralan>
        <form action={href(locale, "search")} method="get" role="search" className="kb-ara kb-ara-mobil">
          <input type="search" name="q" placeholder={dict.search.placeholder} aria-label={dict.nav.search} autoComplete="off" enterKeyHint="search" />
          <button type="submit" aria-label={dict.nav.search}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </button>
        </form>
        {/*
          ⚠ ŞERİT KENDİ İSTEMCİ BİLEŞENİNE TAŞINDI.
          Burada doğrudan basılıyordu ve aktif öğeyi `active`
          özelliğinden okuyordu; o özelliği sayfaların çoğu
          göndermediği için mobilde HER SAYFADA "Ana sayfa"
          seçili görünüyordu. Aktif öğeyi adres çubuğundan
          okumak istemci bileşeni gerektiriyor.
        */}
        <NavSeridiMobil
          items={items}
          locale={locale}
          dict={dict}
          kategoriAdlari={kategoriAdlari}
        />
      </div>
    </header>
  );
}