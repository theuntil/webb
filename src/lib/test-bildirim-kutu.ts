/**
 * Bildirim adresi sınavı (30e).   npx tsx src/lib/test-bildirim-kutu.ts
 */
import { bildirimHatasi, bildirimYolu } from "./bildirim-kutu";
import { dilleriAyarla } from "../i18n/config";

/* yama 314: diller panelden — yükseltilmiş bir sitenin kaydı (ru eski adres parçalarıyla), fa parçasız */
dilleriAyarla([
  { kod: "tr", ad: "Türkçe", yon: "ltr", etiket: "tr-TR", bayrak: "tr", varsayilan: true, sira: 0, yollar: {} },
  { kod: "en", ad: "English", yon: "ltr", etiket: "en-GB", bayrak: "gb", varsayilan: false, sira: 10, yollar: { seg: { news: "news", account: "account" } } },
  { kod: "ru", ad: "Русский", yon: "ltr", etiket: "ru-RU", bayrak: "ru", varsayilan: false, sira: 30, yollar: { seg: { news: "novosti", account: "akkaunt" } } },
  { kod: "fa", ad: "فارسی", yon: "rtl", etiket: "fa-IR", bayrak: "ir", varsayilan: false, sira: 40, yollar: {} },
]);

let ok = 0; let top = 0;
function es(ad: string, a: unknown, b: unknown) {
  top++;
  if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log("  ok  ", ad); }
  else console.error("  ✗   ", ad, "→", a, "beklenen", b);
}

es("haber tr", bildirimYolu("tr", "/haber/deprem-haberi"), "/haber/deprem-haberi");
es("haber en + yorum", bildirimYolu("en", "/haber/deprem#yorum-1a2b"), "/en/news/deprem#yorum-1a2b");
es("hesap", bildirimYolu("tr", "/hesabim?tab=bildirimler"), "/hesabim?tab=bildirimler");
es("hesap ru", bildirimYolu("ru", "/hesabim"), "/ru/akkaunt");
es("dış adres kutuya", bildirimYolu("tr", "https://kotu.example/x"), "/hesabim?tab=bildirimler");
es("protokolsüz dış", bildirimYolu("tr", "//kotu.example"), "/hesabim?tab=bildirimler");
es("boş kutuya", bildirimYolu("en", null), "/en/account?tab=bildirimler");
es("bilinmeyen yol kutuya", bildirimYolu("tr", "/admin/x"), "/hesabim?tab=bildirimler");
es("yol çıkma yok", bildirimYolu("tr", "/haber/../x"), "/hesabim?tab=bildirimler");
es("yeni dil (parça kaydı yok): öntanımlı parça", bildirimYolu("fa", "/haber/deprem#yorum-9"), "/fa/news/deprem#yorum-9");
es("yeni dil kutusu", bildirimYolu("fa", null), "/fa/account?tab=bildirimler");

/* 41: takip/beğeni hatası sebebiyle */
es("hata: doğrulama gerekli (KB438)", bildirimHatasi({ code: "KB438" }), "dogrulaOnce");
es("hata: takip kapalı (KB440)", bildirimHatasi({ code: "KB440" }), "kapali");
es("hata: beğeni kapalı (KB441)", bildirimHatasi({ code: "KB441" }), "kapali");
es("hata: sınır (KB429)", bildirimHatasi({ code: "KB429" }), "cokFazla");
es("hata: oturum yok (42501)", bildirimHatasi({ code: "42501" }), "girisGerekli");
es("hata: bilinmeyen", [bildirimHatasi({ code: "P0002" }), bildirimHatasi(null)], ["hata", "hata"]);

console.log(`\n  BİLDİRİM ADRES SINAVI: ${ok}/${top}`);
if (ok !== top) process.exit(1);
