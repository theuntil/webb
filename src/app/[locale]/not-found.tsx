import { headers } from "next/headers";
import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { getDictionary } from "@/i18n/get-dictionary";
import { dilVar, varsayilanDil, href, type Locale } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";

/**
 * 404 — DİL ÖNEKLİ SAYFALAR
 *
 * ⚠ KÖKTE AYRI BİR 404 DAHA VAR (`app/not-found.tsx`).
 * Next.js `not-found.tsx`'i yalnızca kendi segmentinde ve
 * altında kullanıyor. Bu dosya `/tr/olmayan-sayfa` gibi
 * adresleri karşılıyor; dil öneki hiç olmayan adresler
 * (middleware'in yönlendiremediği durumlar) kökteki dosyaya
 * düşüyor. Biri olmazsa orada Next'in çıplak varsayılan
 * sayfası çıkıyor — header, footer, tema hiçbiri yok.
 */
/*
 * ⚠ `not-found.tsx` PARAMS ALMIYOR — DİL BAŞLIKTAN OKUNUYOR.
 *   Next.js bu dosyaya `params` geçirmiyor, yani `[locale]`
 *   segmenti elde yok. Üstündeki düzen sözlüğü yüklüyor ama
 *   sunucu bileşeni React bağlamı okuyamıyor.
 *
 *   `middleware.ts` her istekte `x-locale` başlığını koyuyor
 *   (bkz. `rhS.set("x-locale", locale)`); sözlük buradan
 *   çözülüyor. Başlık yoksa varsayılan dil kullanılıyor —
 *   sayfanın hiç çizilmemesinden iyidir.
 */
export default async function NotFound() {
  const basliklar = await headers();
  const kod = basliklar.get("x-locale") ?? "";
  await dilKaydi();
  const dil: Locale = dilVar(kod) ? kod : varsayilanDil();
  const d = await getDictionary(dil);

  /*
   * ⚠ YALNIZCA HER ZAMAN VAR OLAN ADRESLER.
   * Bir ara buraya "/gundem" de konmuştu; o bir KATEGORİ ve
   * panelden silinebiliyor. 404 sayfasından 404'e giden bir
   * bağlantı en kötü seçenek. Ana sayfa ve arama sabit
   * rotalar, hiçbir koşulda kaybolmuyorlar.
   */
  const yollar = [
    /* yama 314: dilin sözlüğünden ve adresinden (sabit Türkçe "Ana sayfa", "/arama" vardı) */
    { ad: d.nav.home, href: href(dil, "home"), ikon: "home" as const },
    { ad: d.nav.search, href: href(dil, "search"), ikon: "search" as const },
  ];

  return (
    <div style={{
      padding: "72px var(--gut) 90px",
      display: "flex", flexDirection: "column", alignItems: "center",
      textAlign: "center",
    }}>
      <span style={{
        display: "grid", placeItems: "center",
        width: 76, height: 76, borderRadius: "50%",
        background: "var(--s2)", color: "var(--mu)", marginBottom: 22,
      }}>
        <Icon name="search" size={30} />
      </span>

      <p style={{
        fontSize: 12.5, fontWeight: 800, letterSpacing: ".1em",
        color: "var(--mu)", margin: "0 0 10px",
      }}>
        404
      </p>

      <h1 style={{
        fontSize: "clamp(24px, 4vw, 32px)", fontWeight: 800,
        letterSpacing: "-.01em", margin: "0 0 12px",
      }}>
        {d.common.notFound}
      </h1>

      <p style={{
        fontSize: 15.5, lineHeight: 1.65, color: "var(--mu)",
        margin: "0 0 28px", maxWidth: 440,
      }}>
        {d.common.notFoundHintLong}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
        {yollar.map((y, i) => (
          <Link
            key={y.href}
            href={y.href}
            style={{
              display: "inline-flex", alignItems: "center", gap: 8,
              padding: "12px 20px", borderRadius: 14,
              fontSize: 14.5, fontWeight: 700, textDecoration: "none",
              background: i === 0 ? "var(--tx)" : "var(--s2)",
              color: i === 0 ? "var(--bg)" : "var(--tx)",
              border: i === 0 ? "none" : "1px solid var(--bd)",
            }}
          >
            <Icon name={y.ikon} size={16} />
            {y.ad}
          </Link>
        ))}
      </div>
    </div>
  );
}
