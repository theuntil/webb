import { koordinatlar, sehirAdi } from "./hizmet-girdi";

let ok = 0, hata = 0;
function sina(ad: string, kosul: boolean) { if (kosul) ok++; else { hata++; console.log("  ✗ " + ad); } }

sina("şehir: Türkçe harfler", sehirAdi("Şanlıurfa") === "Şanlıurfa" && sehirAdi(" Kahramanmaraş ") === "Kahramanmaraş");
sina("şehir: boşluk ve tire", sehirAdi("Afyon  Karahisar") === "Afyon Karahisar" && sehirAdi("Saint-Denis") === "Saint-Denis");
sina("şehir: boş, rakamla başlayan, işaretli girdi yok", sehirAdi("") === null && sehirAdi(null) === null && sehirAdi("1stanbul") === null
  && sehirAdi("İzmir<script>") === null && sehirAdi("a/../b") === null && sehirAdi("x&y=1") === null);
sina("şehir: 60 karakter sınırı", sehirAdi("A".repeat(60)) !== null && sehirAdi("A".repeat(61)) === null);
const y = koordinatlar(null, null);
sina("koordinat yoksa yok (0,0 değil)", y.lat === null && y.lon === null);
const b = koordinatlar("", "");
sina("boş koordinat yok", b.lat === null && b.lon === null);
const t = koordinatlar("41.0082", "28.9784");
sina("koordinat iki ondalık", t.lat === 41.01 && t.lon === 28.98);
const e = koordinatlar("41.0", null);
sina("biri eksikse ikisi de yok", e.lat === null && e.lon === null);
const a = koordinatlar("91", "10"), c = koordinatlar("10", "181"), d = koordinatlar("1e2", "10"), f = koordinatlar("NaN", "1");
sina("aralık dışı ve sayı olmayan yok", a.lat === null && c.lat === null && d.lat === null && f.lat === null);
const n = koordinatlar("-33.86", "-151.2");
sina("eksi koordinat", n.lat === -33.86 && n.lon === -151.2);

console.log(`hizmet girdisi: ${ok} ok, ${hata} hata`);
if (hata) process.exit(1);
