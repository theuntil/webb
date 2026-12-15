"use client";

import type { Dictionary } from "@/i18n/get-dictionary";

/**
 * R2'YE YÜKLEME — İSTEMCİ TARAFI
 *
 * İki adım:
 *   1. Sunucudan imzalı adres al (`POST /api/yukleme`)
 *   2. Dosyayı DOĞRUDAN R2'ye PUT et
 *
 * Dosya Next.js sunucusundan geçmez.
 *
 * ┌─ HATA CÜMLELERİ BURADA KURULUYOR ⚠️ ───────────────────────┐
 * │ Yükleme hataları üç katmandan geliyor:                      │
 * │   • `lib/r2.ts` doğrulaması   → `YuklemeHatasi` kodu        │
 * │   • `/api/yukleme`            → JSON gövdesinde kod          │
 * │   • tarayıcı (XHR, CORS, zaman aşımı) → burada              │
 * │                                                                │
 * │ Hiçbiri Türkçe cümle taşımıyor; hepsi sabit kod. Cümle      │
 * │ ZİNCİRİN SÖZLÜĞÜ GÖREN İLK HALKASINDA, yani burada          │
 * │ kuruluyor — `r2Yukle` bir `Dictionary` alıyor.               │
 * │                                                                │
 * │ Neden burada ve bileşende değil: `r2Yukle`nin iki çağıranı  │
 * │ var (`MediaUploader`, `PhotoSheet`) ve ikisi de `dict`       │
 * │ prop'unu zaten alıyor. Çeviriyi onlara bırakmak, aynı       │
 * │ kod→cümle tablosunu iki yerde tutmak olurdu; biri           │
 * │ güncellenip diğeri atlandığında okur ham kod görür.          │
 * │ Tablo tek yerde ve yeni bir kod eklendiğinde `Record`        │
 * │ tipi eksik satırı derlemede yakalıyor.                        │
 * └────────────────────────────────────────────────────────────────┘
 */

export interface YuklemeSonuc {
  key: string;
  url: string;
}

/*
 * ┌─ 34: GEÇİCİ HATADA YENİDEN DENENİR ⚠️ ─────────────────────────┐
 * │ Mobil ağ kesintisi ya da R2'nin anlık 5xx/429'u yüklemeyi        │
 * │ düşürüyordu. İmza alma bir kez (ağ, 502/503/504), PUT iki kez     │
 * │ (1 sn, 3 sn sonra) yeniden denenir; imza 4 dakikayı geçtiyse      │
 * │ (300 sn geçerli) yenisi alınır. Zaman aşımı ve kalıcı hatalar     │
 * │ (403, 413, kota, yetki) yeniden denenmez.                         │
 * └──────────────────────────────────────────────────────────────────┘
 */
/** Geçici hata mı — ağ kesintisi ya da CORS (0), istek zaman aşımı (408), hız sınırı (429), sunucu (5xx) */
export function yuklemeYenidenDenenir(durum: number): boolean {
  return durum === 0 || durum === 408 || durum === 429 || (durum >= 500 && durum <= 599);
}
/** İmza ucunun geçici hatası (ağ, 502/503/504) — bir kez yeniden denenir. 429 (kota/hız) değil. */
export const imzaYenidenDenenir = (durum: number): boolean => durum === 0 || durum === 502 || durum === 503 || durum === 504;
export const YUKLEME_BEKLEME: readonly number[] = [1000, 3000];
export const IMZA_TAZE_MS = 240_000;

const bekle = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
interface PutHatasi { durum: number; zamanAsimi: boolean }

/** 30k: sitede yalnız okurun profil görseli yükleniyor (personel yüklemeleri panelde) */
export type Onek = "avatar";

/**
 * `/api/yukleme` ve `lib/r2.ts`in döndürdüğü hata kodları.
 *
 * ⚠ `lib/r2.ts` içindeki `YuklemeHataKodu` ile birlikte
 *   güncellenmeli; buradaki liste ayrıca rotanın kendi
 *   kodlarını da (yetki, hız sınırı) içeriyor.
 */
type HataKodu =
  | "badPrefix" | "badType" | "videoOnlyNews" | "docOnlyMail"
  | "sizeUnknown" | "tooBig" | "noSession"
  | "badRequest" | "loginRequired" | "forbidden" | "rate"
  | "unavailable" | "uploadFailed" | "quota";

/** Kod → okurun dilindeki cümle. */
function hataMetni(
  kod: string,
  deger: Record<string, string | number> | null | undefined,
  dict: Dictionary,
): string {
  const e = dict.editor;
  const c = dict.common;

  const tablo: Record<HataKodu, string> = {
    badType: e.uploadBadType.replace("{tur}", String(deger?.tur ?? "")),
    tooBig: e.uploadTooBig
      .replace("{n}", String(deger?.n ?? ""))
      .replace("{max}", String(deger?.max ?? "")),
    videoOnlyNews: e.uploadVideoOnly,
    docOnlyMail: e.uploadDocOnlyMail,
    sizeUnknown: e.uploadSizeUnknown,
    unavailable: e.uploadUnavailable,
    /* Okurun düzeltebileceği bir şey değil — genel cümle */
    badPrefix: e.uploadNoAddress,
    badRequest: e.uploadNoAddress,
    uploadFailed: e.uploadNoAddress,
    /* Oturum yoksa yapılacak şey girmek: aynı cümle */
    noSession: c.loginRequired,
    loginRequired: c.loginRequired,
    forbidden: c.forbidden,
    rate: c.rateLimited,
    quota: e.uploadQuota,
  };

  return tablo[kod as HataKodu] ?? e.uploadNoAddress;
}

/**
 * @param onek  Hedef klasör. `avatar` ve `editor` kullanıcının
 *              kendi klasörüne yazar; klasör sunucuda belirlenir.
 * @param dict  Hata cümleleri bundan kuruluyor (yukarıdaki nota bak).
 * @param ilerleme  0–100 arası yüzde. Büyük videolarda kullanıcı
 *              donmuş sanmasın diye.
 */
export async function r2Yukle(
  dosya: Blob,
  onek: Onek,
  dict: Dictionary,
  ad?: string,
  ilerleme?: (yuzde: number) => void,
): Promise<YuklemeSonuc> {
  const contentType = dosya.type || "application/octet-stream";

  const imzaAl = async (): Promise<{ url: string; key: string; publicUrl: string }> => {
    for (let deneme = 0; ; deneme++) {
      let y: Response;
      try {
        y = await fetch("/api/yukleme", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            onek, contentType, bytes: dosya.size, fileName: ad,
          }),
        });
      } catch {
        if (deneme === 0) { await bekle(1500); continue; }
        throw new Error(hataMetni("unavailable", null, dict));
      }
      if (y.ok) return (await y.json()) as { url: string; key: string; publicUrl: string };
      if (deneme === 0 && imzaYenidenDenenir(y.status)) { await bekle(1500); continue; }
      const j = (await y.json().catch(() => ({}))) as {
        error?: string;
        deger?: Record<string, string | number> | null;
      };
      throw new Error(hataMetni(j.error ?? "uploadFailed", j.deger, dict));
    }
  };

  /*
   * XHR KULLANILIYOR, FETCH DEĞİL.
   *
   * `fetch` yükleme ilerlemesi vermiyor (upload stream desteği
   * tarayıcılarda hâlâ eksik). 80 MB'lık bir videoda ilerleme
   * çubuğu olmadan kullanıcı sekmeyi kapatıyor.
   *
   * ⚠ DOĞRUDAN R2'YE. Dosya kendi sunucumuzdan geçmez; CORS hatası
   *   alınırsa R2 kovasının CORS ayarına sitenin alan adı eklenmelidir
   *   (panel › Servisler › Altyapı › Depolama › Yükleme iznini kur).
   */
  const putEt = (url: string) => new Promise<void>((cozum, hata: (h: PutHatasi) => void) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    xhr.setRequestHeader("Content-Type", contentType);

    if (ilerleme) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) ilerleme(Math.round((e.loaded / e.total) * 100));
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) cozum();
      else hata({ durum: xhr.status, zamanAsimi: false });
    };
    /*
     * ⚠ CORS HATASI DA BURAYA DÜŞÜYOR: tarayıcı CORS engelini
     *   `onerror` olarak bildiriyor ve ayrıntı vermiyor.
     */
    xhr.onerror = () => hata({ durum: 0, zamanAsimi: false });
    xhr.ontimeout = () => hata({ durum: 0, zamanAsimi: true });
    xhr.timeout = 10 * 60_000;   // 10 dakika: büyük video için

    xhr.send(dosya);
  });

  let imza = await imzaAl();
  let imzaZamani = Date.now();
  for (let deneme = 0; ; deneme++) {
    try {
      await putEt(imza.url);
      break;
    } catch (x) {
      const h = x as PutHatasi;
      if (h.zamanAsimi) throw new Error(dict.editor.uploadTimeout);
      if (deneme >= YUKLEME_BEKLEME.length || !yuklemeYenidenDenenir(h.durum)) {
        throw new Error(h.durum === 0 ? dict.editor.uploadCors : dict.editor.uploadHttpError.replace("{status}", String(h.durum)));
      }
      await bekle(YUKLEME_BEKLEME[deneme]! + Math.floor(Math.random() * 400));
      ilerleme?.(0);
      if (Date.now() - imzaZamani > IMZA_TAZE_MS) { imza = await imzaAl(); imzaZamani = Date.now(); }
    }
  }
  const { key, publicUrl } = imza;

  ilerleme?.(100);
  return { key, url: publicUrl };
}

/** Yarıda kalan yüklemeyi temizle — kullanıcı vazgeçtiğinde */
export async function r2Vazgec(key: string): Promise<void> {
  try {
    await fetch(`/api/yukleme?key=${encodeURIComponent(key)}`, { method: "DELETE" });
  } catch {
    // Temizlenemese de sorun değil: yetim tarayıcı günde bir yakalar
  }
}
