/* ══════════════════════════════════════════════════════════════
   YORUM KURALI İLETİSİ SINAVI (yama 289)     çalıştır: npm test
   /api/yorum'un döndürdüğü kural adı → okurun dilindeki ileti.
   ══════════════════════════════════════════════════════════════ */
import { readFileSync } from "node:fs";
import { kuralIletisi } from "./yorum-kural";

let ok = 0;
let top = 0;
function check(ad: string, kosul: boolean): void {
  top++;
  if (kosul) ok++;
  else console.log(`  ✗ ${ad}`);
}

const ADLAR = ["kural_sik", "kural_gunluk", "kural_yeni_uye", "kural_baglanti", "kural_yazi", "kural_tekrar", "kural_ifade",
  "kural_yanit", "kural_dogrulama", "kural_begeni"];
/* yama 314: kodda yalnız Türkçe sözlük (öteki diller veritabanındaki dil paketlerinde) */
for (const dil of ["tr"]) {
  const s = JSON.parse(readFileSync(new URL(`../i18n/dictionaries/${dil}.json`, import.meta.url), "utf8")) as {
    comments: Record<string, string>;
  };
  const c = s.comments as unknown as Parameters<typeof kuralIletisi>[1];
  const iletiler = ADLAR.map((a) => kuralIletisi(a, c));
  check(`${dil}: her kural için ileti var`, iletiler.every((m) => typeof m === "string" && m.trim().length > 3));
  check(`${dil}: iletiler birbirinden farklı (sık/günlük hariç aynı olamaz)`, new Set(iletiler).size === ADLAR.length);
  check(`${dil}: tanınmayan ad null`, kuralIletisi("ip_engelli", c) === null && kuralIletisi("", c) === null);
}

/* API yolu her kodu bir ada çeviriyor */
const yol = readFileSync(new URL("../app/api/yorum/route.ts", import.meta.url), "utf8");
for (const [kod, ad] of [["KB430", "kural_sik"], ["KB431", "kural_gunluk"], ["KB432", "kural_yeni_uye"], ["KB433", "kural_baglanti"],
  ["KB434", "kural_yazi"], ["KB435", "kural_tekrar"], ["KB436", "kural_ifade"],
  ["KB437", "kural_yanit"], ["KB438", "kural_dogrulama"]] as const) {
  check(`api: ${kod} → ${ad}`, new RegExp(`${kod}: "${ad}"`).test(yol));
}

/* yama 312: tuzak alanı API'de · 35: misafir yolu yok */
check("api: tuzak alanı (website) dolu gelirse sessizce düşer", /website/.test(yol) && /yorum_tuzak_acik/.test(yol));
check("api: girişsiz istek reddedilir (misafir yolu yok)", !/post_guest_comment/.test(yol) && /unauthorized/.test(yol));

console.log(`\n  YORUM KURALI SINAVI: ${ok}/${top}`);
if (ok !== top) process.exit(1);
