import Link from "next/link";
import type { ReactNode } from "react";
import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon, { type IconName } from "@/components/ui/Icon";
import LogoutButton from "@/components/site/LogoutButton";
import { hesapVerisi } from "@/lib/hesap";
import { assetUrl } from "@/lib/media";
import { HesapBaslik, HesapGecisSaglayici, HesapIcerik, SekmeBag } from "./HesapGecis";

/* ══════════════════════════════════════════════════════════════
   HESAP PANELİ KABUĞU

   Yan menü, mobil üst çubuk, mobil alt çubuk ve bölüm başlığı.
   İçeriği `children` getiriyor.

   ┌─ NEDEN AYRI BİR BİLEŞEN ⚠️ ─────────────────────────────────┐
   │ ÖLÇÜLEN SORUN: /hesabim/yeni ve /hesabim/duzenle/{id}       │
   │ sayfalarında masaüstünde SOL MENÜ HİÇ ÇIKMIYORDU. Sayfa    │
   │ tek başına, panelin dışındaymış gibi açılıyordu.            │
   │                                                              │
   │ Sebep: kabuk /hesabim sayfasının İÇİNE yazılmıştı. O        │
   │ dosyanın dışındaki her rota kabuksuz kalıyordu. Yazar       │
   │ haber yazarken panelden çıkmış gibi oluyor, menüye dönmek   │
   │ için geri tuşuna basmak zorunda kalıyordu.                  │
   │                                                              │
   │ ⚠ YENİ HESAP SAYFASI EKLERKEN BU KABUK KULLANILACAK.       │
   │   Kendi başına bir `<div>` ile başlayan sayfa panelden     │
   │   kopuyor.                                                   │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type HesapBolum =
  | "profile" | "saved" | "likes" | "comments" | "settings"
  | "bildirimler" | "takip";

export interface Sekme {
  key: HesapBolum;
  label: string;
  icon: IconName;
  /** Menüde sağdaki sayı */
  sayi?: number;
  /** Mobil alt çubuktaki kısa ad (10px'e sığmalı) */
  kisa?: string;
}

/**
 * Sekme listesini kurar.
 *
 * ⚠ TEK YERDE. Hem yan menü, hem alt çubuk, hem profil
 *   kısayolları aynı listeden besleniyor; ikinci bir kopya
 *   tutulsaydı biri güncellenip diğeri unutulurdu.
 */
export function hesapSekmeleri(
  dict: Dictionary,
  sayac: { saved: number; likes: number; comments: number },
): { hesap: Sekme[]; tumu: Sekme[]; alt: Sekme[] } {
  /*
   * ⚠ ÖNCE "sun" (güneş/tema) İKONU KULLANILIYORDU.
   * Güneş simgesi tema değiştirme demek; ayarlar sekmesiyle
   * hiç ilgisi yoktu.
   */
  const hesap: Sekme[] = [
    { key: "profile", label: dict.profile.myProfile, icon: "user",
      kisa: dict.panel.tabProfile },
    { key: "saved", label: dict.auth.savedArticles, icon: "bookmark",
      sayi: sayac.saved, kisa: dict.panel.tabSaved },
    { key: "likes", label: dict.auth.likedArticles, icon: "heart",
      sayi: sayac.likes, kisa: dict.panel.tabLikes },
    { key: "comments", label: dict.auth.myComments, icon: "comment",
      sayi: sayac.comments },
    /* 30e: kişisel bildirimler ve takip */
    { key: "bildirimler", label: dict.bildirim.baslik, icon: "bell" },
    { key: "takip", label: dict.bildirim.takipEttiklerim, icon: "viewList" },
    { key: "settings", label: dict.profile.settings, icon: "settings",
      kisa: dict.panel.tabSettings },
  ];

  /* 36: sitede yalnız okur paneli (yazarlık bölümü yok; herkesin menüsü aynı) */

  /* ⚠ ALT ÇUBUKTA EN FAZLA DÖRT SEKME (390 px'te beşincisi sığmıyor) */
  /* ⚠ ANAHTARLA SEÇİLİYOR, SIRAYLA DEĞİL: listeye sekme eklenince alt çubuk kaymasın */
  const bul = (k: HesapBolum) => hesap.find((x) => x.key === k)!;
  const alt: Sekme[] = [bul("profile"), bul("saved"), bul("bildirimler"), bul("settings")];

  return { hesap, tumu: hesap, alt };
}

/** Panelin marka bloğu — logo varsa logo, yoksa site adı */
function Marka({
  logoLight, logoDark, siteAdi, yukseklik,
}: {
  logoLight: string | null; logoDark: string | null;
  siteAdi: string; yukseklik: number;
}) {
  /*
   * ⚠ İKİ GÖRSEL BASILIYOR, BİRİ CSS İLE GİZLENİYOR.
   * Sitenin başlığındaki ile birebir aynı yöntem
   * (`[data-logo-light]` / `[data-logo-dark]`, globals.css).
   * Tek görsel basıp `filter` ile çevirmek renkli logoyu
   * bozuyordu.
   */
  if (!logoLight && !logoDark) {
    return (
      <span className="kb-acc-marka-ad" style={{ fontSize: yukseklik > 24 ? 20 : 17 }}>
        {siteAdi}<i>.</i>
      </span>
    );
  }
  return (
    <span className="kb-acc-marka-logo" style={{ height: yukseklik }}>
      { }
      <img data-logo-light src={logoLight ?? logoDark!} alt={siteAdi}
        style={{ height: yukseklik, width: "auto" }} />
      { }
      <img data-logo-dark src={logoDark ?? logoLight!} alt={siteAdi}
        style={{ height: yukseklik, width: "auto" }} />
    </span>
  );
}

export default async function HesapKabugu({
  locale, dict, aktif, baslik, eylem, ustCubuk = true, dar = false, children,
}: {
  locale: Locale;
  dict: Dictionary;
  /** Yan menüde ve alt çubukta işaretlenecek bölüm */
  aktif: HesapBolum;
  /** Bölüm başlığı — verilmezse başlık bloğu hiç basılmıyor */
  baslik?: string;
  /** Başlığın sağındaki birincil eylem (düğme ya da düğme grubu) */
  eylem?: ReactNode;
  /**
   * Mobil cam üst çubuk basılsın mı.
   *
   * ⚠ EDİTÖR SAYFALARINDA `false`.
   * Haber yazarken ekranın tepesinde marka + avatar çubuğu,
   * hemen altında da editörün kendi yapışkan şeridi vardı:
   * iki çubuk üst üste, dar ekranda içeriğe 120 px kala
   * başlanıyordu. Editörde gezinme zaten alttaki yüzen
   * çubukta.
   */
  ustCubuk?: boolean;
  /**
   * 43: dar ve ortalı içerik (Ayarlar, Bildirimler, Takip) — başlık ve satır
   * listesi aynı eksende; geniş ekranda sağ tarafta boşluk kalmıyor (simetri).
   */
  dar?: boolean;
  children: ReactNode;
}) {
  const { profile, sayac, logoLight, logoDark, siteAdi } = await hesapVerisi();

  const { hesap, alt } = hesapSekmeleri(dict, sayac);

  const ad = profile?.display_name ?? profile?.username ?? "?";
  const basHarfler =
    ad.split(" ").filter(Boolean).slice(0, 2)
      .map((k: string) => k[0]!.toLocaleUpperCase("tr"))
      .join("") || "?";

  const avatarSrc = profile?.avatar_key
    ? assetUrl(String(profile.avatar_key))
    : (profile?.avatar_url ?? null);

  /*
   * ⚠ MENÜ BAĞLANTILARI MUTLAK.
   * Önce `?tab=...` (göreli) yazılıydı. /hesabim sayfasında
   * doğru çalışıyordu ama /hesabim/yeni sayfasında aynı adres
   * `/hesabim/yeni?tab=saved` oluyor ve hiçbir yere gitmiyordu.
   * Kabuk artık her sayfada olduğu için adres tam yazılıyor.
   */
  const kok = href(locale, "account");
  const sekmeYolu = (k: HesapBolum) => `${kok}?tab=${k}`;

  /* 44: sekme bağlantıları tıklanınca hemen etkin; içerik iskelete döner (HesapGecis) */
  const menuMaddesi = (s: Sekme) => (
    <SekmeBag key={s.key} k={s.key} href={sekmeYolu(s.key)} className="kb-acc-md">
      <Icon name={s.icon} size={18} strokeWidth={1.7} />
      <span className="kb-acc-md-ad">{s.label}</span>
      {s.sayi ? <span className="kb-acc-md-sayi">{s.sayi}</span> : null}
    </SekmeBag>
  );

  return (
    /*
     * ⚠ `kb-acc` EN DIŞTA.
     * Zemin ve arkadaki yumuşak lekeler `.kb-acc` üzerinden
     * geliyor; ekranın TAMAMINI kapsaması gerekiyor. İçeride
     * kalsaydı kenarlarda sitenin eski zemini görünürdü.
     */
    <HesapGecisSaglayici aktif={aktif}>
    <div className="kb-acc" data-ustcubuk={ustCubuk ? "1" : "0"}>
      {/*
        ── MOBİL ÜST ÇUBUK ──
        Site başlığı hesap ekranında basılmıyor (bkz.
        `[locale]/layout.tsx`). Mobilde markanın ve profilin
        kendi cam çubuğu var; masaüstünde gizli.
      */}
      {ustCubuk && (
      <div className="kb-acc-ustcubuk">
        <div>
          <Link href={href(locale, "home")} aria-label={dict.auth.backHome}
            style={{ display: "flex", alignItems: "center", minWidth: 0, textDecoration: "none", color: "inherit" }}>
            <Marka logoLight={logoLight} logoDark={logoDark} siteAdi={siteAdi} yukseklik={22} />
          </Link>
          <Link
            href={sekmeYolu("profile")}
            aria-label={dict.profile.myProfile}
            className="kb-acc-avatar"
            style={{ width: 36, height: 36, fontSize: 13, textDecoration: "none" }}
          >
            {avatarSrc
               
              ? <img src={avatarSrc} alt="" width={36} height={36}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              : basHarfler}
          </Link>
        </div>
      </div>
      )}

      <div className="kb-acc-duzen">
        {/* ── YAN MENÜ ── */}
        <aside className="kb-acc-yan">
          <div className="kb-acc-marka">
            <Link href={href(locale, "home")} aria-label={dict.auth.backHome}
              style={{ display: "flex", alignItems: "center", minWidth: 0, textDecoration: "none", color: "inherit" }}>
              <Marka logoLight={logoLight} logoDark={logoDark} siteAdi={siteAdi} yukseklik={26} />
            </Link>
            <Link
              href={href(locale, "home")}
              className="kb-acc-ev"
              aria-label={dict.auth.backHome}
              title={dict.auth.backHome}
            >
              <Icon name="home" size={16} strokeWidth={1.8} />
            </Link>
          </div>

          {/*
            ⚠ MENÜ KENDİ İÇİNDE KAYIYOR, KART DEĞİL.
            Yan menü artık ekran yüksekliğine sabit; çok sekmeli
            bir hesapta liste taşarsa ÇIKIŞ düğmesi görünmez
            olurdu. Kaydırma orta bölümde, marka ve çıkış sabit.
          */}
          <div className="kb-acc-yan-orta" data-hide-sb>
            <Link href={sekmeYolu("profile")} className="kb-acc-kisi">
              <span className="kb-acc-avatar">
                {avatarSrc
                   
                  ? <img src={avatarSrc} alt="" width={42} height={42}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : basHarfler}
              </span>
              <span className="kb-acc-kisi-yazi">
                <span className="kb-acc-kisi-ad">{ad}</span>
                {/* 44: rol ("Okuyucu") ve il yazılmıyor — @kullanıcı adı */}
                {profile?.username ? <span className="kb-acc-kisi-alt">@{profile.username}</span> : null}
              </span>
            </Link>

            <div className="kb-acc-bolum">{dict.panel.account}</div>
            {hesap.map(menuMaddesi)}
          </div>

          <div className="kb-acc-yan-dip">
            <div className="kb-acc-ayrac" />

            {/* 30k: sitede yazar/personel bağlantısı yok — panel kendi adresinde (yazar hareketi yalnız panelde) */}

            {/*
              ⚠ ÇIKIŞ DÜĞMESİ MENÜ MADDESİ GİBİ GÖRÜNÜYOR.
              Tasarımda ayrı bir gri hap değil, kırmızı yazılı bir
              satır.
            */}
            <LogoutButton
              label={dict.nav.logout}
              homeHref={href(locale, "home")}
              className="kb-acc-md"
              tehlike
              ikon={<Icon name="logout" size={18} strokeWidth={1.7} />}
            />
          </div>
        </aside>

        <div className={dar ? "kb-acc-icerik kb-acc-icerik--dar" : "kb-acc-icerik"}>
          {/*
            ── BÖLÜM BAŞLIĞI ──
            Sayfa içinde nerede olunduğunu söyleyen tek işaret;
            mobilde yan menü olmadığı için şart.
          */}
          {/* 50: başlık sekme geçişini izliyor (tıklanan sekmenin adı hemen) */}
          {baslik && (
            <HesapBaslik
              baslik={baslik}
              etiketler={Object.fromEntries(hesap.map((s) => [s.key, s.label]))}
              eylem={eylem}
            />
          )}
          <HesapIcerik>{children}</HesapIcerik>
        </div>
      </div>

      {/*
        ── MOBİL ALT ÇUBUK ──
        Yüzen cam hap + ayrı yuvarlak eylem düğmesi.
        Masaüstünde CSS ile gizli.

        ⚠ SİTENİN KENDİ ALT ÇUBUĞU BURADA YOK (bkz. layout.tsx);
          ikisi üst üste binmiyor.
      */}
      <div className="kb-acc-altcubuk">
        <nav aria-label={dict.nav.menu}>
          {alt.map((s) => (
            <SekmeBag key={s.key} k={s.key} href={sekmeYolu(s.key)}>
              <Icon name={s.icon} size={20} strokeWidth={1.7} />
              <span>{s.kisa ?? s.label}</span>
            </SekmeBag>
          ))}
        </nav>
      </div>
    </div>
    </HesapGecisSaglayici>
  );
}
