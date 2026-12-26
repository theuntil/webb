/* 36: yerleşik servislerin sitede görüneceği yerler — yazılmayan yer açık, bozuk değer yok sayılır */
import { gorunumOku, hizmetGorunur } from "./hizmet-gorunum";

let ok = 0, hata = 0;
const es = (ad: string, k: boolean) => { if (k) ok++; else { hata++; console.log("BAŞARISIZ:", ad); } };
es("ayar yok: açık", hizmetGorunur(null, "weather", "ana_sayfa"));
es("yazılmayan yer: açık", hizmetGorunur({ weather: { haber: false } }, "weather", "ana_sayfa"));
es("kapatılan yer: kapalı", !hizmetGorunur({ weather: { haber: false } }, "weather", "haber"));
es("başka servis etkilenmez", hizmetGorunur({ weather: { haber: false } }, "prayer", "haber"));
es("bozuk değer yok sayılır", hizmetGorunur({ weather: { haber: "hayır" } }, "weather", "haber") && hizmetGorunur("x", "weather", "haber"));
es("okuma süzer", JSON.stringify(gorunumOku({ weather: { ana_sayfa: false, "Kötü Anahtar": true }, "B": {} })) === '{"weather":{"ana_sayfa":false}}');
console.log(`hizmet görünümü: ${ok} ok, ${hata} hata`);
if (hata) process.exit(1);
