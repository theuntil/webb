/* 34: okurun profil fotoğrafı yüklemesi — geçici hatada yeniden deneme, kalıcı hatada hemen durma (XHR/fetch taklit) */
import { r2Yukle, yuklemeYenidenDenenir, imzaYenidenDenenir, YUKLEME_BEKLEME } from "./upload";
import type { Dictionary } from "@/i18n/get-dictionary";

let ok = 0, hata = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};

let putSirasi: Array<number | "ag"> = [];
let putSayisi = 0;
class SahteXhr {
  status = 0; responseText = ""; timeout = 0;
  upload: { onprogress: unknown } = { onprogress: null };
  onload: (() => void) | null = null; onerror: (() => void) | null = null; ontimeout: (() => void) | null = null;
  open() { /* */ }
  setRequestHeader() { /* */ }
  send() {
    putSayisi++;
    const s = putSirasi.shift() ?? 200;
    setTimeout(() => { if (s === "ag") this.onerror?.(); else { this.status = s; this.onload?.(); } }, 5);
  }
}
(globalThis as unknown as { XMLHttpRequest: unknown }).XMLHttpRequest = SahteXhr;
let imzaSirasi: number[] = [];
let imzaSayisi = 0;
globalThis.fetch = (async () => {
  imzaSayisi++;
  const s = imzaSirasi.shift() ?? 200;
  const g = s === 200 ? { url: "https://r2.ornek/imza", key: "avatar/u/1.jpg", publicUrl: "https://medya.ornek/avatar/u/1.jpg" } : { error: s === 429 ? "quota" : "unavailable" };
  return new Response(JSON.stringify(g), { status: s, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const dict = {
  editor: { uploadCors: "CORS", uploadTimeout: "ZAMAN", uploadHttpError: "HTTP {status}", uploadQuota: "KOTA", uploadUnavailable: "YOK",
            uploadNoAddress: "ADRES", uploadBadType: "TUR", uploadTooBig: "BUYUK", uploadVideoOnly: "V", uploadDocOnlyMail: "D", uploadSizeUnknown: "S" },
  common: { loginRequired: "GIRIS", forbidden: "YASAK", rateLimited: "HIZ" },
} as unknown as Dictionary;
const dosya = new Blob([new Uint8Array([1])], { type: "image/jpeg" });
const dene = async () => { try { return { ok: true, key: (await r2Yukle(dosya, "avatar", dict, "a.jpg")).key }; } catch (e) { return { ok: false, hata: (e as Error).message }; } };
const sifirla = (put: Array<number | "ag">, imza: number[] = []) => { putSirasi = put; imzaSirasi = imza; putSayisi = 0; imzaSayisi = 0; };

async function main() {
  es("geçici/kalıcı", [0, 429, 503, 403, 413].map(yuklemeYenidenDenenir), [true, true, true, false, false]);
  es("imza: kota (429) yeniden denenmez", [503, 429, 400].map(imzaYenidenDenenir), [true, false, false]);
  es("iki yeniden deneme", YUKLEME_BEKLEME.length, 2);
  sifirla([502, 200]);
  es("R2 502 sonra başarı", [await dene(), putSayisi], [{ ok: true, key: "avatar/u/1.jpg" }, 2]);
  sifirla([403]);
  es("403 hemen durur", [await dene(), putSayisi], [{ ok: false, hata: "HTTP 403" }, 1]);
  sifirla(["ag", "ag", "ag"]);
  es("ağ hatası üç deneme sonra CORS iletisi", [await dene(), putSayisi], [{ ok: false, hata: "CORS" }, 3]);
  sifirla([200], [429]);
  es("kota yeniden denenmez", [await dene(), imzaSayisi], [{ ok: false, hata: "KOTA" }, 1]);
  sifirla([200], [503, 200]);
  es("imza 503 sonra başarı", [await dene(), imzaSayisi], [{ ok: true, key: "avatar/u/1.jpg" }, 2]);
  console.log(`\nyükleme: ${ok} ok, ${hata} hata\n`);
  if (hata > 0) process.exit(1);
}
void main();
export {};
