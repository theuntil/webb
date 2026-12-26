import type { Dictionary } from "@/i18n/get-dictionary";
import type { Locale } from "@/i18n/config";
import { getScoreBoard, sportsConfigured } from "@/lib/sports";
import { fetchQuotes } from "@/lib/markets";
import { getDutyPharmacies, pharmacyConfigured } from "@/lib/pharmacy";
import { getSelectedCitySlug } from "@/lib/city";
import { getSiteSettings } from "@/lib/settings";
import ScoreStrip from "./ScoreStrip";
import MarketStrip from "./MarketStrip";
import { gecmisiKaydet, gecmisiEkle } from "@/lib/piyasa/gecmis";
import PharmacyStrip from "./PharmacyStrip";

/**
 * KATEGORİYE ÖZEL BÖLÜM
 *
 * Kategori sayfası düz bir haber listesi olmak zorunda değil.
 * Okur spora girdiğinde skoru, ekonomiye girdiğinde kuru,
 * sağlığa girdiğinde nöbetçi eczaneyi arar.
 *
 * Eşleşme kategori SLUG'una göre. Eşleşme yoksa hiçbir şey
 * basılmaz — zorlama widget koymak sayfayı gürültüye boğar.
 *
 * Veri gelmezse bölüm de görünmez; boş kutu göstermeyiz.
 */
const SPORT = new Set(["spor", "sports", "futbol"]);
const FINANCE = new Set(["ekonomi", "finans", "is-dunyasi", "borsa"]);

/** Ekonomi sayfasında en az bu kadar kalem gösteriliyor */
const EN_AZ_KALEM = 5;

/**
 * YEDEK SEMBOLLER — panel listesi yetmezse devreye girer.
 *
 * ⚠ HEPSİ BU SAĞLAYICIDA KARŞILIĞI OLAN SEMBOLLER.
 * Listenin amacı "beş kalem kesin görünsün"; karşılığı olmayan
 * bir sembol koymak amacı boşa çıkarırdı. Döviz üçlüsünün
 * grafiği TCMB serisinden ilk günden dolu geliyor; altın ve
 * gümüşün grafiği kendi kaydımızla gün gün doluyor.
 */
const YEDEK_SEMBOLLER = [
  { key: "USDTRY=X", label: "USD/TRY", kod: "USD" },
  { key: "EURTRY=X", label: "EUR/TRY", kod: "EUR" },
  { key: "GBPTRY=X", label: "GBP/TRY", kod: "GBP" },
  { key: "GRAMALTIN", label: "Gram Altın", kod: "altin" },
  { key: "GUMUS", label: "Gram Gümüş", kod: "gumus" },
] as const;
const HEALTH = new Set(["saglik", "health"]);

export default async function CategoryExtras({
  slug, locale, dict,
}: {
  slug: string;
  locale: Locale;
  dict: Dictionary;
}) {
  const s = await getSiteSettings();

  if (SPORT.has(slug)) {
    if (!sportsConfigured()) return null;
    const board = await getScoreBoard();
    return board ? <ScoreStrip board={board} locale={locale} dict={dict} /> : null;
  }

  if (FINANCE.has(slug)) {
    if (!s.markets_enabled) return null;

    /*
     * ┌─ EKONOMİ SAYFASINDA YALNIZCA ÜÇ KALEM ÇIKIYORDU ⚠️ ───────┐
     * │ Kartlar panelde yazılan "Piyasa şeridi" listesinden        │
     * │ besleniyor. O listede bu sağlayıcıda KARŞILIĞI OLMAYAN    │
     * │ semboller varsa sessizce atlanıyorlar:                      │
     * │   XU100, BZ=F (endeks ve emtia vadelisi) → "desteksiz"     │
     * │ Yedi sembollük bir liste böylece üçe düşebiliyordu.        │
     * │                                                              │
     * │ Artık liste beşin altına düşerse YEDEK SEMBOLLER devreye   │
     * │ giriyor. Panelden ne yazılırsa yazılsın ekonomi sayfası    │
     * │ beş kalem gösteriyor.                                        │
     * └──────────────────────────────────────────────────────────────┘
     */
    let quotes = await fetchQuotes(s.ticker_symbols, { grafik: true });

    if (quotes.length < EN_AZ_KALEM) {
      const varOlan = new Set(quotes.map((q) => q.kod).filter(Boolean));
      const eksikler = YEDEK_SEMBOLLER.filter((y) => !varOlan.has(y.kod));
      if (eksikler.length) {
        /*
         * ⚠ `source` ALANI ŞART AMA KULLANILMIYOR.
         * `TickerSymbol` tipinde eski kaynak seçimi için duruyor;
         * `piyasaQuotes` artık yalnızca `key`e bakıp sembolü
         * kendisi çözüyor. "derived" en nötr değer.
         */
        const ek = await fetchQuotes(
          eksikler.map((y) => ({
            key: y.key, label: y.label, source: "derived" as const,
          })),
          { grafik: true },
        );
        /* Aynı varlık iki kez görünmesin */
        const gorulen = new Set(quotes.map((q) => q.kod).filter(Boolean));
        for (const q of ek) {
          if (quotes.length >= EN_AZ_KALEM) break;
          if (q.kod && gorulen.has(q.kod)) continue;
          if (q.kod) gorulen.add(q.kod);
          quotes = [...quotes, q];
        }
      }
    }

    if (!quotes.length) return null;
    /* 64: ekonomi şeridinde ilk 12 kalem (seçilebilen değer sayısı arttı; geçmiş seri de yalnız bunlar için) */
    quotes = quotes.slice(0, 12);

    /*
     * Mini grafik: dövizler TCMB serisinden geliyor; altın, gümüş
     * ve kripto için kendi günlük kaydımızdan tamamlanıyor
     * (yama 173). Aynı okumada günün değeri de kaydediliyor.
     */
    gecmisiKaydet(quotes);
    quotes = await gecmisiEkle(quotes);

    return <MarketStrip quotes={quotes} locale={locale} dict={dict} />;
  }

  if (HEALTH.has(slug)) {
    if (!pharmacyConfigured()) return null;
    const city = await getSelectedCitySlug();
    const { result } = await getDutyPharmacies(city);
    return result ? <PharmacyStrip duty={result} locale={locale} dict={dict} /> : null;
  }

  return null;
}
