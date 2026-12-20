/* 36: yerleşik servis ayarları — site panelin yazdığını okur; bozuk değer varsayılana döner */
import { hizmetAyarOku, HIZMET_AYAR_VARSAYILAN, namazYontemAdi, vikiListeleri } from "./hizmet-ayar";

let ok = 0, hata = 0;
const es = (ad: string, k: boolean, ek?: unknown) => { if (k) ok++; else { hata++; console.log("BAŞARISIZ:", ad, ek ?? ""); } };

es("boş: varsayılan (eski davranış)", JSON.stringify(hizmetAyarOku(undefined)) === JSON.stringify(HIZMET_AYAR_VARSAYILAN));
const A = hizmetAyarOku({ weather: { gun: 3, saatlik: false }, prayer: { yontem: 4, ikindi: "x" }, quake: { min: 4, gun: 7 }, onthisday: { turler: ["dogumlar"], adet: 9 } });
es("geçerli değerler", A.weather.gun === 3 && !A.weather.saatlik && A.prayer.yontem === 4 && A.quake.min === 4 && A.quake.gun === 7, A);
es("bozuk alan varsayılan", A.prayer.ikindi === "standart" && A.onthisday.adet === 3, A);
es("yöntem adı", namazYontemAdi(13) === "Diyanet İşleri Başkanlığı" && namazYontemAdi(99) === "Diyanet İşleri Başkanlığı");
es("viki listeleri", vikiListeleri(["olaylar", "olumler"]).join(",") === "selected,events,deaths" && vikiListeleri([]).join(",") === "selected,events");

console.log(`hizmet ayarları (site): ${ok} geçti, ${hata} başarısız`);
if (hata) process.exit(1);
