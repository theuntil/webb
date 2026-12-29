/** 73 · Kimlik sunucusu hatası: ret mi, ulaşılamadı mı */
import { jetonReddi } from "./oturum-hatasi";

let ok = 0, hata = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};
es("oturum yok → ret", jetonReddi({ name: "AuthSessionMissingError", status: 400 }), true);
es("süresi dolmuş jeton (403 bad_jwt) → ret", jetonReddi({ status: 403, code: "bad_jwt", name: "AuthApiError" }), true);
es("kapatılmış oturum → ret", jetonReddi({ status: 403, code: "session_not_found" }), true);
es("hata yok ama kişi yok → ret", jetonReddi(null), true);
es("ağ hatası → ret değil", jetonReddi({ name: "AuthRetryableFetchError", status: 0 }), false);
es("kimlik sunucusu 502 → ret değil", jetonReddi({ name: "AuthRetryableFetchError", status: 502 }), false);
es("bilinmeyen 500 → ret değil", jetonReddi({ name: "AuthUnknownError", status: 500 }), false);
console.log(`oturum hatası: ${ok} geçti, ${hata} kaldı`);
if (hata) process.exit(1);
