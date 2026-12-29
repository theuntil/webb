/** 73 · X gönderisi özetinin süzülmesi: metin, bağlantılar, medya, güvenlik */
import { xGonderisiAyristir, xNoGecerli } from "./x-ayristir";

let ok = 0, hata = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { hata++; console.error("BAŞARISIZ:", ad, "\n   gelen   ", JSON.stringify(a), "\n   beklenen", JSON.stringify(b)); }
};
const NO = "1790000000000000001";
const ornek = {
  __typename: "Tweet", id_str: NO, created_at: "2026-12-26T18:40:00.000Z",
  text: "Kars'ta kar yağışı &amp; ulaşım @kuzeybati #Kars https://t.co/abc https://t.co/med",
  display_text_range: [0, 59],
  entities: {
    urls: [{ url: "https://t.co/abc", expanded_url: "https://ornek.com/haber/1", display_url: "ornek.com/haber/1", indices: [43, 59] }],
    user_mentions: [{ screen_name: "kuzeybati", indices: [30, 40] }],
    hashtags: [{ text: "Kars", indices: [37, 42] }],
    media: [{ url: "https://t.co/med", indices: [60, 76] }],
  },
  user: { name: "Kuzeybatı Haber", screen_name: "kuzeybati", profile_image_url_https: "https://pbs.twimg.com/profile_images/1/a_normal.jpg", is_blue_verified: true },
  mediaDetails: [
    { type: "photo", media_url_https: "https://pbs.twimg.com/media/AbC.jpg", original_info: { width: 1200, height: 800 } },
    { type: "photo", media_url_https: "https://kotu.com/x.jpg", original_info: { width: 10, height: 10 } },
    { type: "video", media_url_https: "https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/k.jpg", original_info: { width: 1280, height: 720 } },
  ],
};
const g = xGonderisiAyristir(ornek, NO);
es("kimlik ve kişi", [g?.ad, g?.kullanici, g?.dogrulanmis, g?.avatar], ["Kuzeybatı Haber", "kuzeybati", true, "https://pbs.twimg.com/profile_images/1/a_bigger.jpg"]);
es("metin: kaçış çözülür, medya bağlantısı çıkar", g?.metin.includes("&amp;") === false && g?.metin.includes("t.co/med") === false, true);
es("bağlantı parçası: görünen adres, hedef asıl", g?.parcalar.find((p) => p.a === "https://ornek.com/haber/1")?.t, "ornek.com/haber/1");
es("anma bağlantısı", g?.parcalar.some((p) => p.a === "https://x.com/kuzeybati"), true);
es("fotoğraf yalnız pbs.twimg.com, video kapağı", [g?.fotograflar.length, g?.fotograflar[0]?.url, g?.video?.kapak.startsWith("https://pbs.twimg.com/"), g?.video?.w],
  [1, "https://pbs.twimg.com/media/AbC.jpg?name=medium", true, 1280]);
es("adres ve tarih", [g?.adres, g?.tarih], [`https://x.com/kuzeybati/status/${NO}`, "2026-12-26T18:40:00.000Z"]);
es("hassas gönderide medya yok", xGonderisiAyristir({ ...ornek, possibly_sensitive: true }, NO)?.fotograflar.length, 0);
es("başka gönderinin yanıtı reddedilir", xGonderisiAyristir({ ...ornek, id_str: "123" }, NO), null);
es("silinmiş gönderi (tombstone)", xGonderisiAyristir({ __typename: "TweetTombstone" }, NO), null);
es("bozuk kullanıcı adı", xGonderisiAyristir({ ...ornek, user: { ...ornek.user, screen_name: "kötü ad" } }, NO), null);
es("javascript bağlantısı yok", xGonderisiAyristir({ ...ornek, entities: { urls: [{ expanded_url: "javascript:alert(1)", display_url: "x", indices: [43, 59] }] } }, NO)
  ?.parcalar.some((p) => !!p.a && !p.a.startsWith("https://")), false);
es("avatar başka sunucudan gelmez", xGonderisiAyristir({ ...ornek, user: { ...ornek.user, profile_image_url_https: "https://kotu.com/a.jpg" } }, NO)?.avatar, null);
es("numara biçimi", [xNoGecerli(NO), xNoGecerli("0123"), xNoGecerli("12a"), xNoGecerli("1".repeat(20))], [true, false, false, false]);
es("emoji (kod noktası) dizinleri kaymaz", xGonderisiAyristir({ __typename: "Tweet", id_str: NO, text: "🎉 @ab merhaba", entities: { user_mentions: [{ screen_name: "ab", indices: [2, 5] }] },
  user: { name: "A", screen_name: "ab" } }, NO)?.parcalar, [{ t: "🎉 " }, { t: "@ab", a: "https://x.com/ab" }, { t: " merhaba" }]);
console.log(`x gönderisi: ${ok} geçti, ${hata} kaldı`);
if (hata) process.exit(1);
