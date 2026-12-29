/*
 * ══════════════════════════════════════════════════════════════
 *  HIZ SINIRLAYICI
 *
 *  ┌─ NEDEN GEREKLİ ⚠️ ─────────────────────────────────────────┐
 *  │ Kimlik doğrulaması OLMAYAN uçlar tasarım gereği herkese    │
 *  │ açık — ama sınırsız olmamalı:                                │
 *  │                                                              │
 *  │   • `/api/kayit-onay` ve `/api/sifre-sifirla` her istekte  │
 *  │     e-posta gönderiyor. Sınır yoksa saldırgan bir kurbanın │
 *  │     adresine binlerce mail yağdırabilir (mail bombası) ve  │
 *  │     bizim gönderim kotamızı tüketip servisi kullanılamaz    │
 *  │     hâle getirebilir.                                        │
 *  │   • `/api/izle` izlenme sayıyor. Sınırsızken bir betikle    │
 *  │     herhangi bir haber "en çok okunan" yapılabilir —       │
 *  │     istatistikler ve ana sayfa manipüle edilebilir.        │
 *  │                                                              │
 *  │ ⚠ BELLEKTE TUTULUYOR. Tek örnek (instance) için yeterli;   │
 *  │ birden fazla sunucuya dağıtılırsa her biri kendi sayacını  │
 *  │ tutar. Kaba kuvvet ve otomatik istismarı durdurmaya yeter, │
 *  │ dağıtık bir saldırı için Cloudflare katmanı gerekir.       │
 *  └──────────────────────────────────────────────────────────────┘
 * ══════════════════════════════════════════════════════════════
 */

import { cloudflareMi } from "./cloudflare-ip";
import { ipKovasi } from "./ip-kova";

type Kayit = { sayac: number; sifirlama: number };

const kovalar = new Map<string, Map<string, Kayit>>();

/*
 * Bellek sızıntısını önlemek için süresi dolmuş kayıtlar
 * temizleniyor. Her çağrıda tüm tabloyu taramak pahalı
 * olurdu; belirli aralıklarla yapılıyor.
 */
let sonTemizlik = Date.now();
const TEMIZLIK_ARALIGI = 5 * 60_000;

function temizle(simdi: number) {
  if (simdi - sonTemizlik < TEMIZLIK_ARALIGI) return;
  sonTemizlik = simdi;
  for (const [, kova] of kovalar) {
    for (const [k, v] of kova) {
      if (v.sifirlama <= simdi) kova.delete(k);
    }
  }
}

/**
 * İstek sahibinin kimliği.
 *
 * ⚠ `x-forwarded-for` GÜVENİLİR DEĞİL — istemci uydurabilir.
 * Ama ters vekil (Dokploy/Cloudflare) bu başlığı kendisi
 * yazdığı için pratikte ilk değer doğru. Yine de tek başına
 * bir yetki kararında ASLA kullanılmamalı; burada yalnızca
 * kaba kuvveti yavaşlatıyor.
 */
export function istekKimligi(req: Request): string | null {
  /*
   * ┌─ ZİNCİRİN SONU, BAŞI DEĞİL ⚠️ ─────────────────────────────┐
   * │ Önce `X-Forwarded-For` başlığının İLK değeri alınıyordu.   │
   * │ O değer tam olarak isteği gönderenin yazdığı şeydir:       │
   * │ Traefik gelen başlığı SİLMİYOR, gerçek adresi SONUNA      │
   * │ ekliyor. Yani her istekte başlığı değiştiren biri her      │
   * │ seferinde yeni bir kova alıyor ve hız sınırını tamamen    │
   * │ atlıyordu — parola sıfırlama kodunu deneme sayısı dâhil.  │
   * │                                                              │
   * │ Vekil tek katman olduğu için güvenilir değer SONDAKİ.      │
   * │ ⚠ `split(",")[0]` kalıbı buraya geri YAZILMAMALI.          │
   * └──────────────────────────────────────────────────────────────┘
   */
  /*
   * ⚠ KAÇ VEKİLE GÜVENİLDİĞİ AYARLANABİLİR.
   * "Son değer güvenilir" varsayımı YALNIZCA uygulamaya tek bir
   * vekilin (Traefik) üzerinden ulaşılabiliyorsa doğru. Konteyner
   * bir şekilde doğrudan açılırsa son değer de saldırganındır —
   * nitekim yönetim panelinin compose dosyasında portu doğrudan
   * yayımlayan bir satır bulundu ve kaldırıldı.
   *
   * `TRUST_PROXY_HOPS` sondan kaçıncı değerin alınacağını söyler.
   * Öntanımlı 1: Traefik'in eklediği son hop. 0 yapılırsa başlık
   * hiç okunmaz ve yalnızca `x-real-ip` kullanılır.
   */
  const hop = Math.max(0, Number(process.env.TRUST_PROXY_HOPS ?? "1") || 0);
  const xff = req.headers.get("x-forwarded-for") ?? "";
  const parcalar = hop > 0
    ? xff.split(",").map((x) => x.trim()).filter(Boolean)
    : [];
  const secilen = parcalar.length
    ? parcalar[Math.max(0, parcalar.length - hop)]
    : "";
  let ip = secilen || req.headers.get("x-real-ip") || "";

  /*
   * ┌─ CLOUDFLARE ARKASINDA GERÇEK ZİYARETÇİ BAŞKA YERDE ⚠️ ─────┐
   * │ Alan adı Cloudflare proxy'sinde (turuncu bulut) ise        │
   * │ sunucuya bağlanan ziyaretçi DEĞİL, Cloudflare'dır. O       │
   * │ durumda yukarıdaki değer her ziyaretçi için bir Cloudflare │
   * │ adresi olur ve şu üç şey birden bozulur:                    │
   * │   · hız sınırı — herkes tek kovayı paylaşır                │
   * │   · trafik kaydı — bütün ziyaretler aynı adrese yazılır    │
   * │   · otomatik engelleme — yasaklanacak adres Cloudflare'ın  │
   * │                                                              │
   * │ Üçüncüsü felaket olurdu; `kurulum.sql` yama 243 Cloudflare │
   * │ aralıklarını KORUNAN listeye aldı, yani artık              │
   * │ engellenemiyor. Ama kayıt hâlâ yanlış adresi yazar.        │
   * │                                                              │
   * │ Gerçek ziyaretçiyi Cloudflare `CF-Connecting-IP` başlığıyla│
   * │ bildiriyor.                                                   │
   * │                                                              │
   * │ ⚠ BAŞLIĞA KOŞULSUZ GÜVENİLMİYOR. Herkes bu başlığı        │
   * │   uydurabilir; koşulsuz güvenmek, hız sınırını tek satır   │
   * │   başlıkla atlatılır hâle getirirdi. Yalnızca BAĞLANAN     │
   * │   adres gerçekten bir Cloudflare adresiyse okunuyor —      │
   * │   yani istek fiilen Cloudflare'dan geldiyse.                │
   * │                                                              │
   * │ ⚠ CLOUDFLARE YOKSA DAVRANIŞ AYNI: başlık gelmez ya da     │
   * │   bağlanan adres Cloudflare değildir, koşul tutmaz.        │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (cloudflareMi(ip)) {
    const cf = (req.headers.get("cf-connecting-ip") ?? "").trim();
    if (cf) ip = cf;
  }

  /*
   * ┌─ KİMLİK YOKSA SINIR UYGULANMIYOR ⚠️ ──────────────────────┐
   * │ İlk hâli, IP bulunamayınca herkese "bilinmeyen" diyordu.  │
   * │ Sonuç: TÜM ziyaretçiler tek kovayı paylaşıyor ve dakikada │
   * │ 60 istekten sonrası reddediliyordu.                        │
   * │                                                              │
   * │ `/api/izle` bundan doğrudan etkileniyor: izlenme kayıtları │
   * │ sessizce düşüyor ve istatistik ekranı boş görünüyordu.    │
   * │                                                              │
   * │ Artık kimlik yoksa `null` dönüyor ve sınır ATLANIYOR.     │
   * │ Bir avuç kimliksiz isteği geçirmek, gerçek trafiği        │
   * │ engellemekten iyidir.                                        │
   * └──────────────────────────────────────────────────────────────┘
   */
  return ip || null;
}

/**
 * @param ad     Kova adı (uç başına ayrı sayaç)
 * @param anahtar Genelde IP; e-posta gibi daha dar bir anahtar da olabilir
 * @param limit  Pencere başına izin verilen istek
 * @param pencereMs Pencere uzunluğu
 * @returns izin verildiyse `null`, verilmediyse saniye cinsinden bekleme
 */
/** Kimliksiz isteğin de sınırlandığı kovalar (adın başı) */
export const HASSAS_KOVA = /^(giris|kayit|sifre|eposta|kurulum|yorum|bulten|yukleme|sikayet|hesap|csp)/;

export function hizSiniri(
  ad: string,
  anahtar: string | null,
  limit: number,
  pencereMs: number,
): number | null {
  /*
   * 32 (G-03): adres bilinmiyorsa HASSAS uçlarda (giriş, kayıt, kod, doğrulama, kurulum, yorum, bülten,
   * yükleme, şikâyet) sınır ATLANMAZ — ortak "kimliksiz" kovası, yarı tavanla; vekil başlığını silen istek
   * sınırsız deneyemez. Yüksek hacimli okuma uçlarında (izlenme, akış) eski davranış: tek kova bütün okurları
   * kilitlemesin (yukarıdaki not).
   */
  if (!anahtar) {
    if (!HASSAS_KOVA.test(ad)) return null;
    anahtar = "__kimliksiz";
    limit = Math.max(1, Math.floor(limit / 2));
  }
  /* 32: IPv6'da kova /64 önekidir (adres değiştirerek yeni kova alınamaz); IPv4, e-posta ve kimlik aynen */
  anahtar = ipKovasi(anahtar);

  const simdi = Date.now();
  temizle(simdi);

  let kova = kovalar.get(ad);
  if (!kova) {
    kova = new Map();
    kovalar.set(ad, kova);
  }

  const mevcut = kova.get(anahtar);

  if (!mevcut || mevcut.sifirlama <= simdi) {
    kova.set(anahtar, { sayac: 1, sifirlama: simdi + pencereMs });
    return null;
  }

  if (mevcut.sayac >= limit) {
    return Math.max(1, Math.ceil((mevcut.sifirlama - simdi) / 1000));
  }

  mevcut.sayac += 1;
  return null;
}

/**
 * Sınır aşıldığında dönülecek standart yanıt.
 *
 * ⚠ 429 ve `Retry-After` şart: istemcinin ne zaman tekrar
 * deneyeceğini bilmesi gerekiyor, yoksa döngüye giriyor.
 *
 * ┌─ GÖVDE ARTIK KOD, TÜRKÇE CÜMLE DEĞİL ⚠️ ──────────────────┐
 * │ Önce `{ error: "Çok fazla istek", detail: "Lütfen 42      │
 * │ saniye sonra tekrar deneyin." }` dönüyordu. Bu bir API     │
 * │ gövdesi: hangi dilde okunduğu BİLİNMİYOR (uç dil öneki    │
 * │ taşımıyor, `Accept-Language` okunmuyor) ve gövdeyi okuyan  │
 * │ bir istemci metni olduğu gibi ekrana basabiliyor.          │
 * │                                                              │
 * │ Yönergenin 2. yolu: metin yerine KOD. Çeviri, dili bilen  │
 * │ tek yerde — istemci bileşeninde — yapılıyor. Bekleme       │
 * │ süresi sayı olarak geçiyor; cümleye gömülmüyor.            │
 * │                                                              │
 * │ ⚠ `status` ve `Retry-After` DEĞİŞMEDİ. Mevcut istemciler   │
 * │ (`ResetPassword.tsx`, `Pharmacy.tsx`) zaten gövdeye değil  │
 * │ `res.status === 429`a bakıyor; davranış bozulmuyor.        │
 * └──────────────────────────────────────────────────────────────┘
 */
export function asiriIstekYaniti(bekleSaniye: number): Response {
  return new Response(
    JSON.stringify({
      error: "rate_limited",
      retryAfter: bekleSaniye,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(bekleSaniye),
      },
    },
  );
}
