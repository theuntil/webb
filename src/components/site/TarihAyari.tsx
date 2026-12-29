"use client";

import { tarihTercihiAyarla, type TarihTercihi } from "@/lib/format";

/**
 * Tarayıcıda tarih tercihini kurar (yama 312).
 *
 * ⚠ ETKİDE DEĞİL, ÇİZİMDE: alt ağaçtaki bileşenler aynı çizim
 *   turunda tarih biçimliyor; `useEffect` onlardan SONRA çalışırdı
 *   ve ilk çizim sunucudan farklı çıkardı (hidrasyon uyumsuzluğu).
 *   Değer sunucunun kullandığıyla aynı; tekrar kurmak zararsız.
 */
export default function TarihAyari({ tercih }: { tercih: TarihTercihi }) {
  tarihTercihiAyarla({
    saat_dilimi: tercih.tz,
    tarih_bicimi: tercih.bicim,
    saat_bicimi: tercih.saat12 ? 12 : 24,
  });
  return null;
}
