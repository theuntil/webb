/* Panel metin değişiklikleri: sözlüğe güvenli birleştirme */
import { metinleriUygula, metinOku } from "../i18n/metin-birlestir";

let hata = 0;
const esit = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};
const tr = { nav: { home: "Ana sayfa", search: "Ara" }, n: { m: "{n} dk okuma" } };
const en = { nav: { home: "Home", search: "Search" }, n: { m: "{n} min read" } };

esit("değişiklik yoksa aynı nesne", metinleriUygula(en, "en", {}, null) === en, true);
const s = metinleriUygula(en, "en", { "nav.home": "Front page", "nav.search": "", "yok.anahtar": "x", "__proto__.polluted": "x", "nav": "x" },
  { sozluk: tr, degisiklik: { "nav.search": "Arama yap" } });
esit("yazı değişir", s.nav.home, "Front page");
esit("boş → Türkçe değişikliği", s.nav.search, "Arama yap");
esit("hazır sözlük değişmez", en.nav.home, "Home");
esit("bilinmeyen anahtar eklenmez", metinOku(s, "yok.anahtar"), undefined);
esit("nesne yazının üstüne yazılmaz", typeof s.nav, "object");
esit("prototip kirlenmez", ({} as Record<string, unknown>).polluted, undefined);
const s2 = metinleriUygula(en, "en", { "nav.search": "" }, { sozluk: tr, degisiklik: {} });
esit("boş → hazır Türkçe", s2.nav.search, "Ara");
const s3 = metinleriUygula(tr, "tr", { "nav.home": "", "n.m": "{n} dakikada okunur" }, null);
esit("Türkçe boş yok sayılır", s3.nav.home, "Ana sayfa");
esit("Türkçe değişir", s3.n.m, "{n} dakikada okunur");

if (hata) { console.error(`metinler: ${hata} hata`); process.exit(1); }
console.log("metinler: tamam");
