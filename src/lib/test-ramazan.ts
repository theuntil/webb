/* 51: ramazan modu — iftara / sahura kalan süre (Türkiye saati) */
import { gunSaniyesi, ramazanDurumu, sayacMetni } from "./ramazan";

let ok = 0, hata = 0;
const es = (ad: string, k: boolean, ek?: unknown) => { if (k) ok++; else { hata++; console.log("BAŞARISIZ:", ad, ek ?? ""); } };

const V = [
  { key: "imsak", time: "06:31" }, { key: "gunes", time: "08:03" }, { key: "ogle", time: "12:47" },
  { key: "ikindi", time: "15:03" }, { key: "aksam", time: "17:24" }, { key: "yatsi", time: "18:52" },
];
/* Türkiye UTC+3 (yaz saati yok): 2026-03-01 12:00 TR = 09:00Z */
const an = (hhmmss: string) => Date.parse(`2026-03-01T${hhmmss}+03:00`);

es("gün saniyesi Türkiye saatiyle", gunSaniyesi(an("12:00:30")) === 12 * 3600 + 30, gunSaniyesi(an("12:00:30")));
const a = ramazanDurumu(V, an("12:00:00"), "06:30");
es("öğlen: iftara kalan", a?.tur === "iftar" && a.saat === "17:24" && a.kalanSn === (5 * 3600 + 24 * 60), a);
const b = ramazanDurumu(V, an("17:24:00"), "06:30");
es("akşam vaktinde: sahura geçer (yarının imsakı)", b?.tur === "sahur" && b.saat === "06:30" && b.kalanSn === (13 * 3600 + 6 * 60), b);
const c = ramazanDurumu(V, an("03:00:00"), "06:30");
es("gece yarısından sonra: bugünün imsakı", c?.tur === "sahur" && c.saat === "06:31" && c.kalanSn === (3 * 3600 + 31 * 60), c);
const d = ramazanDurumu(V, an("06:31:00"), null);
es("imsak vaktinde: iftara kalan", d?.tur === "iftar" && d.saat === "17:24", d);
const e = ramazanDurumu(V, an("20:00:00"), null);
es("yarının imsakı yoksa bugünkü", e?.tur === "sahur" && e.saat === "06:31" && e.kalanSn === (10 * 3600 + 31 * 60), e);
es("akşam vakti yoksa null", ramazanDurumu(V.filter((x) => x.key !== "aksam"), an("12:00:00"), null) === null);
es("sayaç biçimi", sayacMetni(2 * 3600 + 14 * 60 + 5) === "02:14:05" && sayacMetni(0) === "00:00:00" && sayacMetni(-5) === "00:00:00");

console.log(`ramazan: ${ok} geçti, ${hata} başarısız`);
if (hata) process.exit(1);
