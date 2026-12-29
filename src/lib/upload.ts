"use client";

import type { Dictionary } from "@/i18n/get-dictionary";

/**
 * R2'YE YÜKLEME — İSTEMCİ TARAFI
 *
 * 44: SİTE DOSYAYI KENDİ ADRESİNE GÖNDERİR (`PUT /api/yukleme`), sunucu
 * R2'ye yazar. Önceden tarayıcı imzalı adresle doğrudan R2'ye PUT
 * ediyordu ve kovanın CORS kuralında sitenin alan adı yoksa yükleme
 * "No 'Access-Control-Allow-Origin' header" ile düşüyordu (profil
 * fotoğrafı ve kapak yüklenmiyordu). Okurun görseli tarayıcıda
 * küçültülüyor (birkaç yüz KB), sunucudan geçmesi sorun değil.
 * İmzalı adres ucu (`POST /api/yukleme`) mobil uygulamalar için duruyor.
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
  const adres = `/api/yukleme?ad=${encodeURIComponent(ad ?? `${onek}.jpg`)}`;

  /*
   * XHR: `fetch` yükleme ilerlemesi vermiyor. Aynı kökene gidiyor —
   * CORS yok; oturum çerezi kendiliğinden gider.
   */
  const gonder = () => new Promise<YuklemeSonuc>((cozum, hata: (h: PutHatasi & { kod?: string; deger?: Record<string, string | number> | null }) => void) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", adres, true);
    xhr.setRequestHeader("Content-Type", contentType);
    if (ilerleme) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) ilerleme(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onload = () => {
      let j: { key?: string; publicUrl?: string; error?: string; deger?: Record<string, string | number> | null } = {};
      try { j = JSON.parse(xhr.responseText || "{}") as typeof j; } catch { j = {}; }
      if (xhr.status >= 200 && xhr.status < 300 && j.key && j.publicUrl) cozum({ key: j.key, url: j.publicUrl });
      else hata({ durum: xhr.status || 0, zamanAsimi: false, kod: j.error, deger: j.deger });
    };
    xhr.onerror = () => hata({ durum: 0, zamanAsimi: false });
    xhr.ontimeout = () => hata({ durum: 0, zamanAsimi: true });
    xhr.timeout = 2 * 60_000;
    xhr.send(dosya);
  });

  for (let deneme = 0; ; deneme++) {
    try {
      const sonuc = await gonder();
      ilerleme?.(100);
      return sonuc;
    } catch (x) {
      const h = x as PutHatasi & { kod?: string; deger?: Record<string, string | number> | null };
      if (h.zamanAsimi) throw new Error(dict.editor.uploadTimeout);
      /* Geçici hata (ağ, 502/503/504) iki kez yeniden denenir; kota, hız, yetki, tür denenmez */
      if (deneme < YUKLEME_BEKLEME.length && imzaYenidenDenenir(h.durum)) {
        await bekle(YUKLEME_BEKLEME[deneme]! + Math.floor(Math.random() * 400));
        ilerleme?.(0);
        continue;
      }
      throw new Error(hataMetni(h.kod ?? (h.durum === 0 ? "unavailable" : "uploadFailed"), h.deger, dict));
    }
  }
}

/** Yarıda kalan yüklemeyi temizle — kullanıcı vazgeçtiğinde */
export async function r2Vazgec(key: string): Promise<void> {
  try {
    await fetch(`/api/yukleme?key=${encodeURIComponent(key)}`, { method: "DELETE" });
  } catch {
    // Temizlenemese de sorun değil: yetim tarayıcı günde bir yakalar
  }
}
