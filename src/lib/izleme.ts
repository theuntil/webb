/* ══════════════════════════════════════════════════════════════
   ZİYARET KAYDI — ORTAK TANIMLAR

   Middleware (kayıt açar) ve `/api/izle` (onaylar) aynı çerezi
   okumak zorunda. İki yerde ayrı yazılsaydı biri değişince
   diğeri sessizce eşleşmeyi kaybeder ve hiçbir ziyaret
   onaylanmazdı — panel bir anda sıfır gösterirdi.
   ══════════════════════════════════════════════════════════════ */

/**
 * Oturum kimliğinin çerezi.
 *
 * ⚠ Tarayıcı deposu KULLANILMIYOR: middleware sunucuda çalışıyor
 * ve `sessionStorage`'ı göremiyor. Çerez hem sunucuya geliyor
 * hem de tekil ziyaretçi saymaya yetiyor.
 *
 * Kimliğin karması veritabanında saklanıyor; ham değer yalnızca
 * tarayıcıda, oturum boyunca.
 */
export const OTURUM_CEREZ = "kb_vid";

/** Oturum penceresi — saniye. 30 dakika. */
export const OTURUM_SURE = 1800;

/**
 * 66 — Kalıcı cihaz kimliği (panel › Erişim: ziyaretçinin bütün girişleri, ilişkili girişler, şu an sitede).
 * httpOnly; yalnız sunucu okur. Sunucudaki özet en çok saklama süresi kadar (öntanım 30 gün) tutulur.
 */
export const CIHAZ_CEREZ = "kb_cid";
/** Çerez ömrü — saniye. 180 gün. */
export const CIHAZ_SURE = 180 * 24 * 3600;
/** Sayfa açıkken nabız aralığı — milisaniye (panel "şu an sitede" penceresi 120 sn). */
export const NABIZ_MS = 45_000;
/** Cihaz kimliği biçimi (veritabanı denetimiyle aynı) */
export const cihazKimligiMi = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{16,64}$/.test(v);

/* ══════════════════════════════════════════════════════════════
   BOT AYIKLAMA

   ┌─ TANITICI METNİ TEK BAŞINA YETMİYOR ⚠️ ───────────────────┐
   │ Buradaki liste yalnızca UCUZ ÖN ELEME. Kendini bot diye  │
   │ tanıtan dürüst robotlar (Googlebot, Bingbot) buradan     │
   │ eleniyor ve tabloya hiç girmiyorlar.                      │
   │                                                              │
   │ Asıl süzgeç bu DEĞİL. Tarama çiftlikleri gerçek Chrome   │
   │ tanıtıcısı gönderiyor ve bu listeden rahatça geçiyorlar. │
   │ Onları "JS çalıştı mı" kapısı eliyor: kayıt              │
   │ `dogrulandi = false` doğuyor ve yalnızca tarayıcı JS'i   │
   │ `/api/izle` onayını gönderirse `true` oluyor.            │
   │                                                              │
   │ Yani bu listeye bir ad eklemeyi unutmak sayıları         │
   │ bozmuyor — sadece tabloda birkaç ölü satır daha olur.    │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
/*
 * ⚠ DİZİDEN KURULUYOR, TEK SATIRLIK DESEN DEĞİL.
 * Uzun deseni çok satıra bölmeye çalışmak JS'te işe yaramıyor:
 * düzenli ifade değişmezi satır sonu kabul etmiyor ve satır
 * başına düşen `|` BOŞ ALTERNATİF oluyor — boş alternatif HER
 * metinle eşleşir, yani süzgeç bütün ziyaretleri bot sayardı.
 * Dizi hem okunur hem de o tuzağı tamamen ortadan kaldırıyor.
 */
const BOT_PARCALARI = [
  // Kendini bot diye tanıtanlar
  String.raw`bot\b`, String.raw`bot/`, "crawl", "spider", "slurp",
  "scrape", "fetcher", "archiver", "validator",
  // Sosyal medya önizleme getiricileri
  "bingpreview", "facebookexternalhit", "whatsapp", "telegram",
  "discordbot", "slackbot", "twitterbot", "linkedinbot", "embedly",
  // Başsız tarayıcılar ve test araçları
  "headless", "phantomjs", "selenium", "puppeteer", "playwright",
  "lighthouse", "pagespeed", "gtmetrix",
  // İzleme ve SEO tarayıcıları
  "pingdom", "uptime", "statuscake", "newrelic", "datadog",
  "semrush", "ahrefs", "mj12", "dotbot", "petalbot", "dataforseo",
  // Yapay zeka ve arama tarayıcıları
  "applebot", "amazonbot", "gptbot", "claudebot", "ccbot",
  "bytespider", "perplexity",
  // Betik istemcileri
  "curl/", "wget", "python-requests", "python-urllib", String.raw`java/`,
  "go-http", "okhttp", "axios", "node-fetch", "libwww", "httpclient",
  "postman", "insomnia",
];

const BOT_DESEN = new RegExp(BOT_PARCALARI.join("|"), "i");

/** Kendini bot diye tanıtanlar — ucuz ön eleme */
export function botMu(ua: string): boolean {
  if (!ua) return true;             // ajan yoksa istemci de yok
  if (ua.length < 20) return true;  // gerçek tarayıcılar uzun tanıtıcı gönderir
  return BOT_DESEN.test(ua);
}

/* ══════════════════════════════════════════════════════════════
   YÖNLENDİREN TEMİZLİĞİ

   ┌─ KENDİ ALAN ADIMIZ "KAYNAK" SAYILIYORDU ⚠️ ───────────────┐
   │ Eski denetim şuydu:                                        │
   │     ref && !ref.includes(req.nextUrl.host)                 │
   │                                                              │
   │ Ters vekil (Traefik/Dokploy) arkasında `req.nextUrl.host` │
   │ gerçek alan adı değil, iç host oluyor. Denetim tutmuyor   │
   │ ve site içi her geçiş "dış kaynak" olarak yazılıyordu —   │
   │ panelde `kuzeybatihaber.com.tr` %7 ile ikinci sıradaydı.  │
   │                                                              │
   │ Artık kendi adlarımız ÜÇ kaynaktan toplanıyor:            │
   │   • `x-forwarded-host` (vekilin ilettiği gerçek ad)       │
   │   • `host` başlığı                                          │
   │   • yapılandırmadaki `SITE_URL`                             │
   │ ve `www.` ön ekleri normalleştiriliyor.                    │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════
   SAYFA TÜRÜ

   ┌─ İKİ AYRI KOPYA VARDI ⚠️ ──────────────────────────────────┐
   │ Aynı sınıflandırma hem `proxy.ts` hem                      │
   │ `SayfaTakip.tsx` içinde ayrı ayrı yazılmıştı ve ikisi     │
   │ AYNI DEĞİLDİ: middleware yerelleştirilmiş adresleri       │
   │ (`/news/`, `/khabar/`) tanıyor, istemci yalnızca          │
   │ `/haber/` tanıyordu. Aynı ziyaret, kim yazdıysa ona göre  │
   │ farklı türde kaydediliyordu.                                │
   │                                                              │
   │ Tek kaynak: yeni bir sayfa türü eklenince iki yeri         │
   │ güncellemeyi unutmak artık mümkün değil.                    │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
export function sayfaTuru(p: string): string {
  const s = p.replace(/^\/(tr|en|ar|ru)(?=\/|$)/, "") || "/";
  if (s === "/") return "anasayfa";
  if (/^\/(haber|news|khabar|novosti)\//.test(s)) return "haber";
  if (/^\/(kategori|category|fia|kategoriya)\//.test(s)) return "kategori";
  if (/^\/(sehir|city)\//.test(s)) return "sehir";
  /* 30r: şehir sayfası konum sayfası (dilde /location/…) — aynı tür */
  if (/^\/(konum|location)(\/|$)/.test(s)) return "sehir";
  if (/^\/(arama|search)/.test(s)) return "arama";
  if (/^\/yazar\//.test(s)) return "yazar";
  if (/^\/yayinci\//.test(s)) return "yayinci";
  if (/^\/(sayfa|page)\//.test(s)) return "sayfa";
  if (/^\/(giris|login|kayit|signup)/.test(s)) return "hesap";
  if (/^\/(video|etiket|tag)/.test(s)) return "diger";
  return "diger";
}

/** `https://www.x.com/y` → `x.com` */
export function alanAdi(deger: string | null | undefined): string | null {
  if (!deger) return null;
  let h = deger.trim().toLowerCase();
  h = h.replace(/^https?:\/\//, "");
  h = h.split(/[/?#]/)[0] ?? "";
  h = h.split(":")[0] ?? "";          // port at
  h = h.replace(/^www\./, "");
  return h || null;
}

/**
 * Yönlendiren bizim alan adımız mı?
 *
 * Alt alan adları da bizim sayılıyor (`medya.site.com` gibi):
 * okur için hepsi aynı site.
 */
export function kendiAlanMi(host: string | null, kendi: string[]): boolean {
  if (!host) return false;
  return kendi.some((k) => host === k || host.endsWith(`.${k}`));
}
