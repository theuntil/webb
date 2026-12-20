/* 50: Instagram gönderisi — gömme sayfasından görsel adresi (saf işlevler) */
import { htmlKacisCoz, igGorselAdresiCoz, igGorselAdresiIzinli, igGorselTuruIzinli, igKoduGecerli } from "./ig-ayristir";

let hata = 0;
const esit = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};

esit("kod geçerli", igKoduGecerli("C2v9hYKLcN-"), true);
esit("kod kısa", igKoduGecerli("abc"), false);
esit("kod yol içeremez", igKoduGecerli("abc/../x"), false);
esit("kod nokta içeremez", igKoduGecerli("abcde.f"), false);
esit("kod dize değil", igKoduGecerli(42), false);

esit("kaçış &amp;", htmlKacisCoz("a&amp;b"), "a&b");
esit("kaçış &#x2F;", htmlKacisCoz("a&#x2F;b"), "a/b");
esit("kaçış &#47;", htmlKacisCoz("a&#47;b"), "a/b");
esit("kaçış sırası (&amp;lt; → &lt;)", htmlKacisCoz("&amp;lt;"), "&lt;");

const cdn = "https://scontent-ist1-1.cdninstagram.com/v/t51.29350-15/123_n.jpg?stp=dst-jpg&_nc_ht=x&oe=ABC";
const html = `<html><head><meta property="og:image" content="https://scontent.fbcdn.net/og.jpg"/></head>
<body><div class="Header"><img class="Avatar" src="https://scontent.cdninstagram.com/avatar.jpg"></div>
<img class="EmbeddedMediaImage" alt="x" src="${cdn.replace(/&/g, "&amp;")}" srcset="a 1x"></body></html>`;
esit("gönderi görseli (avatar değil)", igGorselAdresiCoz(html), cdn);
esit("gönderi görseli yoksa og:image", igGorselAdresiCoz(`<meta content="https://scontent.fbcdn.net/og.jpg" property="og:image">`), "https://scontent.fbcdn.net/og.jpg");
esit("izinsiz sunucu atlanır, sonraki aday", igGorselAdresiCoz(
  `<img class="EmbeddedMediaImage" src="https://kotu.example/x.jpg"><meta property="og:image" content="https://scontent.cdninstagram.com/y.jpg">`),
  "https://scontent.cdninstagram.com/y.jpg");
esit("hiç aday yoksa null", igGorselAdresiCoz("<html>giriş yapın</html>"), null);
esit("boş", igGorselAdresiCoz(""), null);
esit("tek tırnaklı öznitelik", igGorselAdresiCoz(`<img src='https://scontent.cdninstagram.com/z.jpg' class='EmbeddedMediaImage'>`), "https://scontent.cdninstagram.com/z.jpg");

esit("izinli cdninstagram", igGorselAdresiIzinli("https://scontent-ist1-1.cdninstagram.com/a.jpg"), true);
esit("izinli fbcdn", igGorselAdresiIzinli("https://scontent.xx.fbcdn.net/a.jpg"), true);
esit("http değil", igGorselAdresiIzinli("http://scontent.cdninstagram.com/a.jpg"), false);
esit("benzer ad (sonek saldırısı)", igGorselAdresiIzinli("https://cdninstagram.com.kotu.example/a.jpg"), false);
esit("benzer ad (önek)", igGorselAdresiIzinli("https://evilcdninstagram.com/a.jpg"), false);
esit("kullanıcı bilgisi", igGorselAdresiIzinli("https://a@scontent.cdninstagram.com/a.jpg"), false);
esit("port", igGorselAdresiIzinli("https://scontent.cdninstagram.com:8443/a.jpg"), false);
esit("iç ağ", igGorselAdresiIzinli("https://127.0.0.1/a.jpg"), false);
esit("adres değil", igGorselAdresiIzinli("javascript:alert(1)"), false);

esit("tür jpeg", igGorselTuruIzinli("image/jpeg"), true);
esit("tür webp; parametre", igGorselTuruIzinli("image/webp; charset=binary"), true);
esit("tür svg reddedilir", igGorselTuruIzinli("image/svg+xml"), false);
esit("tür html reddedilir", igGorselTuruIzinli("text/html"), false);
esit("tür yok", igGorselTuruIzinli(null), false);

if (hata) { console.error(`ig-ayristir: ${hata} hata`); process.exit(1); }
console.log("ig-ayristir: tamam");
