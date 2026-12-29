import "server-only";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { r2Ayari } from "@/lib/yapilandirma/ayar";
import { publicConfig } from "@/lib/config";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { gorselTuru } from "@/lib/gorsel-turu";
import { engelsizDosyaAdi } from "@/lib/dosya-adi";

/**
 * CLOUDFLARE R2 — İMZALI YÜKLEME
 *
 * ┌─ DOSYA SUNUCUDAN GEÇMEZ ⚠️ ────────────────────────────────┐
 * │ Tarayıcı dosyayı DOĞRUDAN R2'ye yükler. Next.js yalnızca    │
 * │ kısa ömürlü bir imzalı adres üretir.                        │
 * │                                                              │
 * │ Neden: 10 MB'lık bir görseli önce sunucuya, oradan R2'ye     │
 * │ göndermek iki kat bant genişliği ve sunucuda bellek demek.   │
 * │ Vercel/Dokploy'da istek gövdesi sınırı da var.               │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ R2 ANAHTARLARI TARAYICIYA GİTMEZ ⚠️ ──────────────────────┐
 * │ `S3_ACCESS_KEY_ID` ve `S3_SECRET_ACCESS_KEY` yalnızca        │
 * │ sunucuda. `NEXT_PUBLIC_` öneki ASLA verilmemeli — verilirse  │
 * │ imaja gömülür ve herkes bucket'a yazabilir.                  │
 * └──────────────────────────────────────────────────────────────┘
 */

/*
 * ⚠ `kapak` EKLENDİ.
 * Profil arka planı avatarla aynı kurala tabi ama ayrı klasörde:
 * avatar 1:1 ve küçük, kapak geniş. Tek klasörde tutmak
 * temizlik kurallarını karıştırıyordu.
 */
const ONEKLER = ["avatar", "kapak", "library", "editor", "mail"] as const;
export type Onek = (typeof ONEKLER)[number];

/** Kabul edilen türler ve uzantıları */
const TURLER: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  /*
   * ⚠ SVG ÇIKARILDI.
   * SVG bir GÖRSEL değil, çalıştırılabilir bir belge: içine
   * gömülü `<script>`, dosyanın kendi adresine gidildiğinde CDN
   * kökeninde çalışıyor. Avatar yüklemesi hiçbir rol istemiyor,
   * yani her okur CDN'e betik koyabiliyordu. Dosyalar ayrıca
   * `immutable` önbellekle yazılıyor — temizlemesi de zor.
   *
   * Marka logosu gibi gerçekten SVG gereken yerler panelden,
   * `library/` önekiyle ve yönetici yetkisiyle yükleniyor;
   * oraya ayrı bir izin listesi gerekirse bilerek eklenecek.
   */
  "video/mp4": "mp4",
  /* Mail ekleri: ofis ve arşiv dosyaları da geçer */
  "application/pdf": "pdf",
  "application/zip": "zip",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/plain": "txt",
  "text/csv": "csv",
};

/**
 * Tarayıcıda AÇILMAMASI gereken türler — `Content-Disposition:
 * attachment` ile sunuluyor. Görsel ve video satır içi kalır.
 */
const INDIRILSIN = new Set([
  "application/pdf",
  "application/zip",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "text/html",
  "image/svg+xml",
]);

/** Önek başına en büyük dosya — sunucu aktarmasında gövde bu sınırla okunuyor */
export function yuklemeSiniri(onek: Onek): number {
  return SINIR[onek];
}

/** Önek başına en büyük dosya. Video yalnızca `editor` altında. */
const SINIR: Record<Onek, number> = {
  avatar: 5 * 1024 * 1024,
  /* Kapak avatardan geniş ama yine küçültülmüş geliyor */
  kapak: 8 * 1024 * 1024,
  library: 10 * 1024 * 1024,
  editor: 100 * 1024 * 1024,
  /* Mail eki: sağlayıcıların çoğu 25 MB'ı reddediyor, 20'de kal */
  mail: 20 * 1024 * 1024,
};

/*
 * 30m: R2 bilgileri panelden (Servisler › Altyapı › Depolama) gelen
 * ayar paketinde; eski S3_* ortam değişkenleri yalnız geçiş yedeği
 * (`lib/yapilandirma/ayar.ts`). Anahtar değişince istemci yeniden kurulur.
 */
let client: { izi: string; s3: S3Client } | null = null;

function r2(): S3Client {
  const a = r2Ayari();
  if (!a) {
    /*
     * ⚠ "S3_" PARÇASI EŞLEŞTİRİLEN BİR DİZGE (bkz. /api/yukleme):
     *   okura genel bir kod gider, ayrıntı yalnız günlüğe yazılır.
     *   Metin çevrilmez, sözlüğe bağlanmaz.
     */
    throw new Error(
      "R2 ayarları eksik (S3_ yok) → panelde Servisler › Altyapı › Depolama bağlı değil",
    );
  }
  const izi = `${a.endpoint}|${a.region}|${a.accessKeyId}|${a.secretAccessKey.length}:${a.secretAccessKey.slice(-6)}`;
  if (client && client.izi === izi) return client.s3;
  client = {
    izi,
    s3: new S3Client({
      region: a.region || "auto",
      endpoint: a.endpoint,
      credentials: { accessKeyId: a.accessKeyId, secretAccessKey: a.secretAccessKey },
      // R2 path-style ister; virtual-host stili 404 döner
      forcePathStyle: true,
    }),
  };
  return client.s3;
}

function bucket(): string {
  const b = r2Ayari()?.bucket;
  if (!b) throw new Error("R2 kovası tanımlı değil (S3_ yok)");
  return b;
}

/* ══════════════════════════════════════════════════════════════
   YÜKLEME DOĞRULAMA HATALARI — METİN DEĞİL KOD

   ┌─ NEDEN KOD (yönergenin 2. yolu) ⚠️ ────────────────────────┐
   │ Bu dosya `server-only`; sözlüğe erişimi yok ve hangi dilde │
   │ okunduğunu BİLEMEZ. Hatalar üstelik iki sınır geçiyor:     │
   │                                                              │
   │   r2.ts (sunucu) → /api/yukleme (JSON) → upload.ts         │
   │   (tarayıcı) → MediaUploader / PhotoSheet (toast)           │
   │                                                              │
   │ Yönergenin 1. yolu (sözlüğü parametre geçirmek) burada     │
   │ işlemiyor: aradaki halka bir HTTP isteği, `Dictionary`      │
   │ nesnesi oradan geçemez — sözlüğü istemciden sunucuya geri  │
   │ göndermek gerekirdi ki hem saçma hem de okurun dilini      │
   │ sunucuya güvenmek demek.                                     │
   │                                                              │
   │ Bu yüzden sunucu yalnızca KOD üretiyor; koda karşılık gelen │
   │ cümle `lib/upload.ts` içinde, sözlüğü elinde tutan ilk     │
   │ katmanda kuruluyor.                                          │
   │                                                              │
   │ ⚠ `message` ALANI KODUN KENDİSİ. Günlükte okunabilir kalsın │
   │   diye; okura bu alan GÖSTERİLMİYOR.                        │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type YuklemeHataKodu =
  | "badPrefix"
  | "badType"
  | "videoOnlyNews"
  | "docOnlyMail"
  | "sizeUnknown"
  | "tooBig"
  | "noSession";

export class YuklemeHatasi extends Error {
  readonly kod: YuklemeHataKodu;
  /** Cümleye girecek değerler — `{tur}`, `{n}`, `{max}` */
  readonly deger?: Record<string, string | number>;

  constructor(kod: YuklemeHataKodu, deger?: Record<string, string | number>) {
    super(kod);
    this.name = "YuklemeHatasi";
    this.kod = kod;
    this.deger = deger;
  }
}

export interface YuklemeIstegi {
  onek: Onek;
  contentType: string;
  bytes: number;
  /** avatar ve editor için zorunlu: dosya kullanıcının klasörüne gider */
  userId?: string;
  /** Özgün ad — yalnızca uzantı ve okunabilirlik için */
  fileName?: string;
}

export interface YuklemeYaniti {
  url: string;
  key: string;
  publicUrl: string;
  expiresIn: number;
}

/** Dosya adını anahtara girecek hâle getirir */
function temizAd(ad: string | undefined, uzanti: string): string {
  const taban = (ad ?? "dosya")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")   // aksanları at
    .replace(/\.[^.]+$/, "")                            // uzantıyı at
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  /* 46: reklam engelleyicilerin adres süzgecine takılan parçalar çıkarılır (dosya-adi.ts) */
  const temiz = engelsizDosyaAdi(taban).slice(0, 40).replace(/-+$/g, "");
  return `${temiz || "gorsel"}.${uzanti}`;
}

/**
 * Doğrulama ve anahtar — imzalı yükleme ile sunucu aktarması aynı kuralla (44).
 * Önek, tür, boyut ve kullanıcı klasörü burada; anahtar zaman damgalı.
 */
function yuklemeHazirla(istek: YuklemeIstegi): { key: string; contentType: string } {
  const { onek, contentType, bytes, userId, fileName } = istek;

  if (!ONEKLER.includes(onek)) {
    throw new YuklemeHatasi("badPrefix", { onek });
  }

  const uzanti = TURLER[contentType];
  if (!uzanti) {
    throw new YuklemeHatasi("badType", { tur: contentType });
  }
  // Video yalnızca yazar görsellerinde
  if (contentType === "video/mp4" && onek !== "editor") {
    throw new YuklemeHatasi("videoOnlyNews");
  }
  /*
   * Belge türleri YALNIZCA mail eklerinde. Kitaplığa ya da
   * avatar klasörüne PDF yüklenmesinin bir anlamı yok ve
   * yüzeyi gereksiz genişletir.
   */
  if (!contentType.startsWith("image/") && contentType !== "video/mp4" && onek !== "mail") {
    throw new YuklemeHatasi("docOnlyMail");
  }
  if (!Number.isFinite(bytes) || bytes <= 0) {
    throw new YuklemeHatasi("sizeUnknown");
  }
  if (bytes > SINIR[onek]) {
    throw new YuklemeHatasi("tooBig", {
      n: Math.round(bytes / 1048576),
      max: Math.round(SINIR[onek] / 1048576),
    });
  }

  // avatar ve editor kullanıcı klasörüne yazar
  const kullaniciliOnek = onek === "avatar" || onek === "kapak"
    || onek === "editor" || onek === "mail";
  if (kullaniciliOnek && !userId) {
    throw new YuklemeHatasi("noSession");
  }

  /*
   * Anahtara ZAMAN DAMGASI girer.
   *
   * Aynı ada üstüne yazmak, CDN önbelleği yüzünden eski görselin
   * saatlerce görünmesine yol açıyordu. Her yükleme yeni anahtar
   * alır; eskisi silme kuyruğuna düşer.
   */
  const damga = Date.now().toString(36);
  const ad = temizAd(fileName, uzanti);
  const key = kullaniciliOnek
    ? `${onek}/${userId}/${damga}-${ad}`
    : `${onek}/${damga}-${ad}`;

  return { key, contentType };
}

export async function imzaliYukleme(
  istek: YuklemeIstegi,
): Promise<YuklemeYaniti> {
  const { contentType, bytes } = istek;
  const { key } = yuklemeHazirla(istek);

  const expiresIn = 300;   // 5 dakika: yükleme başlatmaya fazlasıyla yeter

  const url = await getSignedUrl(
    r2(),
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      ContentType: contentType,
      /*
       * ContentLength imzaya DAHİL: istemci imzayı alıp
       * beyan ettiğinden büyük bir dosya yükleyemesin.
       */
      ContentLength: bytes,
      CacheControl: "public, max-age=31536000, immutable",
      /*
       * ⚠ BELGELER TARAYICIDA AÇILMASIN.
       * PDF, ZIP, Office ve düz metin türleri `mail/` önekinde
       * kabul ediliyor ve CDN'den SATIR İÇİ sunuluyordu. Marka
       * alan adımızda açılan bir PDF ideal bir kimlik avı
       * yüzeyi; üstelik PDF okuyucuları gömülü betik
       * çalıştırabiliyor. Görsel ve video satır içi kalıyor,
       * gerisi indiriliyor.
       */
      ContentDisposition: INDIRILSIN.has(contentType) ? "attachment" : undefined,
    }),
    { expiresIn },
  );

  /* 30m: CDN kökü panelden (R2 genel adresi); publicConfig paketi önce okur */
  const cdn = (publicConfig().cdnBase ?? "").replace(/\/+$/, "");

  /*
   * ┌─ CDN TABANI YOKSA YÜKLEME REDDEDİLİYOR ⚠️ ─────────────────┐
   * │ ÖLÇÜLEN SORUN: yazarın yüklediği kapak editörde KIRIK      │
   * │ görsel olarak çıkıyordu. Ağ kaydındaki adres şuydu:        │
   * │   404 /hesabim/duzenle/editor/abc123-yazarin-kapagi.jpg    │
   * │                                                              │
   * │ Sebep: burası `publicUrl` olarak ÇIPLAK ANAHTAR dönüyordu  │
   * │ (`cdn ? ... : key`). O değer veritabanına `cover_url`       │
   * │ alanına yazılıyor ve tarayıcı onu GÖRECELİ adres sayıp     │
   * │ bulunduğu sayfanın altında arıyor.                          │
   * │                                                              │
   * │ Yani eksik bir ortam değişkeni, sessizce ONARILAMAZ VERİ   │
   * │ üretiyordu: dosya R2'ye yükleniyor ama adresi hiçbir zaman │
   * │ çözülemiyor. Yükleme başarılı görünüyor, kapak yok.        │
   * │                                                              │
   * │ Artık yükleme en baştan reddediliyor — yönetici eksikliği  │
   * │ ilk denemede görüyor, veri bozulmuyor.                      │
   * └──────────────────────────────────────────────────────────────┘
   */
  /*
   * ⚠ ÇEVRİLMEYEN, YÖNETİCİYE YAZILMIŞ BİR TANI MESAJI.
   *   Okura gösterilecek bir cümle değil: içeriği iki ortam
   *   değişkeninin adı ve bunların nereye yazılacağı. Sözlüğe
   *   bağlanması bu bilgiyi dört dile kopyalamak olurdu;
   *   `YuklemeHatasi` kodu da uygun değil, çünkü bu okurun
   *   düzeltebileceği bir şey değil — sunucu yapılandırması.
   */
  if (!cdn) {
    throw new Error(
      "CDN_BASE tanımsız: yükleme adresi kurulamıyor. " +
      "Sunucu ortamına CDN_BASE (ya da NEXT_PUBLIC_CDN_BASE) ekleyin.",
    );
  }

  return { url, key, publicUrl: `${cdn}/${key}`, expiresIn };
}

/* ══════════════════════════════════════════════════════════════
   SUNUCU AKTARMASI (44) — sitede okurun profil görselleri

   ┌─ PROFİL FOTOĞRAFI YÜKLENMİYORDU (CORS) ⚠️ ─────────────────┐
   │ Tarayıcı dosyayı imzalı adresle doğrudan R2'ye PUT         │
   │ ediyordu; kovanın CORS kuralında sitenin adresi yoksa      │
   │ tarayıcı isteği engelliyordu ("No 'Access-Control-Allow-   │
   │ Origin' header"). Kural sitenin her alan adı için ayrıca   │
   │ kurulmalıydı ve kurulmadığı an okur yükleyemiyordu.         │
   │                                                              │
   │ Okurun görseli küçük (tarayıcıda 512×512 ve 1600×533 JPEG'e│
   │ küçültülüyor, birkaç yüz KB): site dosyayı kendi adresine   │
   │ gönderiyor, sunucu R2'ye yazıyor — sunucudan sunucuya CORS  │
   │ yok. İçerik türü dosyanın İLK BAYTLARINDAN doğrulanıyor;    │
   │ beyan edilen türe güvenilmiyor. İmzalı adres yolu mobil     │
   │ uygulamalar için duruyor (yerel uygulamada CORS yok).        │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export interface AktarmaIstegi extends YuklemeIstegi {
  govde: Uint8Array;
}

/** Sunucu dosyayı R2'ye kendisi yazar (sitedeki okur görselleri) */
export async function sunucudanYukle(
  istek: AktarmaIstegi,
): Promise<{ key: string; publicUrl: string }> {
  const gercek = gorselTuru(istek.govde);
  /* Yalnız görsel ve beyan edilen türle birebir aynıysa */
  if (!gercek || gercek !== istek.contentType) {
    throw new YuklemeHatasi("badType", { tur: istek.contentType });
  }
  const { key, contentType } = yuklemeHazirla({ ...istek, bytes: istek.govde.byteLength });

  const cdn = (publicConfig().cdnBase ?? "").replace(/\/+$/, "");
  if (!cdn) {
    throw new Error(
      "CDN_BASE tanımsız: yükleme adresi kurulamıyor. " +
      "Sunucu ortamına CDN_BASE (ya da NEXT_PUBLIC_CDN_BASE) ekleyin.",
    );
  }

  await r2().send(new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    Body: istek.govde,
    ContentType: contentType,
    ContentLength: istek.govde.byteLength,
    CacheControl: "public, max-age=31536000, immutable",
  }));

  return { key, publicUrl: `${cdn}/${key}` };
}

/**
 * Doğrudan silme.
 *
 * Normalde silme `storage_deletions` kuyruğuna atılır ve botun
 * temizlik işçisi halleder — tek yerden, koruma katmanlarıyla.
 * Bu fonksiyon yalnızca YÜKLEME YARIDA KALIRSA (kullanıcı
 * vazgeçti, RPC hata verdi) artık dosyayı hemen temizlemek için.
 */
/**
 * ⚠ ÖNEK LİSTESİ `yukleme` ROTASIYLA AYNI OLMALI.
 *
 * ┌─ `kapak` EKSİKTİ, İPTAL EDİLEN KAPAKLAR BİRİKİYORDU ──────┐
 * │ DELETE rotası `kapak/${user.id}/` anahtarlarını AÇIKÇA     │
 * │ kabul ediyor, buradaki listede ise `kapak` yoktu:          │
 * │   REDDET kapak/1111…/kapak.jpg                             │
 * │   GEÇER  avatar/u/a.jpg                                    │
 * │ Yani her iptal edilen kapak yüklemesi "Güvensiz anahtar"   │
 * │ fırlatıyor, rota onu `{ok:false}`a çeviriyor ve kullanıcı  │
 * │ hiçbir şey görmüyordu. Dosya bucket'ta kalıyordu.          │
 * │                                                              │
 * │ Yeni bir önek eklenirken İKİ YER de güncellenecek.         │
 * └──────────────────────────────────────────────────────────────┘
 */
const SILINEBILIR_ONEK = /^(avatar|kapak|library|editor|mail)\/[A-Za-z0-9._/-]{3,}$/;

export async function r2Sil(key: string): Promise<void> {
  if (key.includes("..") || !SILINEBILIR_ONEK.test(key)) {
    throw new Error("Güvensiz anahtar");
  }
  await r2().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
