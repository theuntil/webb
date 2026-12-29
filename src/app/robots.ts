import type { MetadataRoute } from "next";
import { getSiteSettings } from "@/lib/settings";

import { publicConfig } from "@/lib/config";
import { dilKodlari, dilOneki, yolParcasi } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";

/*
 * ┌─ YALNIZ TÜRKÇE YOLLAR KAPALIYDI ⚠️ (yama 276 · O16) ──────────┐
 * │ Liste "/arama", "/search", "/hesabim", "/account" idi. robots  │
 * │ kuralı ÖNEKLE eşleşiyor: İngilizce arama `/en/search`, Rusça   │
 * │ `/ru/poisk`, Arapça `/ar/bahth` — hiçbiri kapsanmıyordu.       │
 * │ Liste artık sitenin kendi yol tablosundan dört dil için        │
 * │ üretiliyor; yeni dil eklenince kendiliğinden genişliyor.        │
 * │ Bülten sayfaları (jetonlu bağlantılar) da dizine girmez.        │
 * └──────────────────────────────────────────────────────────────────┘
 */
const OZEL = [
  "search", "account", "login", "signup", "complete-profile", "reset-password",
  "verify-email",
] as const;

function ozelYollar(): string[] {
  const yollar = new Set<string>(["/api/", "/auth/", "/q/"]);
  for (const dil of dilKodlari()) {
    const onek = dilOneki(dil);
    for (const k of OZEL) yollar.add(`${onek}/${yolParcasi(dil, k)}`);
    yollar.add(`${onek}/bulten-`);
  }
  return [...yollar];
}
export const revalidate = 300;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = publicConfig().siteUrl;
  await dilKaydi();
  const s = await getSiteSettings();

  // Bakım modunda arama motorları boş sayfayı indekslemesin.
  /* yama 312: panel › SEO › "Arama motorları indekslesin" kapalıysa tüm site kapalı */
  if (s.maintenance_mode || s.arama_indeksleme === false) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ozelYollar(),
      },
    ],
    /* yama 312: "Site haritası" kapalıysa robots.txt'de de anılmıyor */
    sitemap: s.site_haritasi === false ? undefined : [`${base}/sitemap.xml`, `${base}/haber-haritasi.xml`],
  };
}
