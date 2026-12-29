/**
 * Haber gövdesi (58) — sitenin kopyası: bağlantı güvenliği, eski biçimlerin okunması, işaretli metin, çeviri yerleşimi.
 *   npx tsx src/lib/test-haber-govde.ts
 * (haber-govde.ts panelde de aynı; panelin sınaması ayrıca editör belgesini sınar.)
 */
import {
  baglantiDuzelt, baglantiGuvenli, ceviriGovdesi, disBaglanti, eskiIsaretVar, eskiIsaretleriCevir, govdeDuzMetin,
  govdeKelimeSayisi, govdeMd, govdeOku, gorselAnahtariGecerli, haberKimlikleri, mdGovde, okunanParcalar, parcalarMd,
  satirIciAyristir, boyutMetni, dosyaUzantisi, ekKimlikleri, medyaAnahtariGecerli, sureMetni, type GovdeBlok, type Parca,
} from "./haber-govde";

let ok = 0, hata = 0;
function esit(ad: string, gercek: unknown, beklenen: unknown): void {
  const a = JSON.stringify(gercek), b = JSON.stringify(beklenen);
  if (a === b) { ok++; return; }
  hata++;
  console.error(`  ✗ ${ad}\n      beklenen ${b}\n      gelen    ${a}`);
}

const ID = "11111111-2222-4333-8444-555555555555";
const ID2 = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ANAHTAR = `news/2026/12/22/${ID2}/govde-ab12cd.webp`;

/* ── bağlantı güvenliği ── */
for (const g of ["https://ornek.com", "http://ornek.com/a?b=1#c", "https://xn--trke-0oa1k.com/yol", "mailto:ad@alan.com",
  "tel:+902125550000", "/gundem/haber-1", "/", "https://ornek.com:8443/x"]) esit(`güvenli: ${g}`, baglantiGuvenli(g), true);
for (const g of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//kotu.com", "/\\kotu.com", "https://a@b.com",
  "https://ornek.com/a b", "vbscript:x", "https://", "ftp://x.com", " https://ornek.com", "https://ornek.com\n", "", "x".repeat(3000)])
  esit(`güvensiz: ${JSON.stringify(g).slice(0, 40)}`, baglantiGuvenli(g), false);
esit("düzelt: alan adı", baglantiDuzelt("ornek.com/x"), "https://ornek.com/x");
esit("düzelt: e-posta", baglantiDuzelt("ad@alan.com"), "mailto:ad@alan.com");
esit("düzelt: javascript yok", baglantiDuzelt("javascript:alert(1)"), null);
esit("düzelt: data yok", baglantiDuzelt("data:text/html;base64,xx"), null);
esit("düzelt: //", baglantiDuzelt("//ornek.com/a"), "https://ornek.com/a");
esit("düzelt: kullanıcı bilgisi yok", baglantiDuzelt("https://iyi.com@kotu.com/"), null);
esit("düzelt: Türkçe alan adı punycode", /^https:\/\/xn--[a-z0-9-]+\.com\/a$/.test(baglantiDuzelt("https://türkçe.com/a") ?? ""), true);
esit("düzelt: telefon boşluksuz", baglantiDuzelt("tel:+90 212 555 00 00"), "tel:+902125550000");
esit("güvensiz: boşluklu telefon", baglantiGuvenli("tel:+90 212"), false);
esit("düzelt: sitenin kendi adresi göreli", baglantiDuzelt("https://site.com/gundem/a?x=1", "https://site.com"), "/gundem/a?x=1");
esit("düzelt: başka site mutlak", baglantiDuzelt("https://baska.com/a", "https://site.com"), "https://baska.com/a");
esit("düzelt: göreli", baglantiDuzelt("/gundem/a"), "/gundem/a");
esit("düzelt: düz sözcük bağlantı değil", baglantiDuzelt("merhaba"), null);
esit("düzelt: port", baglantiDuzelt("ornek.com:8080/a"), "https://ornek.com:8080/a");
esit("dış bağlantı", [disBaglanti("/a", "https://site.com"), disBaglanti("https://site.com/a", "https://site.com"), disBaglanti("https://b.com", "https://site.com")], [false, false, true]);

/* ── okuma: eski biçimler ── */
esit("düz metin gövde", govdeOku("A paragraf.\n\nB paragraf."), [{ type: "paragraph", text: "A paragraf." }, { type: "paragraph", text: "B paragraf." }]);
esit("tek nesne gövde", govdeOku({ text: "Tek" }), [{ type: "paragraph", text: "Tek" }]);
esit("bot blokları (media atlanır, satır sonu boşluk)", govdeOku([{ type: "paragraph", text: "a\nb" }, { type: "media", mediaKey: "x" }, { type: "heading", text: "Ara" }]),
  [{ type: "paragraph", text: "a b" }, { type: "heading", text: "Ara" }]);
esit("p/html", govdeOku([{ type: "p", html: "<b>x</b> y" }]), [{ type: "paragraph", text: "x y" }]);
esit("başlık seviyesi", govdeOku([{ type: "heading", text: "K", level: 3 }, { type: "h2", text: "B" }]), [{ type: "heading", text: "K", level: 3 }, { type: "heading", text: "B" }]);
esit("parçalar geçerli", govdeOku([{ type: "paragraph", text: "ab c", runs: [{ t: "ab", b: true }, { t: " c" }] }]),
  [{ type: "paragraph", text: "ab c", runs: [{ t: "ab", b: true }, { t: " c" }] }]);
esit("parçalar metinle uyuşmuyor → atılır", govdeOku([{ type: "paragraph", text: "ab", runs: [{ t: "xx", b: true }] }]), [{ type: "paragraph", text: "ab" }]);
esit("güvensiz bağlantı parçadan düşer", govdeOku([{ type: "paragraph", text: "x", runs: [{ t: "x", a: "javascript:alert(1)" }] }]), [{ type: "paragraph", text: "x" }]);
esit("liste (eski uygulama metniyle)", govdeOku([{ type: "list", ordered: true, items: [{ text: "bir" }, "iki"] }]),
  [{ type: "list", items: [{ text: "bir" }, { text: "iki" }], text: "1. bir\n2. iki", ordered: true }]);
esit("görsel: geçersiz anahtar atılır", govdeOku([{ type: "image", id: ID, key: "../x", w: 10, h: 5, alt: " a ", caption: "c" }]),
  [{ type: "image", id: ID, w: 10, h: 5, alt: "a", caption: "c" }]);
esit("görsel: kimliksiz atılır", govdeOku([{ type: "image", key: ANAHTAR }]), []);
esit("haber kartı", govdeOku([{ type: "article", id: ID.toUpperCase() }, { type: "article", id: "x" }]), [{ type: "article", id: ID }]);
esit("ayırıcı", govdeOku([{ type: "divider" }]), [{ type: "divider" }]);
esit("anahtar deseni", [gorselAnahtariGecerli(ANAHTAR), gorselAnahtariGecerli("library/x.webp"), gorselAnahtariGecerli(`news/2026/12/22/${ID2}/../x`)], [true, false, false]);
esit("boş bloklar atılır", govdeOku([{ type: "paragraph", text: "  " }, { type: "heading", text: "" }, { type: "list", items: [] }]), []);
esit("sınır: blok sayısı", govdeOku(Array.from({ length: 2100 }, () => ({ type: "paragraph", text: "x" }))).length, 2000);

/* ── düz metin ── */
const ornek: GovdeBlok[] = [
  { type: "paragraph", text: "Giriş paragrafı.", runs: [{ t: "Giriş", b: true }, { t: " paragrafı." }] },
  { type: "heading", text: "Ara başlık" },
  { type: "image", id: ID, key: ANAHTAR, w: 1600, h: 900, caption: "Altyazı" },
  { type: "list", items: [{ text: "bir" }, { text: "iki" }], text: "• bir\n• iki" },
  { type: "quote", text: "Alıntı" },
  { type: "article", id: ID2 },
  { type: "divider" },
];
esit("düz metin (görsel/kart yok)", govdeDuzMetin(ornek), "Giriş paragrafı.\n\nAra başlık\n\nbir\niki\n\nAlıntı");
esit("kelime sayısı", govdeKelimeSayisi(ornek), 7);
esit("okunan parçalar listede madde madde", okunanParcalar(ornek[3]!), ["bir", "iki"]);
esit("haber kimlikleri", haberKimlikleri([...ornek, { type: "article", id: ID2 }]), [ID2]);

/* ── satır içi işaretler ── */
esit("kalın", satirIciAyristir("a **b** c"), [{ t: "a " }, { t: "b", b: true }, { t: " c" }]);
esit("italik *", satirIciAyristir("*x* y"), [{ t: "x", i: true }, { t: " y" }]);
esit("italik _", satirIciAyristir("_x_ y"), [{ t: "x", i: true }, { t: " y" }]);
esit("snake_case italik değil", satirIciAyristir("dosya_adi_bu"), [{ t: "dosya_adi_bu" }]);
esit("kalın+italik", satirIciAyristir("***x***"), [{ t: "x", b: true, i: true }]);
esit("bağlantı", satirIciAyristir("[site](https://a.com) son"), [{ t: "site", a: "https://a.com" }, { t: " son" }]);
esit("bağlantıda kalın", satirIciAyristir("[**a**b](/x)"), [{ t: "a", b: true, a: "/x" }, { t: "b", a: "/x" }]);
esit("güvensiz bağlantı düz metin", satirIciAyristir("[tıkla](javascript:alert(1))"), [{ t: "[tıkla](javascript:alert(1))" }]);
esit("güvensiz bağlantı (parantezsiz)", satirIciAyristir("[tıkla](javascript:x)"), [{ t: "tıkla" }]);
esit("kaçış", satirIciAyristir("5 \\* 3 \\[a\\]"), [{ t: "5 * 3 [a]" }]);
esit("boşluklu yıldız işaret değil", satirIciAyristir("5 * 3 * 2"), [{ t: "5 * 3 * 2" }]);
for (const p of [
  [{ t: "Merhaba " }, { t: "dünya", b: true }, { t: ", " }, { t: "bu", i: true }, { t: " " }, { t: "bağlantı", a: "https://a.com/x(1)" }],
  [{ t: "a*b_c [d] \\e" }],
  [{ t: "kalın ", b: true }, { t: "ve italik", b: true, i: true }, { t: " son" }],
  [{ t: "snake_case", i: true }],
] as Parca[][]) esit(`gidiş-dönüş ${JSON.stringify(p).slice(0, 50)}`, satirIciAyristir(parcalarMd(p, p.map((x) => x.t).join(""))).map((x) => x.t).join(""), p.map((x) => x.t).join(""));
esit("gidiş-dönüş biçim", satirIciAyristir(parcalarMd([{ t: "kalın ", b: true }, { t: "ve", b: true, i: true }], "kalın ve")), [{ t: "kalın", b: true }, { t: " " }, { t: "ve", b: true, i: true }]);

/* ── işaretli metin (çeviri) ── */
const md = govdeMd(ornek);
esit("md", md, "**Giriş** paragrafı.\n\n## Ara başlık\n\n[[görsel 1]]\n\n- bir\n- iki\n\n> Alıntı\n\n[[haber 2]]\n\n[[ayırıcı 3]]");
const geri = mdGovde(md, (n) => [ornek[2]!, ornek[5]!, ornek[6]!][n - 1] ?? null);
esit("md → bloklar aynı", geri, ornek.map((b) => (b.type === "list" ? { ...b } : b)));
esit("md: başlık seviyeleri ve sıralı liste", mdGovde("# A\n\n### B\n\n1. x\n2) y\n\n---"),
  [{ type: "heading", text: "A" }, { type: "heading", text: "B", level: 3 }, { type: "list", items: [{ text: "x" }, { text: "y" }], text: "1. x\n2. y", ordered: true }, { type: "divider" }]);
esit("md: düz çeviri paragrafları", mdGovde("Bir\niki\n\nÜç"), [{ type: "paragraph", text: "Bir iki" }, { type: "paragraph", text: "Üç" }]);

/* ── çeviri yerleşimi ── */
const oz: GovdeBlok[] = [
  { type: "paragraph", text: "P1" }, { type: "image", id: ID, key: ANAHTAR }, { type: "paragraph", text: "P2" },
  { type: "paragraph", text: "P3" }, { type: "article", id: ID2 }, { type: "paragraph", text: "P4" },
];
const tip = (b: GovdeBlok[]) => b.map((x) => (x.type === "paragraph" ? x.text : x.type));
esit("çeviri: yer tutucular yerinde", tip(ceviriGovdesi("T1\n\n[[görsel 1]]\n\nT2\n\nT3\n\n[[haber 2]]\n\nT4", oz)), ["T1", "image", "T2", "T3", "article", "T4"]);
esit("çeviri: düz metin oranla", tip(ceviriGovdesi("T1\n\nT2\n\nT3\n\nT4", oz)), ["T1", "image", "T2", "T3", "article", "T4"]);
esit("çeviri: az paragraf oranla", tip(ceviriGovdesi("T1\n\nT2", oz)), ["T1", "image", "T2", "article"]);
esit("çeviri: yer tutucu iki kez kullanılmaz", tip(ceviriGovdesi("[[görsel 1]]\n\n[[görsel 1]]\n\nT", oz)), ["image", "T", "article"]);
esit("çeviri: eksiksiz", tip(ceviriGovdesi("", [{ type: "image", id: ID }, { type: "divider" }])), ["image", "divider"]);
esit("çeviri: bozuk yer tutucu atlanır", tip(ceviriGovdesi("[[görsel 9]]\n\nT", [{ type: "paragraph", text: "P" }])), ["T"]);

/* ── eski işaretler ── */
const eski = govdeOku([{ type: "paragraph", text: "Bu **kalın metin** ve [metin](https://a.com)." }, { type: "paragraph", text: "> Alıntı" }, { type: "paragraph", text: "- bir - iki" }, { type: "paragraph", text: "düz" }]);
esit("eski işaret bulunur", eskiIsaretVar(eski), true);
esit("eski işaret çevrilir", eskiIsaretleriCevir(eski), [
  { type: "paragraph", text: "Bu kalın metin ve metin.", runs: [{ t: "Bu " }, { t: "kalın metin", b: true }, { t: " ve " }, { t: "metin", a: "https://a.com" }, { t: "." }] },
  { type: "quote", text: "Alıntı" },
  { type: "list", items: [{ text: "bir" }, { text: "iki" }], text: "• bir\n• iki" },
  { type: "paragraph", text: "düz" },
]);
esit("düz metinde eski işaret yok", eskiIsaretVar(govdeOku([{ type: "paragraph", text: "5*3 ve dosya_adi ile [not]" }])), false);

/* ── 73: video, ses, dosya (sitede çizilen biçim) ── */
{
  const K = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const VK = `news/2026/12/26/${K}/a1b2c3d4e5.mp4`, SK = `news/2026/12/26/${K}/b1b2c3d4e5.mp3`, DK = `news/2026/12/26/${K}/c1b2c3d4e5.pdf`;
  const m = govdeOku([
    { type: "video", id: ID, key: VK, mime: "video/mp4", poster: "javascript:x", w: 1920, h: 1080, sure: 30 },
    { type: "audio", id: ID, key: SK, mime: "audio/mpeg", ad: " Kayıt  bir.mp3 ", sure: 61.5 },
    { type: "file", id: ID, key: DK, mime: "application/pdf", ad: "Rapor.pdf", boyut: 2048, caption: "Tam metin" },
    { type: "file", id: ID, key: "https://kotu.com/x.pdf" },
  ]);
  esit("medya: okunur, bozuk kapak ve anahtar atılır", m, [
    { type: "video", id: ID, key: VK, mime: "video/mp4", w: 1920, h: 1080, sure: 30 },
    { type: "audio", id: ID, key: SK, mime: "audio/mpeg", ad: "Kayıt bir.mp3", sure: 61.5 },
    { type: "file", id: ID, key: DK, mime: "application/pdf", ad: "Rapor.pdf", boyut: 2048, caption: "Tam metin" },
    { type: "file", id: ID },
  ]);
  esit("medya: sesli okumaya girmez", m.flatMap(okunanParcalar), []);
  esit("medya: yer tutucu ve çeviri", tip(ceviriGovdesi("A\n\n[[ses 2]]\n\nB", [{ type: "paragraph", text: "x" }, ...m.slice(0, 2), { type: "paragraph", text: "y" }])),
    ["A", "video", "audio", "B"]);
  esit("medya: anahtar deseni ve ek kimlikleri", [medyaAnahtariGecerli(VK), medyaAnahtariGecerli("library/x.mp3"), ekKimlikleri(m).length], [true, false, 4]);
  esit("medya: boyut, süre, uzantı", [boyutMetni(2048), sureMetni(61.5), dosyaUzantisi(undefined, DK)], ["2 KB", "1:02", "PDF"]);
}

console.log(`haber gövdesi: ${ok} geçti, ${hata} kaldı`);
if (hata) process.exit(1);
