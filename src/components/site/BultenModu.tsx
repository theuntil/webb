"use client";
import { useEffect } from "react";

/**
 * BÜLTEN SAYFALARI İÇİN KÖK SINIFI
 *
 * ┌─ ÖLÇÜLEN SORUN: ALTTA 62 PİKSELLİK BOŞ ŞERİT ⚠️ ───────────┐
 * │ 390×844 telefonda ölçüm:                                    │
 * │   ekran=844  belge=906  body alt dolgusu=62px               │
 * │                                                               │
 * │ O 62 piksel mobil sekme çubuğu için `globals.css` içinde     │
 * │ `body`ye konuyor. Bülten sayfalarında çubuk YOK (çıplak      │
 * │ mod), dolayısıyla şerit boş kalıyor ve ekrana sığan içerik   │
 * │ yine de kaydırma çubuğu açıyordu.                             │
 * │                                                               │
 * │ ⚠ KÖK SINIFI, ARA KATMAN BAYRAĞI DEĞİL: `kb-app-modu` ve    │
 * │   `kb-reels-modu` ile aynı kalıp. Sayfa içi gezinmede ortak  │
 * │   yerleşim yeniden kurulmuyor; bayrak eski değerinde kalır.  │
 * │                                                               │
 * │ ⚠ `overflow:hidden` KONMUYOR. `/app` tam ekran bir vitrin;   │
 * │   burası ise form. Çok kısa bir ekranda (yatay telefon)      │
 * │   içerik taşarsa kaydırılabilmeli — kırpmak kaydırmaktan     │
 * │   kötü.                                                        │
 * └───────────────────────────────────────────────────────────────┘
 */
export default function BultenModu() {
  useEffect(() => {
    const kok = document.documentElement;
    kok.classList.add("kb-bulten-modu");
    return () => kok.classList.remove("kb-bulten-modu");
  }, []);
  return null;
}
