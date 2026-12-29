import "server-only";
import { cache } from "react";
import { createAuthedClient } from "@/lib/supabase/server";
import { getSiteSettings } from "@/lib/settings";
import { assetUrl } from "@/lib/media";

/* ══════════════════════════════════════════════════════════════
   HESAP PANELİ ORTAK VERİSİ

   Yan menü her sayfada aynı şeyleri gösteriyor: kullanıcı,
   rozetlerdeki sayılar, marka logosu. Bunlar panelin BÜTÜN
   sayfalarında lazım — /hesabim, /hesabim/yeni, /hesabim/duzenle,
   /hesabim/istatistik.

   ┌─ `cache()` NEDEN GEREKLİ ⚠️ ────────────────────────────────┐
   │ Kabuk bu veriyi kendisi çekiyor ki her sayfa ayrı ayrı     │
   │ uğraşmasın. Ama /hesabim sayfası profili İÇERİK için de    │
   │ okuyor; sarmalamadan iki ayrı sorgu gider.                 │
   │                                                              │
   │ `cache()` tek render turu boyunca sonucu saklıyor: ikinci  │
   │ çağrı veritabanına hiç gitmiyor.                            │
   │                                                              │
   │ ⚠ Turlar arasında TAŞINMIYOR. Bu bir önbellek değil,       │
   │   aynı istek içinde tekrarı önleme. Sayfalar zaten         │
   │   `force-dynamic`; kullanıcı eski veri görmüyor.           │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export interface HesapProfil {
  id: string;
  display_name: string | null;
  username: string | null;
  role: string | null;
  city_name: string | null;
  avatar_key: string | null;
  avatar_url: string | null;
  cover_key: string | null;
  email: string | null;
  email_verified_at: string | null;
  username_changed_at: string | null;
  first_name: string | null;
  last_name: string | null;
  city_slug: string | null;
  created_at: string;
  onboarded_at: string | null;
  [k: string]: unknown;
}

export interface HesapVeri {
  profile: HesapProfil | null;
  hata: string | null;
  sayac: { saved: number; likes: number; comments: number };
  logoLight: string | null;
  logoDark: string | null;
  siteAdi: string;
}

export const hesapVerisi = cache(async (): Promise<HesapVeri> => {
  const sb = await createAuthedClient();

  const [{ data: profile, error }, ayar] = await Promise.all([
    sb.from("my_profile").select("*").maybeSingle(),
    getSiteSettings(),
  ]);


  /*
   * ⚠ SAYILAR `head: true` İLE OKUNUYOR.
   * Satırların kendisi gerekmiyor; yalnızca `Content-Range`
   * başlığındaki toplam. 50 satır taşımak yerine tek sayı.
   */
  /* 30k: yazarın haber sayısı sitede okunmuyor (yazar hareketi yalnız panelde) */
  const [kayit, begeni, yorum] = await Promise.all([
    sb.from("saved_articles").select("article_id", { count: "exact", head: true }),
    sb.from("article_likes").select("article_id", { count: "exact", head: true }),
    sb.from("my_comments").select("id", { count: "exact", head: true }),
  ]);

  return {
    profile: (profile ?? null) as HesapProfil | null,
    hata: error?.message ?? null,
    sayac: {
      saved: kayit.count ?? 0,
      likes: begeni.count ?? 0,
      comments: yorum.count ?? 0,
    },
    /*
     * ⚠ LOGO PANELDEN GELİYOR, KODDA YAZILI DEĞİL.
     * Panelin yan menüsünde "Kuzeybatı Haber." diye bir YAZI
     * vardı; yönetici logoyu değiştirince panel eski markayla
     * kalıyordu. Artık sitenin başlığındaki iki logo (açık/koyu)
     * burada da kullanılıyor.
     */
    logoLight: assetUrl(ayar.logo_light_key),
    logoDark: assetUrl(ayar.logo_dark_key),
    siteAdi: ayar.site_name ?? "",
  };
});
