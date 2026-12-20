"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { href, type Locale } from "@/i18n/config";
import type { NavItem } from "@/lib/types";
import type { Dictionary } from "@/i18n/get-dictionary";
import { navLabel, navHref } from "./NavLink";
import { aktifMi } from "./nav-aktif";

/* ══════════════════════════════════════════════════════════════
   ÜST MENÜ BAĞLANTILARI — MASAÜSTÜ

   ⚠ Aktif öğe hesabı `nav-aktif.ts` içinde, mobil menüyle
     PAYLAŞILIYOR. Daha önce bu mantık burada duruyordu ve
     mobil şerit kendi (hatalı) kopyasını kullanıyordu.

   ┌─ AKTİF SEKME NEDEN HEP "ANA SAYFA"YDI ⚠️ ──────────────────┐
   │ Header bir `active` özelliği bekliyordu ve her sayfanın onu │
   │ göndermesi gerekiyordu. Sayfaların çoğu göndermiyordu, o    │
   │ yüzden koşul:                                                │
   │     item.kind === "home" && !active                          │
   │ her yerde doğru çıkıyor ve Ana sayfa seçili kalıyordu.       │
   │                                                              │
   │ Artık aktif sekme ADRES ÇUBUĞUNDAN okunuyor. Sayfaların     │
   │ hiçbir şey göndermesi gerekmiyor — yeni bir sayfa eklendiği │
   │ gün de doğru çalışıyor.                                      │
   └──────────────────────────────────────────────────────────────┘

   ┌─ HİÇBİRİ SEÇİLİ OLMAYABİLİR ⚠️ ───────────────────────────┐
   │ Kullanıcı arama, iletişim ya da bir yazar sayfasındaysa     │
   │ menüde karşılığı yok — o zaman HİÇBİRİ vurgulanmıyor.       │
   │ Eskiden bu durumda Ana sayfa yanıyordu ve okur nerede       │
   │ olduğunu şaşırıyordu.                                        │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export default function NavPills({
  items, locale, dict, kategoriAdlari,
}: {
  items: NavItem[];
  locale: Locale;
  dict: Dictionary;
  kategoriAdlari?: Record<string, Record<string, string>>;
}) {
  const yol = usePathname() ?? "/";
  /*
   * 42: kategoriler üst barda (41) — sığmayınca son hap kenarda kesik görünüyordu ("Ya…").
   * Taşan yönde yumuşak solma (maske); kaydırınca ve pencere boyu değişince güncelleniyor.
   */
  const serit = useRef<HTMLElement>(null);
  const [tasma, setTasma] = useState<"" | "sag" | "sol" | "iki">("");
  useEffect(() => {
    const el = serit.current;
    if (!el) return;
    /* "sol/sağ" = baş/son (RTL'de kaydırma eksi; mutlak değer) */
    const olc = () => {
      const k = Math.abs(el.scrollLeft);
      const bas = k > 2;
      const son = k + el.clientWidth < el.scrollWidth - 2;
      setTasma(bas && son ? "iki" : son ? "sag" : bas ? "sol" : "");
    };
    olc();
    el.addEventListener("scroll", olc, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(olc);
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", olc); ro?.disconnect(); };
  }, [items.length]);

  return (
    <nav
      ref={serit}
      data-only="desktop"
      data-hide-sb
      data-tasma={tasma || undefined}
      className="kb-nav-serit"
      style={{
        /* Tek satırlık header'da taşmasın: fazlası gizleniyor,
           mobilde zaten alttaki şeritte tekrar var. */
        /*
         * ┌─ ŞERİT KÜÇÜLEBİLİYOR ⚠️ ───────────────────────────────────┐
         * │ `flex: "1 0 auto"` idi. Ortadaki 0, küçülme çarpanı:      │
         * │ menü içeriği ne kadar genişse satırı o kadar zorluyor ve │
         * │ masaüstünde pencere daraltılınca header taşıyordu.        │
         * │                                                              │
         * │ `1 1 auto` ile şerit daralabiliyor; sığmayan bağlantılar  │
         * │ kendi içinde yatay kayıyor (`overflowX: auto`).           │
         * └──────────────────────────────────────────────────────────────┘
         */
        minWidth: 0, display: "flex", gap: 2, flex: "1 1 auto",
        order: 2, overflowX: "auto", overflowY: "hidden" }}
    >
      {items.map((item) => {
        const aktif = aktifMi(item, locale, yol);
        return (
          /*
           * ⚠ `<Link>` — sayfa içi gezinme.
           *
           * Reels sayfasının sesli açılabilmesi buna bağlı:
           * tam sayfa yenilemede tarayıcının tıklamayla verdiği
           * ses izni kayboluyor, yeni belgede video sessiz
           * başlamak zorunda kalıyordu.
           *
           * Yan fayda: bütün menü gezinmesi hızlandı.
           */
          <Link
            key={item.id}
            href={navHref(item, locale)}
            className="nav-pill"
            data-active={aktif ? "true" : "false"}
            data-ad={navLabel(item, locale, dict, kategoriAdlari)}
            aria-current={aktif ? "page" : undefined}
          >
            {navLabel(item, locale, dict, kategoriAdlari)}
          </Link>
        );
      })}

      {/*
        Yazarlarımız — kategorilerin sonunda sabit.
        Panelden yönetilen menüye bırakılsaydı eklenmesi
        unutulduğunda sayfa menüden erişilemez kalırdı.
      */}
      <Link
        href={href(locale, "yazarlar")}
        className="nav-pill"
        data-active={yol.includes("/yazarlar") ? "true" : "false"}
        data-ad={dict.footer.authors}
        aria-current={yol.includes("/yazarlar") ? "page" : undefined}
      >
        {dict.footer.authors}
      </Link>
    </nav>
  );
}
