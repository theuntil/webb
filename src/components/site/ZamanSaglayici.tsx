"use client";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { relativeTime } from "@/lib/format";
import type { Locale } from "@/i18n/config";

/**
 * SAYFANIN "ŞİMDİ"Sİ (43, 44)
 *
 * ┌─ HİDRASYON HATASI #418 ⚠️ ──────────────────────────────────┐
 * │ "5 dakika önce" gibi göreli zamanlar istemci bileşenlerinde  │
 * │ çizimde `Date.now()` ile hesaplanıyordu. Sayfa önbellekli    │
 * │ (kategori 120 sn, haber 300 sn) olduğundan sunucunun HTML'i  │
 * │ dakikalar önce yazılmış oluyor; tarayıcı aynı metni farklı   │
 * │ hesaplıyor ve React "sunucunun çizdiği metin tutmuyor"       │
 * │ (#418) diyerek ağacı tarayıcıda baştan kuruyordu.             │
 * │                                                              │
 * │ 43: sunucu çizim anını (`sunucuAni`) sayfaya koyuyor.        │
 * │ 44: SONRADAN GELEN BÖLÜMLER DE. Sağlayıcı hidrasyondan hemen │
 * │ sonra gerçek saate geçiyordu; akışla sonradan gelen          │
 * │ `Suspense` bölümleri (ör. haber altındaki "Bunlar da         │
 * │ ilginizi çekebilir") o an hidrasyona girince yeni saatle     │
 * │ hesaplayıp yine #418 veriyordu (ölçüldü: "5 saat önce" ↔ "6  │
 * │ saat önce"). Artık `useSyncExternalStore`: hidrasyondaki HER │
 * │ çizim — ne zaman gelirse — sunucunun anıyla, hidrasyondan    │
 * │ sonra tarayıcının ortak saatiyle (yarım dakikada bir).       │
 * └──────────────────────────────────────────────────────────────┘
 */
const AnBaglami = createContext<number | null>(null);

/* Tarayıcının ortak saati: tek zamanlayıcı, abone varken yarım dakikada bir */
let anlik = 0;
let zamanlayici: number | null = null;
const dinleyiciler = new Set<() => void>();

function tazele() {
  anlik = Date.now();
  for (const f of dinleyiciler) f();
}

function abone(f: () => void) {
  dinleyiciler.add(f);
  if (zamanlayici === null) zamanlayici = window.setInterval(tazele, 30_000);
  return () => {
    dinleyiciler.delete(f);
    if (dinleyiciler.size === 0 && zamanlayici !== null) {
      window.clearInterval(zamanlayici);
      zamanlayici = null;
    }
  };
}

/** Aynı çizimdeki çağrılar aynı değeri döner; zamanlayıcı dururken eskiyen değer bir kez tazelenir */
function tarayiciAni(): number {
  if (anlik === 0 || (zamanlayici === null && Date.now() - anlik > 30_000)) anlik = Date.now();
  return anlik;
}

export function ZamanSaglayici({ sunucuAni, children }: { sunucuAni: number; children: ReactNode }) {
  return <AnBaglami.Provider value={sunucuAni}>{children}</AnBaglami.Provider>;
}

/** Çizimde kullanılacak "şimdi": hidrasyonda sunucunun anı, sonra tarayıcının saati */
export function useSimdi(): number {
  const sunucuAni = useContext(AnBaglami);
  /* sağlayıcı dışı (olmamalı): iki tarafta da o anki saat */
  return useSyncExternalStore(abone, tarayiciAni, () => sunucuAni ?? tarayiciAni());
}

/** "5 dakika önce" — sunucuyla tarayıcının aynı yazdığı göreli zaman */
export function GoreliZaman({ iso, locale }: { iso: string | null | undefined; locale: Locale }) {
  const simdi = useSimdi();
  const metin = relativeTime(iso, locale, simdi);
  return metin ? <>{metin}</> : null;
}
