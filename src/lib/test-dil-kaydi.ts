/* yama 314: sitenin dilleri veritabanından — kayıt, adresler, yön, yedek parçalar */
import {
  dilleriAyarla, dilKodlari, varsayilanDil, dilVar, dilAdi, dilBayragi, dilEtiketi, sayiEtiketi, ogDili, isRtl,
  href, haberYolu, accountHref, accountFromSlug, serviceHref, serviceFromSlug, isServiceSlug,
  canonicalFromLocalized, assertLocale, profilYolu, yolParcasi, icerikDili, dilBilgisiTemizle,
  TEMEL_YOLLAR, YEDEK_YOLLAR,
} from "../i18n/config";
import { dilEsleri, rssBaglantisi } from "./dil-esleri";

let ok = 0, hata = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};

/* 1) kayıt yokken yalnız Türkçe (hazır dil yok) */
es("öntanım: yalnız tr", dilKodlari(), ["tr"]);
es("öntanım: varsayılan tr", varsayilanDil(), "tr");
es("öntanım: haber adresi öneksiz", href("tr", "news", "x"), "/haber/x");
es("öntanım: en kayıtlı değil", dilVar("en"), false);
es("öntanım: bilinmeyen dil varsayılana", assertLocale("en"), "tr");

/* 2) panelden: tr + en (eski adres parçalarıyla) + fa (sağdan sola, parçasız) + fr (bayraksız) */
dilleriAyarla([
  { kod: "tr", ad: "Türkçe", yon: "ltr", etiket: "tr-TR", bayrak: "tr", varsayilan: true, sira: 0, yollar: TEMEL_YOLLAR },
  { kod: "fa", ad: "فارسی", yon: "rtl", etiket: "fa-IR", bayrak: "ir", varsayilan: false, sira: 20, yollar: {} },
  { kod: "en", ad: "English", yon: "ltr", etiket: "en-GB", bayrak: "gb", varsayilan: false, sira: 10,
    yollar: { seg: { news: "news", account: "account" }, hizmet: { weather: "weather" }, hesap: { new: "new" } } },
  { kod: "fr", ad: "Français", yon: "ltr", etiket: "fr-FR", bayrak: null, varsayilan: false, sira: 30, yollar: {} },
  { kod: "XX", ad: "bozuk" },                       // geçersiz kod: atlanır
  { kod: "de", yon: "yukari", etiket: "%%%", yollar: { seg: { news: "Haber!" } } },  // düzeltilir
]);
es("sıra: varsayılan, sonra panel sırası", dilKodlari(), ["tr", "en", "fa", "fr", "de"]);
es("geçersiz kod atlandı", dilVar("XX"), false);
es("bozuk yön ltr", isRtl("de"), false);
es("bozuk etiket dil kodu", dilEtiketi("de"), "de");
es("bozuk parça yok sayıldı", yolParcasi("de", "news"), "news");
es("ad yoksa kod", dilAdi("de"), "DE");
es("fa sağdan sola", isRtl("fa"), true);
es("fa Latin rakam", sayiEtiketi("fa"), "fa-IR-u-nu-latn");
es("og biçimi", ogDili("fa"), "fa_IR");
es("fr bayraksız", dilBayragi("fr"), null);
es("fr adı", dilAdi("fr"), "Français");

/* 3) adresler */
es("tr haber", haberYolu("tr", "deprem", "asayis"), "/asayis/deprem");
es("en haber", haberYolu("en", "deprem", null), "/en/news/deprem");
es("fa haber (yedek parça)", href("fa", "news", "x"), "/fa/news/x");
es("fa hesap (yedek)", href("fa", "account"), "/fa/account");
es("fr politikalar (yedek)", href("fr", "politikalar"), "/fr/policies");
es("tr hizmet öneksiz", serviceHref("tr", "weather"), "/hava-durumu");
es("en hizmet", serviceHref("en", "weather"), "/en/weather");
es("fa hizmet (yedek)", serviceHref("fa", "onthisday"), "/fa/on-this-day");
es("başka dilin hizmet yazımı tanınır", serviceFromSlug("fa", "hava-durumu"), "weather");
es("hizmet yazımı", isServiceSlug("prayer-times") && isServiceSlug("namaz-vakitleri") && !isServiceSlug("asayis"), true);
es("tr hesap alt sayfası", accountHref("tr", "new"), "/hesabim/yeni");
es("fa hesap alt sayfası (yedek)", accountHref("fa", "edit", "42"), "/fa/account/edit/42");
es("hesap yazımı", accountFromSlug("fa", "yeni"), "new");
es("görünen → kanonik", canonicalFromLocalized("tr", "haber"), "news");
es("fa görünen → kanonik", canonicalFromLocalized("fa", "topic"), "konu");
es("tanınmayan parça", canonicalFromLocalized("tr", "news"), null);
es("profil", profilYolu("fa", "yazar", "ali"), "/fa/yazar/ali");
es("içerik dili", icerikDili(), "tr");

/* 4) varsayılan dil değişince ön ek yer değiştirir */
dilleriAyarla([
  { kod: "tr", ad: "Türkçe", yon: "ltr", etiket: "tr-TR", bayrak: "tr", varsayilan: false, sira: 0, yollar: {} },
  { kod: "en", ad: "English", yon: "ltr", etiket: "en-GB", bayrak: "gb", varsayilan: true, sira: 10, yollar: {} },
]);
es("varsayılan en", varsayilanDil(), "en");
es("en öneksiz", href("en", "news", "x"), "/news/x");
es("tr önekli (kodun temel parçası)", href("tr", "news", "x"), "/tr/haber/x");
es("içerik dili tr (yayında)", icerikDili(), "tr");

/* 5) Türkçe yayında değilse içerik varsayılan dilde açılır; boş liste kaydı bozmaz */
dilleriAyarla([{ kod: "en", ad: "English", yon: "ltr", etiket: "en", bayrak: "gb", varsayilan: true, sira: 0, yollar: {} }]);
es("yalnız en", dilKodlari(), ["en"]);
es("içerik dili varsayılana", icerikDili(), "en");
dilleriAyarla([]);
dilleriAyarla(null);
dilleriAyarla([{ kod: "!!" }]);
es("boş/bozuk liste kaydı değiştirmez", dilKodlari(), ["en"]);

/* 6) satır doğrulama */
es("yön ve parça süzgeci", dilBilgisiTemizle({ kod: "fa", yon: "rtl", yollar: { seg: { news: "akhbar", x: "y" }, hizmet: 5 } })?.yollar,
  { seg: { news: "akhbar" }, hizmet: {}, hesap: {} });
es("yedek parçalar TEMEL ile aynı anahtarlar", Object.keys(YEDEK_YOLLAR.seg).sort(), Object.keys(TEMEL_YOLLAR.seg).sort());

/* 7) dil eşleri (hreflang): yayındaki her dilde aynı sayfa, x-default varsayılan, RSS */
dilleriAyarla([
  { kod: "tr", ad: "Türkçe", yon: "ltr", etiket: "tr-TR", bayrak: "tr", varsayilan: true, sira: 0, yollar: TEMEL_YOLLAR },
  { kod: "fr", ad: "Français", yon: "ltr", etiket: "fr-FR", bayrak: "fr", varsayilan: false, sira: 10, yollar: { seg: { search: "recherche" } } },
  { kod: "fa", ad: "فارسی", yon: "rtl", etiket: "fa-IR", bayrak: "ir", varsayilan: false, sira: 20, yollar: {} },
]);
const anaEs = dilEsleri("fr", (l) => href(l, "home"), "Kuzey");
es("ana sayfa kanonik kendi dili", anaEs.canonical, "/fr");
es("ana sayfa eşleri (varsayılan öneksiz, dil kodu)", anaEs.languages, { tr: "/", fr: "/fr", fa: "/fa", "x-default": "/" });
es("RSS bağlantısı", anaEs.types, { "application/rss+xml": [{ url: "/rss", title: "Kuzey" }] });
es("şehir eşleri aynı sayfa", dilEsleri("tr", (l) => href(l, "city", "bursa")).languages,
  { tr: "/bursa", fr: "/fr/bursa", fa: "/fa/bursa", "x-default": "/bursa" });
es("hizmet eşleri dilin parçasıyla", dilEsleri("fa", (l) => serviceHref(l, "weather")).canonical, "/fa/weather");
es("site adı yoksa RSS başlığı", rssBaglantisi("  ")["application/rss+xml"]![0]!.title, "RSS");

console.log(`\ndil kaydı: ${ok} ok, ${hata} hata\n`);
if (hata > 0) process.exit(1);
export {};
