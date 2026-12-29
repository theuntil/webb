/*
 * 46: YÜKLENEN DOSYANIN ADI HERKESE AÇIK ADRESE GİRİYOR (avatar/<kişi>/<damga>-<ad>).
 * Adda "banner", "reklam", "ads", "sponsor" ya da 728x90 gibi bir ölçü varsa reklam
 * engelleyiciler adresi tarayıcıda engelliyor (net::ERR_BLOCKED_BY_CLIENT): görsel boş kalıyor.
 * O parçalar anahtardan çıkarılır. Girdi: [a-z0-9-] parçalarından oluşan temiz taban (uzantısız).
 * Panelde aynısı: kuzeybati-admin/src/lib/onek-yetki.ts › engelsizDosyaAdi.
 */
const ENGEL_SOZCUKLERI = new Set([
  "ad", "ads", "adv", "advert", "adverts", "advertise", "advertising", "advertisement", "advertisements",
  "adserver", "adbanner", "adsense", "adservice", "pagead", "doubleclick", "banner", "banners",
  "reklam", "reklamlar", "reklami", "reklamlari", "sponsor", "sponsored", "sponsorlu", "promo", "promoted",
  "popup", "popunder", "affiliate", "tracking", "tracker", "ilan", "ilanlar",
]);
const OLCU_PARCASI = /^\d{2,4}x\d{2,4}$/;
const ENGEL_BASI = /^(reklam|banner|advert|sponsor|adserv|popup|doubleclick)/;

export function engelsizDosyaAdi(taban: string): string {
  return taban.split("-")
    .filter((p) => p !== "" && !ENGEL_SOZCUKLERI.has(p) && !ENGEL_BASI.test(p) && !OLCU_PARCASI.test(p))
    .join("-");
}
