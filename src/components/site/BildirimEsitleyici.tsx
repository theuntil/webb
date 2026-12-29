"use client";

import { useEffect, useRef } from "react";
import { bildirimEsitle, izinDegisinceIzle } from "@/lib/bildirim";
import { sehirSecildi, useCity } from "./CityProvider";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM EŞİTLEYİCİ — görünmez (yama 276 · bölüm 35)

   ┌─ NE YAPIYOR ⚠️ ─────────────────────────────────────────────┐
   │ İzin VERİLMİŞ ama cihaz sistemimizde yoksa kaydı tamamlıyor:│
   │  · Chrome izni sessizce engelledi, okur sonra site          │
   │    ayarlarından açtı (ölçülen hata buydu)                   │
   │  · başka sekmede / tarayıcı ayarlarında izin verildi        │
   │  · sunucudaki kayıt silindi ya da pasife düştü              │
   │  · tarayıcı aboneliği kendiliğinden yeniledi                │
   │ İzin İSTEMİYOR. Okur menüden kapattıysa dokunmuyor.         │
   │                                                              │
   │ Ne zaman: sayfa boşa çıkınca bir kez, izin değişince (o an),│
   │ sekme öne gelince. Sunucuya en çok 12 saatte bir yazıyor;   │
   │ izin yeni verildiyse beklemeden.                            │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export default function BildirimEsitleyici() {
  const { slug: sehir } = useCity();
  const sehirRef = useRef<string | null>(sehir || null);
  sehirRef.current = sehir || null;

  useEffect(() => {
    let bitti = false;
    const calis = (zorla: boolean) => {
      if (bitti) return;
      void bildirimEsitle({
        /*
         * Yalnız okurun SEÇTİĞİ şehir yazılıyor. Seçmediyse boş gidiyor
         * ve sunucu kayıttaki şehri koruyor (davetten gelen haberin
         * şehri varsayılan şehirle ezilmesin). Okur şehir değiştirince
         * sayfa yenileniyor; yeni şehir burada farklı çıkıyor ve yazılıyor.
         */
        sehir: sehirSecildi() ? sehirRef.current : null,
        dil: document.documentElement.lang || "tr",
        zorla,
      });
    };

    /* Açılışta: sayfanın kendi işi bitsin, sonra */
    /* Safari'de `requestIdleCallback` yok: zamanlayıcıya düşülüyor */
    const bosta = typeof window.requestIdleCallback === "function";
    const bos = bosta
      ? window.requestIdleCallback(() => calis(false), { timeout: 4000 })
      : window.setTimeout(() => calis(false), 2500);

    /* İzin değişti (ayarlardan açıldı / engellendi): hemen */
    const birak = izinDegisinceIzle(() => calis(true));

    return () => {
      bitti = true;
      if (bosta) window.cancelIdleCallback(bos);
      else window.clearTimeout(bos);
      birak();
    };
  }, []);

  return null;
}
