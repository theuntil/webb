"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { href, type Locale } from "@/i18n/config";
import type { NavItem } from "@/lib/types";
import type { Dictionary } from "@/i18n/get-dictionary";
import { navLabel, navHref } from "./NavLink";
import { aktifMi, dilsiz } from "./nav-aktif";

/**
 * MOBİL MENÜ ŞERİDİ — logonun altında, yatay kayan
 *
 * ┌─ MOBİLDE HEP "ANA SAYFA" SEÇİLİ GÖRÜNÜYORDU ⚠️ ────────────┐
 * │ Bu şerit Header'ın (sunucu bileşeni) içinde duruyordu ve   │
 * │ aktif öğeyi `active` özelliğinden okuyordu:                 │
 * │                                                              │
 * │   const on = (item.kind === "home" && !active)              │
 * │           || active === item.target_slug                     │
 * │           || active === item.kind;                           │
 * │                                                              │
 * │ `active`'i sayfaların çoğu göndermiyor. Göndermeyince ilk   │
 * │ koşul HER SAYFADA doğru çıkıyor ve Ana sayfa yanıyordu —    │
 * │ ekonomi sayfasındayken bile. Masaüstü menüsü bu hatadan     │
 * │ kurtarılmıştı (adres çubuğundan okuyor), mobil şerit geride │
 * │ kalmıştı.                                                    │
 * │                                                              │
 * │ Adres çubuğunu okumak için istemci bileşeni şart            │
 * │ (`usePathname`), bu yüzden şerit Header'dan buraya taşındı. │
 * │ Aktif hesabı artık masaüstüyle AYNI dosyadan geliyor        │
 * │ (`nav-aktif.ts`) — biri düzeltilip diğeri geride kalamaz.   │
 * └──────────────────────────────────────────────────────────────┘
 */
export default function NavSeridiMobil({
  items, locale, dict, kategoriAdlari,
}: {
  items: NavItem[];
  locale: Locale;
  dict: Dictionary;
  kategoriAdlari?: Record<string, Record<string, string>>;
}) {
  const yol = usePathname() ?? "/";
  const simdi = dilsiz(yol);
  /* 30r: şehir sayfaları konum sayfasında (/konum/…, dilde /location/…) */
  const konumKok = dilsiz(href(locale, "konum"));

  /* Seçili öğenin görünümü — iki yerde kullanılıyor */
  const kapsul = (secili: boolean) => ({
    padding: "7px 14px", borderRadius: 999, fontSize: 13.5, fontWeight: 700,
    background: secili ? "var(--s2)" : "transparent",
    color: secili ? "var(--tx)" : "var(--mu)",
    whiteSpace: "nowrap" as const, flexShrink: 0, minHeight: 34,
    display: "flex", alignItems: "center", textDecoration: "none",
  });

  return (
    <div
      data-hide-sb
      data-nav-mobil
      style={{
        display: "flex", gap: 7, overflowX: "auto", alignItems: "center",
        padding: "8px var(--gut) 9px",
      }}
    >
      {/*
        ⚠ MASAÜSTÜ MENÜSÜNÜN AYNISI.
        Önce `navByLocation(nav, "mobile")` kullanılıyordu: panelde
        ayrı bir "mobil" listesi tutuluyor ve masaüstündekinden
        farklı doldurulmuş olabiliyordu. Artık her iki yerde de
        `items` kullanılıyor; menü tek kaynaktan geliyor.
      */}
      {items.map((item) => {
        const secili = aktifMi(item, locale, yol);
        return (
          <Link
            key={`m-${item.id}`}
            href={navHref(item, locale)}
            style={kapsul(secili)}
            aria-current={secili ? "page" : undefined}
          >
            {navLabel(item, locale, dict, kategoriAdlari)}
          </Link>
        );
      })}

      <Link
        href={href(locale, "konum")}
        style={{
          ...kapsul(simdi.startsWith(konumKok)),
          padding: "7px 10px",
        }}
        aria-current={simdi.startsWith(konumKok) ? "page" : undefined}
      >
        {dict.common.city}
      </Link>

      {/*
        Yazarlarımız — masaüstü menüsüyle aynı, şeridin sonunda.
        `nav` listesine bırakılsaydı eklenmesi unutulduğunda sayfa
        menüden erişilemez kalırdı.

        ⚠ VURGUSU SABİT KODLUYDU.
        Burada `background: var(--s2)` koşulsuz yazılıydı: bağlantı
        hangi sayfada olursak olalım SEÇİLİ görünüyordu. Yani
        mobilde aynı anda iki şey seçili duruyordu — Ana sayfa ve
        Yazarlarımız. Artık o da adresten hesaplanıyor.
      */}
      <Link
        href={href(locale, "yazarlar")}
        style={kapsul(simdi.startsWith("/yazarlar"))}
        aria-current={simdi.startsWith("/yazarlar") ? "page" : undefined}
      >
        {dict.footer.authors}
      </Link>
    </div>
  );
}
