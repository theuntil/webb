"use client";
import { createContext, useContext } from "react";

/**
 * SON DAKİKA TUR SAYACI — BAĞLAM
 *
 * ┌─ ÖZELLİK KLONLAMA ÇALIŞMIYORDU ⚠️ ─────────────────────────┐
 * │ `SeritDonusumlu` her dönüşte bir sayaç artırıyor ve bunu    │
 * │ son dakika şeridine `ilerle` olarak geçirmeye çalışıyordu:  │
 * │                                                              │
 * │     <el.type {...el.props} ilerle={tur} />                   │
 * │                                                              │
 * │ Ama `SonDakikaSeridi` SUNUCU bileşeni olan `Header` içinde  │
 * │ üretilip prop olarak veriliyor; yani öğe RSC yükünde        │
 * │ SERİLEŞTİRİLMİŞ hâlde geliyor. Öğeyi yeniden kurmak yeni    │
 * │ özelliği taşımıyor — ölçüldü: `data-ilerle` sayfa boyunca   │
 * │ "0" kalıyor ve mobilde otomatik ilerleme HİÇ çalışmıyordu.  │
 * │ Yayında bildirilen "mobilde haberler değişmiyor" buydu.     │
 * │                                                              │
 * │ Bağlam bu sınırı aşıyor: sağlayıcı da tüketici de çalışma   │
 * │ anında istemci bileşeni; serileştirilmiş çocuk sarmalansa   │
 * │ bile değeri okuyabiliyor.                                    │
 * └──────────────────────────────────────────────────────────────┘
 */
export const SonDakikaTurContext = createContext(0);

export function useSonDakikaTur(): number {
  return useContext(SonDakikaTurContext);
}
