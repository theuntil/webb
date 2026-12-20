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
 *   `proxy.ts` her istekte `x-locale` başlığını koyuyor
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

  /* 53: Wise — yüzen 3B büyüteç, büyük başlık, iki yuvarlak düğme; açıklama satırı yok */
  return (
    <div className="kb-404">
      <span className="kb-404-simge" aria-hidden>
        <img src="/posta/ikon/search.png" alt="" width={160} height={160} />
        <span className="kb-404-golge" />
      </span>
      <p className="kb-404-kod">404</p>
      <h1 className="kb-404-baslik">{d.common.notFound}</h1>
      <div className="kb-404-dugmeler">
        {yollar.map((y, i) => (
          <Link key={y.href} href={y.href} className={i === 0 ? "kb-404-dugme kb-404-ana" : "kb-404-dugme"}>
            <Icon name={y.ikon} size={17} />
            {y.ad}
          </Link>
        ))}
      </div>
    </div>
  );
}
