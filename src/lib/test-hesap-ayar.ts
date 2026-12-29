/**
 * Hesap ayarları sınavı (43): veritabanı hatalarının okur iletilerine eşlenmesi,
 * kullanıcı adı kuralı ve 30 günlük kilit, çerez bandı kimlik kuralı, sözlük.
 *   npx tsx src/lib/test-hesap-ayar.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cerezKimlikleri, kullaniciAdiGecerli, kullaniciAdiHatasi, kullaniciAdiKilitli, profilHatasi } from "./hesap-ayar";

let pass = 0, fail = 0;
function check(ad: string, kosul: boolean, ayrinti?: unknown) {
  if (kosul) { pass++; console.log(`  ok   ${ad}`); } else { fail++; console.log(`  FAIL ${ad}`, ayrinti ?? ""); }
}
console.log("\n=== HESAP AYARLARI (43) ===");

/* veritabanındaki gerçek iletiler (update_my_profile, complete_profile, change_username) */
check("profil: oturum", profilHatasi({ code: "42501", message: "Giris gerekli" }) === "oturum");
check("profil: şehir", profilHatasi({ code: "22023", message: "Gecersiz sehir" }) === "sehir");
check("profil: ad boş", profilHatasi({ code: "22023", message: "Ad bos olamaz" }) === "ad");
check("profil: ad zorunlu", profilHatasi({ code: "22023", message: "Ad zorunlu" }) === "ad");
check("profil: bilinmeyen", profilHatasi({ code: "XX000", message: "boom" }) === "genel" && profilHatasi(null) === "genel");
check("kadi: kural (uzunluk)", kullaniciAdiHatasi({ code: "22023", message: "Kullanici adi 3-24 karakter olmali" }) === "kural");
check("kadi: kural (harf)", kullaniciAdiHatasi({ code: "22023", message: "Yalnizca kucuk harf, rakam ve tire kullanilabilir" }) === "kural");
check("kadi: ayrılmış", kullaniciAdiHatasi({ code: "22023", message: "Bu kullanici adi kullanilamaz" }) === "ayrilmis");
check("kadi: alınmış", kullaniciAdiHatasi({ code: "23505", message: "Bu kullanici adi alinmis" }) === "alinmis");
check("kadi: kilitli", kullaniciAdiHatasi({ code: "22023", message: "Kullanici adi 30 gunde bir degistirilebilir" }) === "kilitli");
check("kadi: oturum", kullaniciAdiHatasi({ code: "42501", message: "Giris gerekli" }) === "oturum");

check("kural: geçerli", kullaniciAdiGecerli("ayse-yilmaz") && kullaniciAdiGecerli("abc") && kullaniciAdiGecerli("a1-b2-c3"));
check("kural: geçersiz", !kullaniciAdiGecerli("ab") && !kullaniciAdiGecerli("-ayse") && !kullaniciAdiGecerli("ayse-") && !kullaniciAdiGecerli("ay--se")
  && !kullaniciAdiGecerli("ayşe") && !kullaniciAdiGecerli("a".repeat(25)) && !kullaniciAdiGecerli("ay se"));
const simdi = Date.parse("2026-12-17T12:00:00Z");
check("kilit: 10 gün önce", kullaniciAdiKilitli("2026-12-07T12:00:00Z", simdi));
check("kilit: 31 gün önce açık", !kullaniciAdiKilitli("2026-11-16T11:00:00Z", simdi));
check("kilit: hiç değişmemiş", !kullaniciAdiKilitli(null, simdi) && !kullaniciAdiKilitli("geçersiz", simdi));

check("çerez: geçerli kimlikler", JSON.stringify(cerezKimlikleri("G-ABC1234", "1234567")) === JSON.stringify({ ga: "G-ABC1234", piksel: "1234567" }));
check("çerez: biçimsiz kimlik yok sayılır", JSON.stringify(cerezKimlikleri("UA-1", "<script>")) === JSON.stringify({ ga: null, piksel: null }));
check("çerez: boş", cerezKimlikleri(null, undefined).ga === null);

const s = JSON.parse(readFileSync(join(process.cwd(), "src", "i18n", "dictionaries", "tr.json"), "utf8")) as Record<string, Record<string, unknown>>;
const anahtar = ["grupHesap", "grupIzin", "grupIzinAlt", "degistir", "belirlenmemis", "sehirAlt", "sifreAlt", "dogrulaAlt", "cihaz", "cihazKapali", "anlik", "anlikKapali", "anlikCihazYok",
  "cerezAlt", "veriAlt", "indir", "kullaniciAdiAyrilmis", "acik", "turlerBaslik", "turlerAlt", "kanalYok", "gelenBaslik"];
check("sözlük: hesap ayarları", anahtar.every((k) => typeof s.hesapAyar?.[k] === "string" && (s.hesapAyar[k] as string).length > 1),
  anahtar.filter((k) => typeof s.hesapAyar?.[k] !== "string"));
check("sözlük: okura ortam değişkeni adı gösterilmez (yeni metinler)", !anahtar.some((k) => /MAIL_|_KEY|_URL/.test(String(s.hesapAyar?.[k]))));

/* 44: kayıtta önerilen kullanıcı adı */
{
  const { kullaniciAdiOner, kullaniciAdiGecerli: gecerli } = await import("./hesap-ayar");
  check("öneri: Türkçe harf", kullaniciAdiOner("Ayşe", "Yılmaz") === "ayse-yilmaz", kullaniciAdiOner("Ayşe", "Yılmaz"));
  check("öneri: büyük İ ve Ç", kullaniciAdiOner("İsmail", "Çağlar") === "ismail-caglar", kullaniciAdiOner("İsmail", "Çağlar"));
  check("öneri: soyadsız", kullaniciAdiOner("Mehmet", "") === "mehmet");
  check("öneri: kısa ad tamamlanır", kullaniciAdiOner("Al", "") === "al-okur" && gecerli("al-okur"));
  check("öneri: uzun ad 24'te, sonda tire yok", (() => { const v = kullaniciAdiOner("Muhammed Mustafa", "Abdurrahmanoğlu"); return v.length <= 24 && gecerli(v) && !v.endsWith("-"); })());
  check("öneri: harf yoksa boş", kullaniciAdiOner("!!!", "...") === "");
  check("öneri: aksan", kullaniciAdiOner("José", "Müller") === "jose-muller");
  check("öneri: her sonuç kurala uygun", ["Ayşe Nur", "Ali Rıza", "Ğ Ü", "A", "Zeynep  Kaya"].every((x) => { const [a, ...b] = x.split(" "); const v = kullaniciAdiOner(a!, b.join(" ")); return v === "" || gecerli(v); }));
}

console.log(`\n${pass} ok, ${fail} fail\n`);
if (fail > 0) process.exit(1);
export {};
