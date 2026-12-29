"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useReklamGosterimi } from "@/lib/reklam-gosterim";
import { useSozluk } from "@/i18n/SozlukBaglami";
import type { BantReklami, BantYeri } from "@/lib/reklam-turleri";

/* ══════════════════════════════════════════════════════════════
   REKLAM BANDI

   Belirli noktalarda tek bir yatay reklam. Şerit sisteminden
   TAMAMEN AYRI: orası döngü hâlinde akan bir sütun, burası
   sabit tek bir görsel.

   ┌─ VERİ SUNUCUDAN, İSKELET YOK (50) ⚠️ ──────────────────────┐
   │ Bant reklamını tarayıcıda kendisi okuyordu; istek sürerken │
   │ 100–140 piksellik iskelet duruyor, reklam yoksa kapanıyor  │
   │ ve haber metni yukarı zıplıyordu. Reklam artık sayfayla    │
   │ birlikte sunucudan geliyor (lib/reklam-paketi.ts): yoksa   │
   │ bant hiç çizilmiyor, varsa ilk çizimde yerinde. Bandın     │
   │ yüksekliği CSS'te KESİN (globals.css › .kb-kg-bant img);   │
   │ görsel inince yer değişmiyor, yalnız solarak beliriyor.    │
   └──────────────────────────────────────────────────────────────┘

   ⚠ MOBİL VE MASAÜSTÜ İÇİN AYRI GÖRSEL.
   İkisi de yüklenmişse ekran genişliğine göre biri seçiliyor
   (`<picture>`; JavaScript ölçümü yok, yalnız seçilen görsel
   iniyor). Yalnızca biri varsa o kullanılıyor.
   ══════════════════════════════════════════════════════════════ */

export type { BantYeri };

export default function ReklamBant({
  yer, cdnBase, reklam, aktif = true,
}: {
  yer: BantYeri;
  cdnBase: string;
  /** Bu yerin reklamı (sunucudan); yoksa `null` */
  reklam: BantReklami | null;
  aktif?: boolean;
}) {
  const d = useSozluk();
  const yol = usePathname() ?? "/";
  const gorunur = aktif && !!reklam && reklamliSayfa(yol);
  /* 70: bant ekranda yarısından çoğu görününce gösterim bildirilir (lib/reklam-gosterim) */
  const [el, setEl] = useState<HTMLAnchorElement | null>(null);
  useReklamGosterimi(el, gorunur && reklam ? [reklam.id] : []);

  /*
   * ⚠ ŞERİTLE AYNI KURAL.
   * Yatay bant mobilde şeridin yerini alıyor; reklamsız ekranlarda
   * görünmemeli.
   */
  if (!gorunur || !reklam) return null;

  const cdn = cdnBase.replace(/\/+$/, "");
  const r = reklam;

  return (
    <a
      ref={setEl}
      href={r.hedef_url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className="kb-kg-bant"
      data-yer={yer}
      aria-label={d.common.ad}
      onClick={() => {
        void supabaseBrowser()
          .rpc("reklam_tiklandi", { p_id: r.id })
          .then(() => undefined, () => undefined);
      }}
    >
      <picture>
        {/* Mobilde mobil görsel varsa o, yoksa masaüstü görseli */}
        {r.mobil_key ? <source media="(max-width: 767px)" srcSet={`${cdn}/${r.mobil_key}`} /> : null}
        <img
          src={`${cdn}/${r.gorsel_key}`}
          alt=""
          /* Haber sonundaki bant ekranın altında: okur oraya inince insin */
          loading={yer === "article_bottom" ? "lazy" : "eager"}
          decoding="async"
        />
      </picture>
    </a>
  );
}


/**
 * Bu yolda reklam gösterilir mi?
 *
 * ┌─ ELEME YÖNTEMİ ⚠️ ─────────────────────────────────────────┐
 * │ Önce izin listesi vardı: `/haber/`, `/kategori/`, `/sehir/`│
 * │ aranıyordu. Middleware yolları içeride İngilizceye         │
 * │ çevirdiği için `usePathname` bazen çevrilmiş hâli          │
 * │ döndürüyor ve eşleşme tutmuyordu.                          │
 * │                                                              │
 * │ Artık ters çalışıyor: reklamsız sayfalar listeli, geri     │
 * │ kalan her yerde reklam var. Bir yol adı değişse bile       │
 * │ reklam kaybolmuyor.                                          │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ DÖRT DİLİN KARŞILIĞI DA LİSTEDE.
 * Middleware hangi hâli verirse versin eşleşiyor.
 */
const REKLAMSIZ = new Set([
  /* arama */      "arama", "search", "bahth", "poisk",
  /* video */      "video",
  /* reels */      "reels",
  /* hesap */      "hesabim", "account", "hisabi", "akkaunt",
  /* giriş */      "giris", "login", "dukhul", "vhod",
  /* kayıt */      "kayit", "signup", "tasjil", "registraciya",
  /* sayfa */      "sayfa", "page", "safha", "stranica",
  /* politika */   "politikalar", "policies",
  /* yazarlar */   "yazarlar", "authors",
  /* hizmetler */  "hizmetler", "services", "khadamat", "servisy",
  /* eczane */     "nobetci-eczane", "pharmacy", "saydaliya", "apteka",
  /* deprem */     "deprem", "earthquake", "zilzal", "zemletryasenie",
  /* tarihte */    "tarihte-bugun", "on-this-day", "fi-hadha-alyawm", "v-etot-den",
  /* istatistik */ "istatistik", "stats", "ihsaiyat", "statistika",

  /* Oturum akışları */
  "auth", "verify-email", "reset-password", "complete-profile",

  /* Teknik yollar */
  "api", "q", "_next",
]);

function reklamliSayfa(yol: string): boolean {
  const sade = yol.replace(/^\/(tr|en|ar|ru)(?=\/|$)/, "") || "/";

  /* Ana sayfa */
  if (sade === "/") return true;

  const ilk = (sade.split("/")[1] ?? "").toLowerCase();
  return !REKLAMSIZ.has(ilk);
}
