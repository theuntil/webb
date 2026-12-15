"use client";
import { useEffect } from "react";

/* ══════════════════════════════════════════════════════════════
   AÇIK HABERİN KİMLİĞİ

   ┌─ NEDEN SATIR İÇİ BETİK DEĞİL ⚠️ ───────────────────────────┐
   │ Önce haber sayfası `<script>` ile `document.body.dataset`  │
   │ yazıyordu. İki sorunu vardı:                                │
   │                                                              │
   │  1. Başka sayfaya geçilince TEMİZLENMİYORDU. Ana sayfada   │
   │     yapılan izleme kaydı son okunan haberin kimliğiyle     │
   │     gidiyor ve istatistikleri bozuyordu.                    │
   │  2. İstemci tarafı gezinmede betiğin yeniden çalışması     │
   │     garanti değil; kimlik hiç yazılmayabiliyordu.           │
   │                                                              │
   │ Bileşen olarak yazılınca ikisi de çözülüyor: React öğeyi   │
   │ takıyor, ayrılırken temizliyor.                             │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/*
 * ⚠ KATEGORİ VE BAŞLIK DA YAZILIYOR (bildirim daveti).
 *   Alttan çıkan bildirim daveti haber sayfasında "Son dakika
 *   Spor haberleri için…" diyor ve önizlemede bu başlığı
 *   gösteriyor. Davet yerleşimde duruyor, sayfanın verisine
 *   erişemiyor; aynı temizlenen öznitelikler üzerinden okuyor.
 *   Değişince `kb-haber` olayı atılıyor.
 */
export default function HaberKimlik({
  id, kategori, kategoriSlug, baslik, sehir, sehirSlug,
}: {
  id: string;
  kategori?: string | null;
  kategoriSlug?: string | null;
  baslik?: string | null;
  /** Haberin şehri: bildirim daveti "Son dakika {şehir} haberleri" diyor (bölüm 35) */
  sehir?: string | null;
  sehirSlug?: string | null;
}) {
  useEffect(() => {
    const ds = document.body.dataset;
    ds.haberId = id;
    if (kategori) ds.haberKategori = kategori; else delete ds.haberKategori;
    if (kategoriSlug) ds.haberKategoriSlug = kategoriSlug; else delete ds.haberKategoriSlug;
    if (baslik) ds.haberBaslik = baslik; else delete ds.haberBaslik;
    if (sehir) ds.haberSehir = sehir; else delete ds.haberSehir;
    if (sehirSlug) ds.haberSehirSlug = sehirSlug; else delete ds.haberSehirSlug;
    window.dispatchEvent(new Event("kb-haber"));
    return () => {
      delete ds.haberId;
      delete ds.haberKategori;
      delete ds.haberKategoriSlug;
      delete ds.haberBaslik;
      delete ds.haberSehir;
      delete ds.haberSehirSlug;
      window.dispatchEvent(new Event("kb-haber"));
    };
  }, [id, kategori, kategoriSlug, baslik, sehir, sehirSlug]);

  return null;
}
