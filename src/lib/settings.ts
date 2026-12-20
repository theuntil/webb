import "server-only";
import { cache } from "react";
import { createPublicClient } from "./supabase/server";
import type { SiteSettings, NavItem } from "./types";
import { TEMEL_DIL, type Locale } from "@/i18n/config";
import { tarihTercihiAyarla } from "@/lib/format";

/** Ayar okunamazsa site çökmesin diye güvenli varsayılanlar */
const FALLBACK: SiteSettings = {
  /* yama 313: marka yok — site adı panelden (Ayarlar › Genel ya da kurulum sihirbazı) */
  site_name: "",
  site_tagline: null,
  logo_light_key: null,
  logo_dark_key: null,
  favicon_key: null,
  favicon_dark_key: null,
  app_store_url: null,
  /* Uygulama tanıtım kartı — Reels akışında her üç haberde bir */
  app_gallery_url: null,
  app_gallery_badge_key: null,
  app_icon_key: null,
  app_promo_key: null,
  /* Görsel yüklenmeden açılırsa blok yarım görünür */
  app_promo_site_enabled: false,
  app_promo_title: null,
  app_name: null,
  app_tagline: null,
  app_screenshots: [] as string[],
  app_promo_enabled: true,
  /* Ayar okunamazsa davet çıkmasın */
  push_acik: false,
  push_davet_acik: true,
  push_davet_ilk_sn: 8,
  push_davet_tekrar_sn: 20,
  push_davet_bekleme_gun: 3,
  push_davet_en_cok: 3,
  push_davet_yer: "hepsi",
  push_davet_mobil: true,
  push_davet_masaustu: true,
  company_name: null,
  company_legal_name: null,
  company_owner: null,
  company_tax_office: null,
  company_tax_no: null,
  company_trade_no: null,
  company_story: null,
  imtiyaz_sahibi: null,
  genel_yayin_yonetmeni: null,
  sorumlu_yazi_isleri: null,
  yayin_turu: null,
  hosting_saglayici: null,
  yazilim_altyapisi: null,
  reklam_email: null,
  tekzip_email: null,
  sosyal_instagram: null,
  sosyal_facebook: null,
  sosyal_x: null,
  sosyal_youtube: null,
  sosyal_linkedin: null,
  sosyal_tiktok: null,
  sosyal_whatsapp: null,
  sosyal_telegram: null,
  app_stats: [] as { ust: string; orta: string; alt: string }[],
  play_store_url: null,
  app_store_badge_key: null,
  play_store_badge_key: null,
  placeholder_key: null,
  placeholder_dark_key: null,
  og_image_key: null,
  maintenance_mode: false,
  maintenance_title: "Kısa bir ara",
  maintenance_message: "Siteyi güncelliyoruz. Birazdan buradayız.",
  maintenance_until: null,
  maintenance_bypass_staff: true,
  default_locale: TEMEL_DIL,
  /* yama 314: hazır dil yok — yalnız temel dil (diller panelden eklenir) */
  enabled_locales: [TEMEL_DIL],
  header_sticky: true,
  header_progress_bar: true,
  ticker_enabled: true,
  ticker_speed_sec: 50,
  son_dakika_enabled: true,
  son_dakika_hiz_sn: 7,
  ticker_symbols: [],
  city_strip_enabled: true,
  city_strip_slugs: [],
  comments_enabled: true,
  /*
   * ⚠ ARTIK VARSAYILAN KAPALI.
   * Yorumlar anında yayımlanıyor; sakıncalı olanları filtre
   * ayıklıyor. Açık bırakılırsa filtre hiç devreye girmez.
   */
  comments_require_approval: false,
  comment_filter_enabled: true,
  comments_min_len: 2,
  comments_max_len: 2000,
  likes_enabled: true,
  views_enabled: true,
  ai_summary_enabled: true,
  tts_enabled: true,
  weather_enabled: true,
  pharmacy_enabled: true,
  scores_enabled: true,
  traffic_enabled: true,
  earthquake_enabled: false,
  /* Yeni hizmet — mevcut siteleri değiştirmemek için kapalı başlıyor */
  onthisday_enabled: false,
  yonetici_ad: null,
  yonetici_unvan: null,
  yonetici_slug: null,
  yonetici_foto_key: null,
  yonetici_kapak_key: null,
  yonetici_ozet: null,
  yonetici_biyografi: null,
  yonetici_linkedin: null,
  yonetici_x: null,
  yonetici_instagram: null,
  yonetici_email: null,
  yonetici_dogum_tarihi: null,
  yonetici_dogum_yeri: null,
  yonetici_facebook: null,
  yonetici_youtube: null,
  yonetici_tiktok: null,
  yonetici_web: null,
  yonetici_kart_acik: false,
  yonetici_sayfa_acik: false,
  prayer_enabled: true,
  markets_enabled: true,
  ads_enabled: false,
  /* Görsel ve metin girilmeden açılırsa sayfa yarım görünür */
  ads_page_enabled: false,
  /* Varsayılan açık: reklam eklendiği anda görünsün */
  ads_rail_enabled: true,
  ads_banner_enabled: true,
  /*
   * Reklam başına 5,5 saniye — ayar okunamazsa bu değere düşülüyor.
   * Eski sabit kodlanmış değerle aynı; yedek yol davranışı
   * değiştirmesin.
   */
  ads_rail_speed_sec: 5.5,
  ads_rail_siralama: "sira",
  ads_page_title: null,
  ads_page_intro: null,
  ads_shot_1_key: null,
  ads_shot_2_key: null,
  ads_shot_3_key: null,
  registration_enabled: true,
  registration_message: null,
  home_hero_count: 5,
  home_mostread_count: 5,
  home_featured_count: 13,
  home_video_count: 10,
  home_block_count: 8,
  home_category_slugs: [],
  home_city_slugs: [],
  home_category_count: 8,
  home_feed_count: 12,
  social_links: {},
  seo_title_suffix: "",
  seo_description: null,
  analytics_id: null,
  contact_email: null,
  contact_phone: null,
  contact_address: null,
  /* yama 312: varsayılanlar bugünkü davranışla aynı */
  saves_enabled: true,
  login_enabled: true,
  saat_dilimi: "Europe/Istanbul",
  tarih_bicimi: "uzun",
  saat_bicimi: 24,
  telif_metni: null,
  gsc_dogrulama: null,
  meta_pixel_id: null,
  arama_indeksleme: true,
  site_haritasi: true,
  baslik_yazi_tipi: null,
  govde_yazi_tipi: null,
  vurgu_rengi: null,
  vurgu_rengi_koyu: null,
  baglanti_rengi: null,
  son_dakika_rengi: null,
  giris_deneme_siniri: 5,
  giris_eposta: true,
  giris_google: true,
  giris_apple: true,
  giris_sihirli: true,
  eposta_dogrulama: false,
  hesap_silme_acik: true,
  misafir_yorum: false,
  yorum_yanit: true,
  yorum_begeni: true,
  takip_acik: true,
  paylasim_acik: true,
  sikayet_acik: true,
  etkilesim_uyelik: true,
  bakim_eposta_goster: false,
};

/**
 * `cache()` aynı istek içinde tekrar sorgu atılmasını engeller;
 * layout, sayfa ve metadata üçü de çağırsa DB'ye tek gidiş olur.
 */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  try {
    const sb = createPublicClient();
    const { data, error } = await sb
      .from("public_site_settings")
      .select("*")
      .single();
    if (error || !data) return FALLBACK;
    const ayar = { ...FALLBACK, ...(data as Partial<SiteSettings>) };
    /* yama 312: tarih biçimleri ayarı okuyan her sayfada hazır olsun */
    tarihTercihiAyarla(ayar);
    return { ...ayar, enabled_locales: siteDilleri(ayar.enabled_locales) };
  } catch {
    // Ayar okunamıyorsa site yine de açılmalı — bakım moduna
    // düşmek burada yanlış olur, asıl arıza DB bağlantısıdır.
    return FALLBACK;
  }
});

/*
 * ┌─ DİL LİSTESİ VERİTABANINDA (yama 314) ─────────────────────────┐
 * │ `enabled_locales` artık `diller` tablosundan türüyor (yayındaki  │
 * │ diller; veritabanı tetikleyicisi yazıyor) — sitenin dil kaydıyla │
 * │ aynı liste. Burada yalnız biçim denetleniyor; panelin sırası     │
 * │ korunuyor. Hiçbiri kalmazsa temel dil.                            │
 * └──────────────────────────────────────────────────────────────────┘
 */
function siteDilleri(ham: unknown): Locale[] {
  const liste = Array.isArray(ham)
    ? ham.filter((d): d is Locale => typeof d === "string" && /^[a-z]{2,3}$/.test(d))
    : [];
  const tekil = Array.from(new Set(liste));
  return tekil.length > 0 ? tekil : FALLBACK.enabled_locales;
}

/* ══════════════════════════════════════════════════════════════
   UYGULAMA SÖZLEŞMESİ

   ┌─ NEDEN AYRI BİR OKUMA ⚠️ ──────────────────────────────────┐
   │ `public_site_settings` ham sütunları veriyor; her istemci  │
   │ onlara kendi sınırlarını ve varsayılanlarını uyguluyordu.  │
   │ Ölçüldü: şerit hızına mobilde 0.4–20 sınırı vardı, webde   │
   │ hiç yoktu. Aynı ayar iki yerde farklı davranıyordu.        │
   │                                                              │
   │ `uygulama_sozlesme(platform)` sınırı, mirası ve            │
   │ varsayılanı veritabanında çözüyor. İstemci yalnızca        │
   │ sonucu okuyor — ve dört istemci aynı sonucu okuyor.        │
   └──────────────────────────────────────────────────────────────┘

   ┌─ İKİSİ BİRDEN ALINIYOR ⚠️ ─────────────────────────────────┐
   │ "Web" ile "webin mobil hâli" aynı sunucu isteğinde         │
   │ ayrılamıyor: sayfa önbelleğe girebiliyor ve aynı HTML iki  │
   │ cihaza da gidiyor. Kullanıcı ajanına göre dallanmak,       │
   │ önbelleği ikiye bölmek ya da yanlış sürümü sunmak demekti. │
   │                                                              │
   │ Bu yüzden İKİSİ de sayfaya gömülüyor; hangisinin geçerli   │
   │ olduğuna tarayıcı, boyanmadan önce karar veriyor           │
   │ (`<html data-platform>`). Böylece ne önbellek bozuluyor    │
   │ ne de ekranda bir an yanlış değer görünüyor.               │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type Sozlesme = {
  platform: string;
  ozellik: {
    yorum: boolean; begeni: boolean; kaydet: boolean;
    giris: boolean; kayit: boolean; ozet: boolean; seslendirme: boolean;
    /* yama 312 (uygulama_sozlesme de taşıyor) */
    takip?: boolean; paylas?: boolean; sikayet?: boolean; yanit?: boolean;
    giris_eposta?: boolean; giris_google?: boolean; giris_apple?: boolean;
    hesap_silme?: boolean;
  };
  yorum: {
    onay_gerekli: boolean; en_az: number; en_cok: number;
    saatlik: number; suzgec: boolean;
  };
  reklam: { acik: boolean; serit: boolean; bant: boolean; hiz_sn: number; sira: string };
  sondakika: { acik: boolean; hiz_sn: number };
  dil: { varsayilan: string; acik: string[] };
  surum: {
    min: string | null; bakim: boolean; bakim_mesaj: string | null;
    app_store: string | null; play_store: string | null;
  };
};

/** Sözleşme okunamazsa site yine açılmalı — ayarlardan türetilen güvenli hâl */
function sozlesmeYedek(s: SiteSettings, platform: string): Sozlesme {
  const sayi = (v: unknown, alt: number, ust: number, vars: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(ust, Math.max(alt, n)) : vars;
  };
  return {
    platform,
    ozellik: {
      yorum: s.comments_enabled !== false,
      begeni: s.likes_enabled !== false,
      kaydet: s.saves_enabled !== false,
      giris: s.login_enabled !== false,
      takip: s.takip_acik !== false,
      paylas: true,   // 35: paylaşım hep açık
      sikayet: s.sikayet_acik !== false,
      yanit: s.yorum_yanit !== false,
      giris_eposta: s.giris_eposta !== false,
      giris_google: s.giris_google !== false,
      giris_apple: s.giris_apple !== false,
      hesap_silme: s.hesap_silme_acik !== false,
      kayit: s.registration_enabled !== false,
      ozet: s.ai_summary_enabled !== false,
      seslendirme: s.tts_enabled !== false,
    },
    yorum: {
      onay_gerekli: s.comments_require_approval === true,
      en_az: s.comments_min_len ?? 2,
      en_cok: s.comments_max_len ?? 1000,
      saatlik: 10,
      suzgec: s.comment_filter_enabled !== false,
    },
    reklam: {
      acik: s.ads_enabled !== false,
      serit: s.ads_rail_enabled !== false,
      bant: s.ads_banner_enabled !== false,
      hiz_sn: sayi(s.ads_rail_speed_sec, 0.4, 20, 5.5),
      sira: s.ads_rail_siralama ?? "sira",
    },
    sondakika: {
      acik: s.son_dakika_enabled !== false,
      hiz_sn: sayi(s.son_dakika_hiz_sn, 1.5, 30, 18),
    },
    dil: { varsayilan: s.default_locale ?? TEMEL_DIL, acik: s.enabled_locales ?? [TEMEL_DIL] },
    /*
     * ⚠ SÜRÜM ALANLARI WEB TİPİNDE YOK — ve olmamalı.
     *   `app_min_surum`, `app_bakim` yalnızca uygulamayı
     *   ilgilendiriyor; web tipine eklemek, webde hiç
     *   kullanılmayacak üç alan taşımak olurdu. Yedek hâlde
     *   boş bırakılıyorlar; gerçek değerler zaten sözleşmeden
     *   geliyor ve yedeğe yalnızca veritabanı okunamadığında
     *   düşülüyor.
     */
    surum: {
      min: null,
      bakim: false,
      bakim_mesaj: null,
      app_store: s.app_store_url ?? null,
      play_store: s.play_store_url ?? null,
    },
  };
}

/*
 * ┌─ yama 287: WEB PUSH AÇIK ANAHTARI PANELDE ⚠️ ─────────────────┐
 * │ Bot, panelde (Sağlayıcılar › Altyapı › Web Push) açık olan     │
 * │ çiftin özel anahtarıyla imzalıyor. Site ortamdaki eski açık    │
 * │ anahtarla abone etmeye devam etseydi yeni abonelikler hiç      │
 * │ bildirim almazdı. Satır kapalı ya da eksikse null döner ve     │
 * │ site ortam değişkenine (VAPID_PUBLIC_KEY) düşer.                │
 * └──────────────────────────────────────────────────────────────────┘
 * Açık anahtar gizli değil (tarayıcıya zaten gidiyor); anon okuyabilir.
 */
export const getVapidAcikAnahtar = cache(async (): Promise<string | null> => {
  try {
    const sb = createPublicClient();
    const { data, error } = await sb.rpc("push_vapid_acik_anahtar");
    if (error || typeof data !== "string") return null;
    return /^B[A-Za-z0-9_-]{86}$/.test(data) ? data : null;
  } catch {
    /* eski veritabanı (yama 287 yok) ya da bağlantı hatası: ortam */
    return null;
  }
});

export const getSozlesmeler = cache(async (): Promise<Record<"web" | "webmobil", Sozlesme>> => {
  const ayar = await getSiteSettings();
  try {
    const sb = createPublicClient();
    const [w, m] = await Promise.all([
      sb.rpc("uygulama_sozlesme", { p_platform: "web" }),
      sb.rpc("uygulama_sozlesme", { p_platform: "webmobil" }),
    ]);
    /*
     * ⚠ BOŞ NESNE DE BAŞARISIZLIK SAYILIYOR.
     *   `site_settings` hiç satır içermezse fonksiyon `{}`
     *   döndürüyor; onu sözleşme sanıp her alanı `undefined`
     *   okumak, reklam hızını NaN yapardı.
     */
    const gecerli = (d: unknown) =>
      d && typeof d === "object" && "ozellik" in (d as object);
    return {
      web: gecerli(w.data) ? (w.data as Sozlesme) : sozlesmeYedek(ayar, "web"),
      webmobil: gecerli(m.data) ? (m.data as Sozlesme) : sozlesmeYedek(ayar, "webmobil"),
    };
  } catch {
    return { web: sozlesmeYedek(ayar, "web"), webmobil: sozlesmeYedek(ayar, "webmobil") };
  }
});

/** yama 312: altbilgide bağlantısı istenen politikalar ve yeni sürüm duyuruları */
export type AltbilgiPolitikasi = { slug: string; title: Record<string, string> | null; version: number; duyuru: boolean };
export const getPolitikaAltbilgi = cache(async (): Promise<AltbilgiPolitikasi[]> => {
  try {
    const { data } = await createPublicClient().rpc("politika_altbilgi");
    return ((data as AltbilgiPolitikasi[] | null) ?? []).filter((x) => typeof x?.slug === "string");
  } catch {
    return [];
  }
});

export const getNav = cache(async (): Promise<NavItem[]> => {
  try {
    const sb = createPublicClient();
    const { data } = await sb.from("public_nav").select("*");
    return (data as NavItem[]) ?? [];
  } catch {
    return [];
  }
});

export function navByLocation(items: NavItem[], loc: NavItem["location"]) {
  return items
    .filter((i) => i.location === loc && !i.parent_id)
    .sort((a, b) => a.sort_order - b.sort_order);
}
