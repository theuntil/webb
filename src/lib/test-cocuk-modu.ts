/* 31 · M-01: çocuk modu izin listesi — yalnız açıkça uygun (true) olan haber açık kalır */
import { ortulmeli, ortuNedeni } from "../components/site/CocukModu";

let ok = 0, hata = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};

es("mod kapalı: uygun", ortulmeli(false, true), false);
es("mod kapalı: uygun değil", ortulmeli(false, false), false);
es("mod kapalı: incelenmedi", ortulmeli(false, null), false);
es("mod açık: uygun görünür", ortulmeli(true, true), false);
es("mod açık: uygun değil örtülür", ortulmeli(true, false), true);
es("mod açık: null örtülür", ortulmeli(true, null), true);
es("mod açık: alan yok örtülür", ortulmeli(true, undefined), true);
es("neden: uygun değil", ortuNedeni(false), "uygun_degil");
es("neden: null incelenmedi", ortuNedeni(null), "incelenmedi");
es("neden: eksik incelenmedi", ortuNedeni(undefined), "incelenmedi");

console.log(`çocuk modu: ${ok} geçti, ${hata} kaldı`);
if (hata) process.exit(1);
