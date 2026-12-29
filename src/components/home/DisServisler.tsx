import { hizmetGorunur } from "@/lib/hizmet-gorunum";
import { hizmetAyarOku } from "@/lib/hizmet-ayar";
import { getPrayerTimes } from "@/lib/services";
import { fetchQuotes } from "@/lib/markets";
import { getFeaturedMatch, getScoreBoard } from "@/lib/sports";
import { getDutyPharmacies, pharmacyConfigured } from "@/lib/pharmacy";
import TopStrip from "./TopStrip";
import LeagueTable from "./LeagueTable";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Article, SiteSettings } from "@/lib/types";
import { hizmetYok } from "@/lib/tanilama";

/* ══════════════════════════════════════════════════════════════
   DIŞ SERVİSLER — AYRI AKIŞTA

   ┌─ HABERLER NEDEN BEKLİYORDU ⚠️ ────────────────────────────┐
   │ Ana sayfa render edilmeden önce BEŞ dış servis            │
   │ bekleniyordu: borsa, namaz vakti, maç, puan durumu,       │
   │ nöbetçi eczane. Hepsi Supabase dışında, üçüncü taraf.     │
   │                                                             │
   │ Biri yavaşsa (ya da zaman aşımına düşerse) TÜM SAYFA      │
   │ bekliyordu — haberler hazır olmasına rağmen 4-5 saniye    │
   │ boş ekran.                                                  │
   │                                                             │
   │ Bu bileşenler kendi verilerini kendileri çekiyor ve        │
   │ `<Suspense>` ile sarmalanıyor. Haberler ANINDA geliyor;    │
   │ şerit ve puan tablosu hazır olduğunda yerine oturuyor.     │
   └─────────────────────────────────────────────────────────────┘

   Her biri kendi hatasını yutuyor: eczane servisi çökerse
   şeridin geri kalanı yine görünür.
   ══════════════════════════════════════════════════════════════ */

export async function TopStripAsync({
  locale, dict, settings, cityName, citySlug, videolar,
}: {
  locale: Locale;
  dict: Dictionary;
  settings: SiteSettings;
  cityName: string;
  citySlug: string;
  /** 43: ilki kartta, ilk üçü panelde */
  videolar: Article[];
}) {
  /*
   * ┌─ KAPALI HİZMET DE GÜNLÜĞE YAZILIYOR ⚠️ ───────────────────┐
   * │ Buradaki üç `Promise.resolve(null)` kartı sessizce yok   │
   * │ ediyordu. "Panelden kapatılmış" ile "API anahtarı yok"   │
   * │ tamamen farklı iki durum ama ekranda ikisi de aynı       │
   * │ görünüyor: boşluk.                                         │
   * │                                                              │
   * │ Artık sebep günlükte. `[HİZMET]` araması eksik olan her  │
   * │ kartı tek seferde listeliyor.                              │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (!settings.markets_enabled) {
    hizmetYok("Piyasa", "panelden kapatılmış",
      "Panel → Ayarlar → Erişim → Piyasa");
  }
  if (!settings.prayer_enabled) {
    hizmetYok("Namaz vakti", "panelden kapatılmış",
      "Panel → Ayarlar → Erişim → Namaz vakitleri");
  }
  if (!pharmacyConfigured()) {
    hizmetYok("Nöbetçi eczane", "API anahtarı yok",
      "panelde Servisler › İçerik › Nöbetçi eczane'yi bağla");
  }

  /* 51: ramazan modu açıkken namaz kartı ana sayfa görünümü kapalı olsa da şeritte (en başta) */
  const ramazan = settings.prayer_enabled && hizmetAyarOku(settings.hizmet_ayar).prayer.ramazan;
  const [quotes, prayerR, featuredMatch, duty] = await Promise.all([
    /*
     * ┌─ `slice(0, 1)` KARTI YOK EDİYORDU ⚠️ ──────────────────────┐
     * │ Eskiden sembol listesinin yalnızca İLK öğesi               │
     * │ gönderiliyordu. Paneldeki sıranın başında `XU100`          │
     * │ (BIST 100) duruyor ve sağlayıcı endeksleri HİÇ sunmuyor:   │
     * │                                                              │
     * │   [PIYASA] bu kaynakta karşılığı yok: XU100, BZ=F          │
     * │                                                              │
     * │ Tek sembol gönderilip o da çözülemeyince sonuç boş         │
     * │ kalıyor ve piyasa kartı hiç çizilmiyordu — üstteki kayan   │
     * │ şerit TÜM listeyi gönderdiği için orada USD/TRY            │
     * │ görünmeye devam ediyordu. "Şeritte var, kartta yok"        │
     * │ tuhaflığının sebebi buydu.                                   │
     * │                                                              │
     * │ Artık tüm liste gönderiliyor ve ÇÖZÜLEBİLEN ilki           │
     * │ alınıyor: kesme işlemi süzgeçten SONRA.                     │
     * │                                                              │
     * │ ⚠ GRAFİK VERİSİ AÇIK.                                       │
     * │ Kart alan grafiği çiziyor (`AlanGrafik`, 44), o yüzden     │
     * │ geçmiş seri gerekiyor. Bir ara kapatılmıştı — kart o       │
     * │ zaman grafiksizdi ve boşuna istek atmanın anlamı yoktu.    │
     * │                                                              │
     * │ Maliyet sınırlı: seri yalnızca DÖVİZ sembolleri için       │
     * │ çekiliyor ve bir gün önbellekleniyor.                       │
     * └──────────────────────────────────────────────────────────────┘
     */
    settings.markets_enabled
      ? fetchQuotes(settings.ticker_symbols).catch(() => [])
      : Promise.resolve([]),
    settings.prayer_enabled && (ramazan || hizmetGorunur(settings.hizmet_gorunum, "prayer", "ana_sayfa"))
      ? getPrayerTimes(cityName).catch(() => null)
      : Promise.resolve(null),
    getFeaturedMatch().catch(() => null),
    pharmacyConfigured()
      ? getDutyPharmacies(citySlug).then((r) => r.result).catch(() => null)
      : Promise.resolve(null),
  ]);

  return (
    <TopStrip
      locale={locale}
      dict={dict}
      quotes={quotes}
      prayer={prayerR ?? null}
      videolar={videolar}
      match={featuredMatch}
      duty={duty}
      ramazan={ramazan}
    />
  );
}

export async function LeagueTableAsync({
  dict, locale,
}: {
  dict: Dictionary;
  locale: Locale;
}) {
  const board = await getScoreBoard().catch(() => null);
  if (!board) return null;
  return <LeagueTable board={board} dict={dict} locale={locale} />;
}

/**
 * Şerit iskeleti.
 *
 * ┌─ İSKELET GERÇEK ŞERİTLE AYNI ÖLÇÜDE (50) ⚠️ ────────────────┐
 * │ İskelet 92 piksellik sabit kutulardı, gerçek kartlar içeriğe │
 * │ göre 76–109 piksel; şerit gelince sayfa kayıyordu. Artık     │
 * │ iskelet de gerçek şerit de aynı kabı (`.kb-serit`) ve aynı   │
 * │ kart yüksekliği değişkenini (`--serit-kart-h`) kullanıyor.   │
 * └────────────────────────────────────────────────────────────────┘
 */
export function TopStripSkeleton() {
  return (
    <div className="kb-serit" data-hide-sb aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="kb-skeleton kb-serit-iskelet" />
      ))}
    </div>
  );
}
