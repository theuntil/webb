/* ══════════════════════════════════════════════════════════════
   YAMA 312 · PANEL AYARLARININ SİTEDEKİ KARŞILIĞI     npm test
   Tarih tercihi (saat dilimi, biçim, 12/24), vurgu rengi
   okunurluğu, CSP'de ölçüm kökenleri, sözlük anahtarları.
   ══════════════════════════════════════════════════════════════ */
import { existsSync, readFileSync } from "node:fs";
import { tarihTercihiAyarla, formatDate, fullDate, formatTime, tamTarih } from "./format";
import { okunurVurgu, karsitlik, hexCoz, uzerindekiYazi, koyudaOkunur, renkDuzelt } from "./renk";
import { siteCsp } from "./csp";
import { cihazTuru } from "./cihaz-turu";

let ok = 0;
let top = 0;
function check(ad: string, kosul: boolean): void {
  top++;
  if (kosul) ok++;
  else console.log(`  ✗ ${ad}`);
}

const ISO = "2026-11-29T12:05:00Z";   // İstanbul 15:05, Londra 12:05, Berlin 13:05

/* varsayılan: bugünkü çıktı aynen */
tarihTercihiAyarla(null);
const once = formatDate(ISO, "tr");
check("varsayılan: İstanbul saati", /15[.:]05/.test(once));
check("varsayılan: ay adı (uzun biçim)", /Kas/.test(once));

tarihTercihiAyarla({ saat_dilimi: "Europe/London", tarih_bicimi: "nokta", saat_bicimi: 24 });
check("nokta + Londra", formatDate(ISO, "tr") === "29.11.2026 12:05");
check("nokta: saatsiz", formatDate(ISO, "tr", false) === "29.11.2026");
check("nokta: tam sayısal", fullDate(ISO, "tr") === "29.11.2026");

tarihTercihiAyarla({ saat_dilimi: "Europe/Berlin", tarih_bicimi: "iso", saat_bicimi: 24 });
check("iso + Berlin", formatDate(ISO, "tr") === "2026-11-29 13:05");
check("iso: tam tarih", tamTarih(ISO, "en") === "2026-11-29 13:05");

tarihTercihiAyarla({ saat_dilimi: "Europe/Istanbul", tarih_bicimi: "uzun", saat_bicimi: 12 });
const s12 = formatTime(ISO, "en");
check("12 saat: ÖS/PM işareti", /PM/i.test(s12) && /0?3:05/.test(s12));

tarihTercihiAyarla({ saat_dilimi: "Asia/Tokyo", tarih_bicimi: "bozuk", saat_bicimi: 99 });
check("tanınmayan değer varsayılana düşer", formatDate(ISO, "tr") === once);
tarihTercihiAyarla(null);

/* vurgu rengi: panelin altı tonu beyaza karşı okunur hâle gelir, aile korunur */
const beyaz = hexCoz("#FFFFFF")!;
for (const r of ["#9FE870", "#FFC091", "#A0E1E1", "#FFD7EF", "#FFEB69", "#163300"]) {
  const v = okunurVurgu(r)!;
  check(`vurgu ${r} → ${v} okunur (≥4.5)`, !!v && karsitlik(hexCoz(v)!, beyaz) >= 4.5);
}
check("koyu ton olduğu gibi kalır", okunurVurgu("#163300") === "#163300");
/* 41: vurgu dolgu olarak birebir; üstündeki yazı okunur olanı (açık yeşilde siyah, koyu yeşilde beyaz) */
check("dolgu üstü yazı: açık ton → siyah", uzerindekiYazi("#9FE870") === "#0E0F0C" && uzerindekiYazi("#FFEB69") === "#0E0F0C");
check("dolgu üstü yazı: koyu ton → beyaz", uzerindekiYazi("#163300") === "#FFFFFF" && uzerindekiYazi("#A31E1A") === "#FFFFFF");
for (const r of ["#163300", "#1F4FD1", "#A31E1A", "#9FE870"]) {
  const v = koyudaOkunur(r)!;
  check(`koyu temada ${r} → ${v} okunur (≥4.5)`, karsitlik(hexCoz(v)!, [11, 12, 10]) >= 4.5);
}
check("koyu temada açık ton olduğu gibi", koyudaOkunur("#9FE870") === "#9FE870");
check("renk biçimi", renkDuzelt("#9fe870") === "#9FE870" && renkDuzelt("red") === null && uzerindekiYazi(null) === null);
check("geçersiz renk: null", okunurVurgu("kırmızı") === null && okunurVurgu(null) === null);

/* CSP: ölçüm betikleri ve bağlantıları (yalnız onayla yüklenir) */
const csp = siteCsp("https://sb.ornek.com", null);
check("csp: GA betiği", /script-src[^;]*https:\/\/www\.googletagmanager\.com/.test(csp));
check("csp: Pixel betiği", /script-src[^;]*https:\/\/connect\.facebook\.net/.test(csp));
check("csp: GA bağlantısı", /connect-src[^;]*google-analytics\.com/.test(csp));

/* sözlük: yeni anahtarlar her dilde */
/* yama 314: kodda yalnız Türkçe sözlük (öteki diller veritabanındaki dil paketlerinde) */
for (const dil of ["tr"]) {
  const s = JSON.parse(readFileSync(new URL(`../i18n/dictionaries/${dil}.json`, import.meta.url), "utf8")) as Record<string, Record<string, string>>;
  const gerek: [string, string][] = [
    ["cerez", "kabul"], ["cerez", "reddet"], ["cerez", "tercihler"], ["etkilesim", "loginClosed"],
    ["etkilesim", "deleteClosedNoMail"], ["comments", "replyClosed"],
  ];
  check(`${dil}: yeni metinler`, gerek.every(([a, b]) => typeof s[a]?.[b] === "string" && s[a][b].trim().length > 1));
}

/* 35: misafir yorumu ve misafir beğenisi yok — girişsiz yorum 401, misafir beğeni ucu kaldırıldı */
const yorum = readFileSync(new URL("../app/api/yorum/route.ts", import.meta.url), "utf8");
/* 74: oturum çözümü ayrı işlevde (çerez ya da uygulamanın Bearer jetonu); girişsiz istek yine 401 "unauthorized" */
check("api: misafir yolu yok, girişsiz 401", !/post_guest_comment/.test(yorum)
  && /if \(!user\) (\{\s*)?return NextResponse\.json\(\{ error: "unauthorized" \}, \{ status: 401 \}\)/.test(yorum)
  && /x-kb-sunucu|sunucuBasligi\(/.test(yorum));
check("api: misafir beğeni ucu yok", !existsSync(new URL("../app/api/begeni/route.ts", import.meta.url)));
check("api: kodla giriş ucu yok", !existsSync(new URL("../app/api/giris-kodu/route.ts", import.meta.url)));
const baslik = readFileSync(new URL("../components/article/ArticleHeader.tsx", import.meta.url), "utf8");
check("haber: beğeni/kaydet girişsizse giriş ister, paylaşım hep açık", /if \(!girisli\) \{ girisIste\(\); return; \}/.test(baslik)
  && !/misafir|kb_misafir_kayit|\/api\/begeni|paylasAcik/.test(baslik));

/* cihaz türü (denetim S-03): küçük masaüstü penceresi mobil sayılmaz */
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";
check("cihaz: dar masaüstü penceresi", cihazTuru({ ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130", mobilIpucu: false, genislik: 600 }) === "desktop");
check("cihaz: iPhone", cihazTuru({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148", genislik: 1000 }) === "mobile");
check("cihaz: iPadOS (dokunmatik Mac)", cihazTuru({ ua: MAC, dokunmaNoktasi: 5, genislik: 1180 }) === "tablet");
check("cihaz: gerçek Mac", cihazTuru({ ua: MAC, dokunmaNoktasi: 0, genislik: 1440 }) === "desktop");
check("cihaz: Android tablet", cihazTuru({ ua: "Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/130 Safari/537.36", genislik: 1200 }) === "tablet");
check("cihaz: Android telefon yatay", cihazTuru({ ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130 Mobile Safari/537.36", genislik: 900 }) === "mobile");
check("cihaz: bilinmeyen → genişlik", cihazTuru({ ua: "", genislik: 800 }) === "tablet");

console.log(`\n  AYAR 312 SINAVI: ${ok}/${top}`);
if (ok !== top) process.exit(1);
