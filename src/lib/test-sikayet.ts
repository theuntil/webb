/**
 * Şikâyet sınavı (30k): hata eşlemesi ve dört dilde iletiler.
 *   npx tsx src/lib/test-sikayet.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SIKAYET_SEBEPLERI, sikayetHatasi } from "./sikayet";

let pass = 0, fail = 0;
function check(ad: string, kosul: boolean, ayrinti?: unknown) {
  if (kosul) { pass++; console.log(`  ok   ${ad}`); } else { fail++; console.log(`  FAIL ${ad}`, ayrinti ?? ""); }
}
console.log("\n=== ŞİKÂYET (30k) ===");
check("bulunamadı", sikayetHatasi({ code: "P0002", message: "Yorum bulunamadı" }) === "bulunamadi");
check("giriş", sikayetHatasi({ code: "42501", message: "Giriş yapmalısınız" }) === "girisGerekli");
check("askıda", sikayetHatasi({ code: "42501", message: "Hesabınız askıya alınmış" }) === "askida");
check("kendi yorumu", sikayetHatasi({ code: "22023", message: "Kendi yorumunuzu şikâyet edemezsiniz" }) === "kendi");
check("geçersiz sebep genel hata", sikayetHatasi({ code: "22023", message: "Geçersiz sebep" }) === "hata");
check("saatlik sınır", sikayetHatasi({ code: "P0001", message: "Saatlik şikâyet sınırına ulaştınız" }) === "sinir");
check("bilinmeyen", sikayetHatasi(null) === "hata");
/* 43: e-posta doğrulaması gerekli ve şikâyet kapalı artık ayrı (genel "hata" değil) */
check("doğrulama gerekli (KB438)", sikayetHatasi({ code: "KB438", message: "Bunun için önce e-posta adresini doğrula" }) === "dogrulaOnce");
check("şikâyet kapalı (KB442)", sikayetHatasi({ code: "KB442", message: "Şikâyet etme şu an kapalı" }) === "kapali");
check("yedi sebep", SIKAYET_SEBEPLERI.length === 7);

const kok = join(process.cwd(), "src", "i18n", "dictionaries");
const anahtar = ["yorumSikayet", "haberSikayet", "haberBaslik", "yorumBaslik", "aciklama", "sebepSec", "ekNot", "ekNotYer",
  "vazgec", "gonder", "gonderiliyor", "alindi", "girisGerekli", "askida", "sinir", "bulunamadi", "kendi", "hata"];
/* yama 314: kodda yalnız Türkçe sözlük (öteki diller veritabanındaki dil paketlerinde) */
for (const dil of ["tr"]) {
  const s = JSON.parse(readFileSync(join(kok, `${dil}.json`), "utf8")).sikayet as Record<string, unknown> & { sebepler: Record<string, string> };
  check(`${dil}: iletiler`, anahtar.every((k) => typeof s?.[k] === "string" && (s[k] as string).length > 1),
    anahtar.filter((k) => typeof s?.[k] !== "string"));
  check(`${dil}: yedi sebep`, SIKAYET_SEBEPLERI.every((k) => typeof s?.sebepler?.[k] === "string" && s.sebepler[k].length > 1));
}
console.log(`\n${pass} ok, ${fail} fail\n`);
if (fail > 0) process.exit(1);
export {};
