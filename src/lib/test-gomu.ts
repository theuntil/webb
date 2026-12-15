/**
 * Sosyal medya gömüleri — saf işlev sınavı (yama 276 · bölüm 38)
 *   npx tsx src/lib/test-gomu.ts
 *
 * Kurallar veritabanındaki `gomu_gecerli` / `gomuleri_duzenle` ile
 * AYNI olmalı; sunucunun kabul ettiği her öğe burada da geçmeli.
 */
import {
  gomuGecerli, gomuleriOku, gomuAdresi, cerceveAdresi, hesapAdi,
  yukseklikOku, ytKapak, ytOynatici, ilkYukseklik, type Gomu,
} from "./gomu";

let gecen = 0;
let kalan = 0;
function esit(ad: string, gercek: unknown, beklenen: unknown) {
  const a = JSON.stringify(gercek), b = JSON.stringify(beklenen);
  if (a === b) { gecen++; return; }
  kalan++;
  console.error(`✗ ${ad}\n    beklenen ${b}\n    gelen    ${a}`);
}

const ig: Gomu = { platform: "instagram", tur: "gonderi", kimlik: "C8xYz12AbCd" };
const reel: Gomu = { platform: "instagram", tur: "reel", kimlik: "DAbc_12-xyZ" };
const igH: Gomu = { platform: "instagram", tur: "hesap", kimlik: "kuzeybati.haber" };
const xG: Gomu = { platform: "x", tur: "gonderi", kimlik: "1856123456789012345" };
const xH: Gomu = { platform: "x", tur: "hesap", kimlik: "KuzeybatiHaber" };
const yt: Gomu = { platform: "youtube", tur: "video", kimlik: "dQw4w9WgXcQ" };
const kisa: Gomu = { platform: "youtube", tur: "kisa", kimlik: "dQw4w9WgXcQ" };
const ytH: Gomu = { platform: "youtube", tur: "hesap", kimlik: "@KuzeybatıHaber" };

/* ── geçerli öğeler ── */
for (const g of [ig, reel, igH, xG, xH, yt, kisa, ytH,
  { platform: "youtube", tur: "hesap", kimlik: "UC1234567890abcdefghijAB" },
  { platform: "youtube", tur: "hesap", kimlik: "c/KuzeybatiHaber" },
  { platform: "youtube", tur: "hesap", kimlik: "user/kuzeybati" }] as Gomu[]) {
  esit(`geçerli ${g.platform}/${g.tur}/${g.kimlik}`, gomuGecerli(g), g);
}

/* fazla alan atılıyor; Instagram hesabı küçük harfe iniyor */
esit("fazla alan", gomuGecerli({ ...ig, html: "<script>" }), ig);
esit("ig hesap küçük harf", gomuGecerli({ platform: "instagram", tur: "hesap", kimlik: "KuzeyBati.Haber" }), igH);

/* ── geçersiz öğeler ── */
const gecersiz: unknown[] = [
  null, "x", 5, [], {},
  { platform: "tiktok", tur: "gonderi", kimlik: "123" },
  { platform: "x", tur: "gonderi", kimlik: "0123" },
  { platform: "x", tur: "gonderi", kimlik: "12a" },
  { platform: "x", tur: "gonderi", kimlik: "12345678901234567890" },
  { platform: "x", tur: "hesap", kimlik: "bu_ad_cok_uzun_kullanici" },
  { platform: "x", tur: "video", kimlik: "123" },
  { platform: "youtube", tur: "video", kimlik: "kisa" },
  { platform: "youtube", tur: "video", kimlik: "dQw4w9WgXcQ\"" },
  { platform: "youtube", tur: "hesap", kimlik: "@a" },
  { platform: "youtube", tur: "hesap", kimlik: "@a/b<script>" },
  { platform: "youtube", tur: "hesap", kimlik: "javascript:alert(1)" },
  { platform: "instagram", tur: "gonderi", kimlik: "abc" },
  { platform: "instagram", tur: "gonderi", kimlik: "C8xYz12AbCd/../x" },
  { platform: "instagram", tur: "hesap", kimlik: ".gizli" },
  { platform: "instagram", tur: "hesap", kimlik: "a..b" },
  { platform: "instagram", tur: "hesap", kimlik: "ad-soyad" },
  { platform: "instagram", tur: "gonderi", kimlik: 123 },
];
for (const g of gecersiz) esit(`geçersiz ${JSON.stringify(g)}`, gomuGecerli(g), null);

/* ── liste: bozuk atlanıyor, aynısı bir kez (video↔kısa, büyük/küçük hesap), en çok 10 ── */
esit("liste süzme", gomuleriOku([ig, { platform: "x" }, yt, kisa,
  { platform: "x", tur: "hesap", kimlik: "kuzeybatihaber" }, xH]),
  [ig, yt, { platform: "x", tur: "hesap", kimlik: "kuzeybatihaber" }]);
esit("liste değil", gomuleriOku({ 0: ig }), []);
esit("en çok 10", gomuleriOku(Array.from({ length: 14 }, (_, i) => (
  { platform: "x", tur: "gonderi", kimlik: String(100 + i) }))).length, 10);

/* ── adresler ── */
esit("ig adres", gomuAdresi(ig), "https://www.instagram.com/p/C8xYz12AbCd/");
esit("reel adres", gomuAdresi(reel), "https://www.instagram.com/reel/DAbc_12-xyZ/");
esit("ig hesap adres", gomuAdresi(igH), "https://www.instagram.com/kuzeybati.haber/");
esit("x adres", gomuAdresi(xG), "https://x.com/i/status/1856123456789012345");
esit("x hesap adres", gomuAdresi(xH), "https://x.com/KuzeybatiHaber");
esit("yt adres", gomuAdresi(yt), "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
esit("kısa adres", gomuAdresi(kisa), "https://www.youtube.com/shorts/dQw4w9WgXcQ");
esit("yt tutamak", gomuAdresi(ytH), "https://www.youtube.com/@Kuzeybat%C4%B1Haber");
esit("yt kanal", gomuAdresi({ platform: "youtube", tur: "hesap", kimlik: "UC1234567890abcdefghijAB" }),
  "https://www.youtube.com/channel/UC1234567890abcdefghijAB");
esit("yt eski", gomuAdresi({ platform: "youtube", tur: "hesap", kimlik: "user/kuzeybati" }),
  "https://www.youtube.com/user/kuzeybati");
esit("hesap adı", [hesapAdi(igH), hesapAdi(xH), hesapAdi(ytH), hesapAdi(ig),
  hesapAdi({ platform: "youtube", tur: "hesap", kimlik: "UC1234567890abcdefghijAB" })],
  ["@kuzeybati.haber", "@KuzeybatiHaber", "@KuzeybatıHaber", null, null]);
/* Görünmez yön/sıfır genişlik karakteri adı başka göstermesin; adres kimliğin kendisinden */
{
  const sahte = gomuGecerli({ platform: "youtube", tur: "hesap", kimlik: "@reba\u202Ehtiyezuk" });
  esit("cf geçerli", sahte !== null, true);
  esit("cf ad", sahte ? hesapAdi(sahte) : "", "@rebahtiyezuk");
  esit("cf adres", sahte ? gomuAdresi(sahte) : "", "https://www.youtube.com/@reba%E2%80%AEhtiyezuk");
  esit("cf eski", hesapAdi({ platform: "youtube", tur: "hesap", kimlik: "c/\u200B" }), null);
}

/* ── çerçeve adresleri ── */
esit("ig çerçeve", cerceveAdresi(ig, { koyu: false, dil: "tr" }),
  "https://www.instagram.com/p/C8xYz12AbCd/embed/");
esit("reel çerçeve", cerceveAdresi(reel, { koyu: false, dil: "tr" }),
  "https://www.instagram.com/reel/DAbc_12-xyZ/embed/");
esit("ig hesap çerçeve", cerceveAdresi(igH, { koyu: true, dil: "ar" }),
  "https://www.instagram.com/kuzeybati.haber/embed/");
esit("x çerçeve", cerceveAdresi(xG, { koyu: true, dil: "ru" }),
  "https://platform.twitter.com/embed/Tweet.html?id=1856123456789012345&dnt=true&theme=dark&lang=ru");
esit("çerçevesizler", [cerceveAdresi(xH, { koyu: false, dil: "tr" }),
  cerceveAdresi(yt, { koyu: false, dil: "tr" }), cerceveAdresi(ytH, { koyu: false, dil: "tr" })],
  [null, null, null]);
esit("yt kapak", ytKapak(yt.kimlik), "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
esit("yt oynatıcı", ytOynatici(yt.kimlik),
  "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1");

/* ── yükseklik mesajları: köken ve biçim ── */
const IG = "https://www.instagram.com", X = "https://platform.twitter.com";
esit("ig metin", yukseklikOku("instagram", IG, '{"type":"MEASURE","details":{"height":688.4}}'), 689);
esit("ig nesne", yukseklikOku("instagram", IG, { type: "MEASURE", details: { height: 512 } }), 512);
esit("ig yanlış köken", yukseklikOku("instagram", "https://kotu.site", '{"type":"MEASURE","details":{"height":688}}'), null);
esit("ig başka tür", yukseklikOku("instagram", IG, '{"type":"LOADING"}'), null);
esit("ig bozuk", yukseklikOku("instagram", IG, "{bozuk"), null);
esit("x nesne", yukseklikOku("x", X, { "twttr.embed": { method: "twttr.private.resize", params: [{ height: 431, width: 550 }] } }), 431);
esit("x metin", yukseklikOku("x", X, JSON.stringify({ "twttr.embed": { method: "twttr.private.resize", params: [{ height: "302" }] } })), 302);
esit("x başka yöntem", yukseklikOku("x", X, { "twttr.embed": { method: "twttr.private.rendered", params: [{ height: 431 }] } }), null);
esit("x instagram kökeni", yukseklikOku("x", IG, { "twttr.embed": { method: "twttr.private.resize", params: [{ height: 431 }] } }), null);
esit("üst sınır", yukseklikOku("x", X, { "twttr.embed": { method: "twttr.private.resize", params: [{ height: 99999 }] } }), 3000);
esit("alt sınır", yukseklikOku("instagram", IG, { type: "MEASURE", details: { height: 3 } }), 80);
esit("eksi", yukseklikOku("instagram", IG, { type: "MEASURE", details: { height: -5 } }), null);
esit("ilk yükseklik", [ilkYukseklik(ig, 540), ilkYukseklik(igH, 540), ilkYukseklik(xG, 320)], [875, 612, 360]);

console.log(`gömü sınavı: ${gecen}/${gecen + kalan} geçti`);
if (kalan) process.exit(1);
