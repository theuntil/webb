/* 34/44: okurun profil fotoğrafı yüklemesi — sitenin kendi adresine (sunucu R2'ye yazar; CORS yok);
   geçici hatada yeniden deneme, kalıcı hatada hemen durma (XHR taklit) */
import { r2Yukle, yuklemeYenidenDenenir, imzaYenidenDenenir, YUKLEME_BEKLEME } from "./upload";
import type { Dictionary } from "@/i18n/get-dictionary";
import { gorselTuru } from "./gorsel-turu";
import { engelsizDosyaAdi } from "./dosya-adi";

let ok = 0, hata = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};

type Yanit = number | "ag" | [number, Record<string, unknown>];
let sira: Yanit[] = [];
let istekSayisi = 0;
let sonIstek: { yontem: string; adres: string; tur: string } | null = null;
class SahteXhr {
  status = 0; responseText = ""; timeout = 0;
  upload: { onprogress: unknown } = { onprogress: null };
  onload: (() => void) | null = null; onerror: (() => void) | null = null; ontimeout: (() => void) | null = null;
  private y = ""; private a = ""; private t = "";
  open(yontem: string, adres: string) { this.y = yontem; this.a = adres; }
  setRequestHeader(ad: string, deger: string) { if (ad.toLowerCase() === "content-type") this.t = deger; }
  send() {
    istekSayisi++;
    sonIstek = { yontem: this.y, adres: this.a, tur: this.t };
    const s = sira.shift() ?? 200;
    setTimeout(() => {
      if (s === "ag") { this.onerror?.(); return; }
      const [durum, govde] = Array.isArray(s) ? s : [s, s === 200 ? { key: "avatar/u/1.jpg", publicUrl: "https://medya.ornek/avatar/u/1.jpg" } : { error: "unavailable" }];
      this.status = durum; this.responseText = JSON.stringify(govde); this.onload?.();
    }, 5);
  }
}
(globalThis as unknown as { XMLHttpRequest: unknown }).XMLHttpRequest = SahteXhr;
let fetchSayisi = 0;
globalThis.fetch = (async () => { fetchSayisi++; return new Response("{}", { status: 500 }); }) as typeof fetch;

const dict = {
  editor: { uploadCors: "CORS", uploadTimeout: "ZAMAN", uploadHttpError: "HTTP {status}", uploadQuota: "KOTA", uploadUnavailable: "YOK",
            uploadNoAddress: "ADRES", uploadBadType: "TUR {tur}", uploadTooBig: "BUYUK {n}/{max}", uploadVideoOnly: "V", uploadDocOnlyMail: "D", uploadSizeUnknown: "S" },
  common: { loginRequired: "GIRIS", forbidden: "YASAK", rateLimited: "HIZ" },
} as unknown as Dictionary;
const dosya = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });
const dene = async () => { try { return { ok: true, key: (await r2Yukle(dosya, "avatar", dict, "a.jpg")).key }; } catch (e) { return { ok: false, hata: (e as Error).message }; } };
const sifirla = (s: Yanit[]) => { sira = s; istekSayisi = 0; fetchSayisi = 0; sonIstek = null; };

async function main() {
  es("geçici/kalıcı", [0, 429, 503, 403, 413].map(yuklemeYenidenDenenir), [true, true, true, false, false]);
  es("aktarma: kota (429) yeniden denenmez", [503, 429, 400].map(imzaYenidenDenenir), [true, false, false]);
  es("iki yeniden deneme", YUKLEME_BEKLEME.length, 2);

  sifirla([200]);
  es("aynı köken: PUT /api/yukleme, tür başlıkta", [await dene(), sonIstek], [{ ok: true, key: "avatar/u/1.jpg" }, { yontem: "PUT", adres: "/api/yukleme?ad=a.jpg", tur: "image/jpeg" }]);
  es("R2'ye doğrudan istek yok (imza da alınmıyor)", fetchSayisi, 0);
  sifirla([502, 200]);
  es("502 sonra başarı", [await dene(), istekSayisi], [{ ok: true, key: "avatar/u/1.jpg" }, 2]);
  sifirla([[403, { error: "forbidden" }]]);
  es("403 hemen durur", [await dene(), istekSayisi], [{ ok: false, hata: "YASAK" }, 1]);
  sifirla(["ag", "ag", "ag"]);
  es("ağ hatası üç deneme sonra genel ileti", [await dene(), istekSayisi], [{ ok: false, hata: "YOK" }, 3]);
  sifirla([[429, { error: "quota" }]]);
  es("kota yeniden denenmez", [await dene(), istekSayisi], [{ ok: false, hata: "KOTA" }, 1]);
  sifirla([[400, { error: "badType", deger: { tur: "image/jpeg" } }]]);
  es("tür reddi cümleyle", await dene(), { ok: false, hata: "TUR image/jpeg" });
  sifirla([[413, { error: "tooBig", deger: { n: 9, max: 5 } }]]);
  es("büyük dosya cümleyle", await dene(), { ok: false, hata: "BUYUK 9/5" });
  /* sunucu aktarması: tür dosyanın ilk baytlarından */
  const b = (...x: number[]) => new Uint8Array(x);
  const metin = (t: string) => new Uint8Array([...t].map((c) => c.charCodeAt(0)));
  es("tür: jpeg", gorselTuru(b(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
  es("tür: png", gorselTuru(b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "image/png");
  es("tür: webp", gorselTuru(metin("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  es("tür: gif", gorselTuru(metin("GIF89a....")), "image/gif");
  es("tür: avif", gorselTuru(metin("\0\0\0\x1cftypavif")), "image/avif");
  es("tür: html görsel sayılmaz", gorselTuru(metin("<html><script>")), null);
  es("tür: svg görsel sayılmaz", gorselTuru(metin("<svg xmlns=")), null);
  es("tür: boş", gorselTuru(b()), null);
  /* 46: dosya adındaki reklam süzgeci sözcükleri adrese girmez */
  es("ad: banner ve ölçü çıkar", engelsizDosyaAdi("profil-banner-728x90"), "profil");
  es("ad: reklam/ads/sponsor çıkar", engelsizDosyaAdi("reklam-ads-sponsorlu-tatil"), "tatil");
  es("ad: kelime içi kalır (adana, badminton)", engelsizDosyaAdi("adana-badminton"), "adana-badminton");
  es("ad: hepsi gidince boş", engelsizDosyaAdi("ad-banner-300x250"), "");
  console.log(`\nyükleme: ${ok} ok, ${hata} hata\n`);
  if (hata > 0) process.exit(1);
}
void main();
export {};
