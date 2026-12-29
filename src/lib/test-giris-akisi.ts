/**
 * Giriş/kayıt/şifre akışı sınavı (43): adım çubuğu, e-posta ve şifre kuralları,
 * dönüş yolu güvenliği, kayıtlı hesap algılama ve sözlükteki akış metinleri.
 *   npx tsx src/lib/test-giris-akisi.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { akisCubugu } from "./akis-cubugu";
import { basHarf, epostaSorunu, guvenliSonraki, kayitliHesapMi, yeniSifreSorunu, SIFRE_EN_AZ } from "./giris-akisi";

let pass = 0, fail = 0;
function check(ad: string, kosul: boolean, ayrinti?: unknown) {
  if (kosul) { pass++; console.log(`  ok   ${ad}`); } else { fail++; console.log(`  FAIL ${ad}`, ayrinti ?? ""); }
}
console.log("\n=== GİRİŞ AKIŞI (43) ===");

/* adım çubuğu — panelin akisCubugu ile aynı sayılar */
const iki = akisCubugu(["E-posta", "Şifre"], 1);
check("2 adım: ilk adımda %5 dolu", iki.dolu === "5%" && iki.kalanSol === "calc(5% + 6px)", iki);
check("2 adım: genişlik 132px", iki.genislik === "132px");
const ikiSon = akisCubugu(["E-posta", "Şifre"], 2);
check("2 adım: son adımda tam dolu", ikiSon.dolu === "100%" && ikiSon.kalanSol === "100%");
check("2 adım: geçerli etiket", ikiSon.noktalar[1].on && !ikiSon.noktalar[0].on);
const dort = akisCubugu(["E-posta", "Kod", "Şifre", "Hazır"], 2);
check("4 adım: 2. adım %33", dort.dolu === "33%", dort.dolu);
check("4 adım: şerit kaymıyor", dort.kaydir === "-0%" && dort.seritGenislik === "100%", dort);
check("4 adım: genişlik 396px", dort.genislik === "396px");
const bes = akisCubugu(["a", "b", "c", "d", "e"], 5);
check("5 adım: şerit kayar (dört görünür)", bes.kaydir === "-25%" && bes.noktalar.filter((n) => n.gorunur).length === 4, bes);
check("5 adım: ilk etiket gizlenir", !bes.noktalar[0].gorunur && bes.noktalar[4].gorunur);
const bitti = akisCubugu(["a", "b", "c"], 2, true);
check("bitti: tam dolu, etkin etiket yok", bitti.dolu === "100%" && bitti.noktalar.every((n) => !n.on) && bitti.anahtar === "f");
check("aralık dışı adım sınırlanır", akisCubugu(["a", "b"], 9).simdi === 2 && akisCubugu(["a", "b"], 0).simdi === 1);
check("adım değişince anahtar değişir", akisCubugu(["a", "b"], 1).anahtar !== akisCubugu(["a", "b"], 2).anahtar);

/* e-posta */
check("boş", epostaSorunu("  ") === "bos");
check("@ yok", epostaSorunu("ali.example.com") === "at");
check("Türkçe karakter", epostaSorunu("ayşe@ornek.com") === "turkce");
check("boşluk", epostaSorunu("ali @ornek.com") === "bosluk");
check("uzantısız", epostaSorunu("ali@ornek") === "bicim");
check("geçerli (kenar boşluğu kırpılır)", epostaSorunu("  ali.veli+haber@ornek.com.tr ") === null);
check("çok uzun", epostaSorunu(`${"a".repeat(250)}@x.co`) === "bicim");

/* şifre */
check("8 karakter sınırı", SIFRE_EN_AZ === 8 && yeniSifreSorunu("1234567") === "kisa" && yeniSifreSorunu("12345678") === null);
check("200 karakter üstü", yeniSifreSorunu("x".repeat(201)) === "uzun" && yeniSifreSorunu("x".repeat(200)) === null);

/* dönüş yolu: açık yönlendirme ve başlık enjeksiyonu yok */
check("site içi yol", guvenliSonraki("/haber/ornek?x=1") === "/haber/ornek?x=1");
check("kök → yok", guvenliSonraki("/") === null);
check("dış adres", guvenliSonraki("https://kotu.example") === null);
check("protokolsüz dış adres", guvenliSonraki("//kotu.example/x") === null);
check("ters bölü", guvenliSonraki("/\\kotu.example") === null);
check("satır sonu", guvenliSonraki("/a\r\nSet-Cookie: x=1") === null);
check("boş/null", guvenliSonraki(null) === null && guvenliSonraki("") === null);

/* kayıtlı hesap */
check("hata metni: already registered", kayitliHesapMi("User already registered"));
check("onaylı adres: kimliksiz kullanıcı", kayitliHesapMi(null, 0));
check("yeni hesap: kimlik var", !kayitliHesapMi(null, 1));
check("başka hata kayıtlı sayılmaz", !kayitliHesapMi("Password should be at least 6 characters"));

check("baş harf (Türkçe)", basHarf("ilker", "tr") === "İ" && basHarf("", "tr") === "?");

/* sözlük: akışın kullandığı metinler */
const s = JSON.parse(readFileSync(join(process.cwd(), "src", "i18n", "dictionaries", "tr.json"), "utf8")) as Record<string, Record<string, unknown>>;
const akis = ["adimlar", "adimMetni", "tamamlandi", "adimEposta", "adimSifre", "adimProfil", "adimKod", "adimHazir",
  "girisAlt", "girisSifreBaslik", "kayitAlt", "kayitSifreBaslik", "kayitSifreAlt", "profilBaslik", "profilAlt",
  "tamamlaAlt", "hosgeldin", "degistir", "sifreGoster", "sifreGizle", "sifreUzun", "sifreTamamBaslik", "sifreTamamAlt", "giriseDon"];
check("akış metinleri", akis.every((k) => typeof s.akis?.[k] === "string" && (s.akis[k] as string).length > 1),
  akis.filter((k) => typeof s.akis?.[k] !== "string"));
check("adım metni yer tutucuları", ["{n}", "{t}", "{ad}"].every((y) => String(s.akis?.adimMetni).includes(y)));
check("hoş geldin yer tutucusu", String(s.akis?.hosgeldin).includes("{ad}"));
check("sıfırlama 429 iletisi yorum sınırı değil", typeof s.profile?.tooManyTriesRetry === "string" && !/yorum/i.test(String(s.profile?.tooManyTriesRetry)));

console.log(`\n${pass} ok, ${fail} fail\n`);
if (fail > 0) process.exit(1);
export {};
