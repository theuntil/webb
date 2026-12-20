/* ══════════════════════════════════════════════════════════════
   CLOUDFLARE ADRES SINAVI       çalıştır:  npm test

   `cloudflareMi` kararı iki yerde kullanılıyor ve ikisi de
   sessizce yanlış olabiliyor:
     · yanlış `true`  → uydurma `CF-Connecting-IP` başlığına
       güvenilir, hız sınırı tek satırla atlatılır
     · yanlış `false` → Cloudflare arkasında gerçek ziyaretçi
       hiç görülmez, bütün trafik tek adrese yazılır

   ⚠ IPv6 `::` KISALTMASI EN KOLAY KAÇIRILAN YER. Genişletme
     yapılmazsa "2606:4700::1" eşleşmez ve karar sessizce
     yanlış tarafa düşer.
   ══════════════════════════════════════════════════════════════ */
import { cloudflareMi } from "./cloudflare-ip";

let ok = 0, top = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  top++;
  if (a === b) ok++;
  else console.log(`  ✗ ${ad}: ${JSON.stringify(a)} olmali ${JSON.stringify(b)}`);
};

/* ── Cloudflare IPv4 ── */
for (const ip of [
  "173.245.48.1", "103.21.244.5", "103.22.200.9", "103.31.4.1",
  "141.101.64.1", "108.162.192.1", "190.93.240.1", "188.114.96.1",
  "197.234.240.1", "198.41.128.1", "162.158.0.1", "162.159.255.254",
  "104.16.0.1", "104.23.255.254", "104.24.0.1", "104.27.255.254",
  "172.64.0.1", "172.71.255.254", "131.0.72.1",
]) es(`cf4 ${ip}`, cloudflareMi(ip), true);

/* ── Cloudflare IPv6 (kısaltmalı ve açık yazım) ── */
for (const ip of [
  "2400:cb00::1", "2606:4700::1", "2606:4700:0:0:0:0:0:1",
  "2803:f800::1", "2405:b500::1", "2405:8100::1",
  "2a06:98c0::1", "2a06:98c7:ffff::1", "2c0f:f248::1",
]) es(`cf6 ${ip}`, cloudflareMi(ip), true);

/* ── Cloudflare OLMAYAN ── */
for (const ip of [
  "8.8.8.8", "203.0.113.50", "1.1.1.1",            // 1.1.1.1 DNS, aralıkta değil
  "104.15.255.254", "104.28.0.1", "172.63.255.254", "172.72.0.1",
  "162.157.255.254", "162.160.0.1", "131.0.71.255", "131.0.76.1",
  "72.61.80.106", "10.0.0.1", "172.17.0.1", "127.0.0.1",
  "2001:db8::1", "2606:4701::1", "2a06:98c8::1", "::1", "fe80::1",
]) es(`degil ${ip}`, cloudflareMi(ip), false);

/* ── Bozuk girdi: "bilmiyorum" → false (başlığa güvenme) ── */
for (const ip of [
  "", "  ", "abc", "1.2.3", "1.2.3.4.5", "256.1.1.1", "1.2.3.999",
  "2606:4700:::1", "gggg::1", "::ffff:104.16.0.1",
]) es(`bozuk ${JSON.stringify(ip)}`, cloudflareMi(ip), false);

es("null", cloudflareMi(null), false);
es("undefined", cloudflareMi(undefined), false);
es("koseli parantez", cloudflareMi("[2606:4700::1]"), true);
es("bolge eki", cloudflareMi("fe80::1%eth0"), false);
es("bosluklu", cloudflareMi("  104.16.0.1  "), true);

console.log(`\n  CLOUDFLARE SINAVI: ${ok}/${top}`);
process.exit(ok === top ? 0 : 1);
