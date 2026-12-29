import type { Locale } from "@/i18n/config";

/**
 * articles.body içindeki blok. Bot paragraph/heading/media yazar; panel (58) biçimli paragraf, alıntı, liste,
 * metin içi görsel, haber kartı ve ayırıcı da yazar (lib/haber-govde.ts). Okuma her zaman `govdeOku` ile.
 */
export type BodyBlock = import("./haber-govde").GovdeBlok | { type: "media"; mediaKey: string };

/** public_articles görünümünün bire bir karşılığı */
export interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body: BodyBlock[] | null;
  byline: string | null;
  son_dakika: boolean;
  published_at: string;
  edited_at: string | null;
  tags: string[] | null;
  /** Gövdeden hesaplanmış okuma süresi (dakika) — DB'den gelir */
  reading_minutes: number | null;
  /** Haberin bağlı olduğu tüm kategori slug'ları (konu + kapsam) */
  category_slugs: string[] | null;
  has_video: boolean | null;
  seo_title: string | null;
  seo_description: string | null;
  category_id: string | null;
  city_id: string | null;
  source_id: string | null;
  cover_media_id: string | null;
  cover_url?: string | null;
  category_slug: string | null;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
  category_kind: "topic" | "scope" | null;
  city_slug: string | null;
  city_name: string | null;
  plate_code: number | null;
  region: string | null;
  is_domestic: boolean | null;
  source_name: string | null;
  source_logo: string | null;
  /**
   * Yazarın kimliği.
   *
   * `public_articles` görünümü zaten veriyordu ama tipte
   * yoktu; haberin yazarının kendi yorumlarını yönetebilmesi
   * için gerekiyor (bkz. yama 194).
   */
  author_id?: string | null;
  /** Künye bağlantısı için — yazarın kullanıcı adı */
  author_username?: string | null;
  /**
   * Haber yoruma açık mı (yama 276 · bölüm 13). Eski veritabanında
   * gelmez → açık sayılır. Kapı sunucuda (`post_comment`).
   */
  yorum_acik?: boolean | null;
  /** Künye satırında kaynak logosu yerine kullanılıyor */
  author_avatar?: string | null;
  author_name?: string | null;
  /** Künye bağlantısı için — kaynağın adresi */
  source_slug?: string | null;
  /**
   * 43: künyedeki yuvarlak görsel (haberin sahibi) — veri katmanında çözülür
   * (`queries.ts › imzaEkle`): yazarın fotoğrafı, ajansın logosu (paneldeki
   * hazır AA/İHA logoları dahil) ya da kurumun (kendi haber merkezi) logosu.
   */
  imza?: ImzaGorseli | null;
  /** AI değerlendirmesi: true/false/null (null = işlenmemiş) */
  cocuk_guvenli?: boolean | null;
  /**
   * Sosyal medya gömüleri (yama 276 · bölüm 38) — HAM değer; çizmeden
   * önce `gomuleriOku` ile süzülüyor. Eski veritabanında gelmez.
   */
  gomuler?: unknown;
}

/** Künye görseli: açık ve koyu zemin için; `foto` yazar fotoğrafı (kırpılır), değilse logo (sığdırılır) */
export interface ImzaGorseli {
  acik: string;
  koyu: string;
  foto: boolean;
}

/** public_media görünümü */
export interface MediaRow {
  id: string;
  article_id: string;
  type: "image" | "video";
  sort_order: number;
  storage_key: string | null;
  poster_key: string | null;
  variants: Record<string, unknown>;
  width: number | null;
  height: number | null;
  blurhash: string | null;
  dominant_color: string | null;
  duration_sec: number | null;
  caption: string | null;
  credit: string | null;
}

export interface ArticleAi {
  article_id: string;
  ozet: string | null;
  onem_puani: number | null;
  /** null = henüz değerlendirilmedi (üç durumlu, bilinçli) */
  cocuk_guvenli: boolean | null;
  /*
   * yama 277: aşağıdakiler okura KAPALI (yalnız panel ve servis
   * okuyor). Site bunları hiç çekmiyor; alanlar isteğe bağlı.
   */
  instagram?: string | null;
  onem_gerekce?: string | null;
  guvenlik_sebepleri?: string[] | null;
}

export interface Translation {
  article_id: string;
  locale: string;
  baslik: string | null;
  ozet: string | null;
  icerik: string | null;
  slug: string | null;
  status: "ok" | "failed" | "skipped";
}

export interface ArticleStats {
  article_id: string;
  /**
   * ⚠ OKURA HER ZAMAN `null` (yama 276 · bölüm 14): okunma sayısı açık
   *   uçlardan çıkmıyor. Yazar kendi sayısını `my_article_detail`ten alır.
   */
  view_count: number | null;
  like_count: number;
  comment_count: number;
  views_24h: number | null;
}

/** Sayfada kullanılan birleşik biçim */
export interface Article extends ArticleRow {
  media: MediaRow[];
  cover: MediaRow | null;
  ai: ArticleAi | null;
  stats: ArticleStats | null;
  /** Gösterilen dil; çeviri yoksa "tr"ye düşer */
  shownLocale: Locale;
  /** İstenen dilde çeviri var mıydı? */
  translated: boolean;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  short_name: string | null;
  kind: "topic" | "scope";
  color: string;
  text_color: string;
  icon: string | null;
  /**
   * Kategori kapağı — R2 anahtarı, `library/...` biçiminde.
   *
   * ⚠ TAM ADRES DEĞİL. CDN kökü ile birleştirilmeli:
   *   `${publicConfig().cdnBase}/${cover_key}`
   * Medya tablosundaki `storage_key` gibi varyantı YOK; dosyanın
   * kendisi. Kapak medya kitaplığından seçiliyor ve kitaplık
   * varyant üretmiyor (bkz. `MediaLibrary.tsx` başlığı).
   */
  cover_key: string | null;
  description: string | null;
  sort_order: number;
  show_in_menu: boolean;
  show_in_home: boolean;
}

export interface CityRow {
  id: string;
  slug: string;
  name: string;
  plate_code: number | null;
  region: string | null;
  is_domestic: boolean;
  country_code: string;
  latitude: number | null;
  longitude: number | null;
  /** 30r: ilin/ülkenin konum adresi (turkiye/bursa); şehir bağlantıları konum sayfasına gider */
  konum_yol?: string | null;
}

export interface NavItem {
  id: string;
  location: "header" | "footer" | "mobile" | "drawer" | "services";
  parent_id: string | null;
  kind: "home" | "category" | "city" | "page" | "url" | "video" | "search";
  label: Partial<Record<Locale, string>>;
  target_slug: string | null;
  url: string | null;
  icon: string | null;
  category_color: string | null;
  sort_order: number;
  open_new_tab: boolean;
  /** 30r: "city" öğesinin konum adresi (turkiye/bursa) */
  city_konum_yol?: string | null;
}

export interface SiteSettings {
  site_name: string;
  site_tagline: string | null;
  logo_light_key: string | null;
  logo_dark_key: string | null;
  favicon_key: string | null;
  /** Koyu tema faviconu — boşsa `favicon_key` kullanılır */
  favicon_dark_key: string | null;
  /** Uygulama mağazası adresleri — boşsa düğme gösterilmiyor */
  app_store_url: string | null;
  /* ---- Uygulama tanıtımı (Reels akışındaki kart) ---- */
  app_gallery_url: string | null;
  app_gallery_badge_key: string | null;
  app_icon_key: string | null;
  /* ---- Tanıtım şeridi (ana sayfa / haber / hakkımızda) ---- */
  app_promo_key: string | null;
  /* Site genelindeki tanıtım bloğu — reels kartından bağımsız */
  app_promo_site_enabled: boolean;
  app_promo_title: string | null;
  app_name: string | null;
  app_tagline: string | null;
  /** Sıralı ekran görüntüsü anahtarları */
  app_screenshots: string[];
  app_promo_enabled: boolean;
  /**
   * Panelde "Bildirimler" ana anahtarı (yama 276 · bölüm 31).
   * Kapalıyken site bildirim daveti göstermiyor: gönderim yokken
   * izin istemek, okura boş söz vermek olurdu.
   */
  push_acik?: boolean;
  /*
   * Bildirim daveti panelden (yama 276 · bölüm 35). Görünüm eski
   * kurulumda bu alanları taşımıyorsa varsayılanlar geçerli.
   */
  push_davet_acik?: boolean;
  push_davet_ilk_sn?: number;
  push_davet_tekrar_sn?: number;
  push_davet_bekleme_gun?: number;
  push_davet_en_cok?: number;
  push_davet_yer?: "hepsi" | "haber";
  push_davet_mobil?: boolean;
  push_davet_masaustu?: boolean;

  /* ---- Kurumsal bilgiler (Hakkımızda · Künye) ---- */
  company_name: string | null;
  company_legal_name: string | null;
  company_owner: string | null;
  company_tax_office: string | null;
  company_tax_no: string | null;
  company_trade_no: string | null;
  company_story: string | null;
  imtiyaz_sahibi: string | null;
  genel_yayin_yonetmeni: string | null;
  sorumlu_yazi_isleri: string | null;
  yayin_turu: string | null;
  hosting_saglayici: string | null;
  yazilim_altyapisi: string | null;
  /* ---- İletişim ve sosyal hesaplar (panelden) ---- */
  reklam_email: string | null;
  tekzip_email: string | null;
  sosyal_instagram: string | null;
  sosyal_facebook: string | null;
  sosyal_x: string | null;
  sosyal_youtube: string | null;
  sosyal_linkedin: string | null;
  sosyal_tiktok: string | null;
  sosyal_whatsapp: string | null;
  sosyal_telegram: string | null;
  /** App Store tarzı istatistik şeridi */
  app_stats: { ust: string; orta: string; alt: string }[];
  play_store_url: string | null;
  /** Mağaza rozet görselleri — boşsa gömülü çizim kullanılır */
  app_store_badge_key: string | null;
  play_store_badge_key: string | null;
  /** Görseli olmayan yerlerde kullanılan varsayılan görsel */
  placeholder_key: string | null;
  placeholder_dark_key: string | null;
  og_image_key: string | null;
  maintenance_mode: boolean;
  maintenance_title: string;
  maintenance_message: string;
  maintenance_until: string | null;
  /**
   * Personel bakım ekranını görmez, gerçek siteyi görür.
   * Düzeltmeyi yayına almadan önce doğrulayabilsin diye.
   */
  maintenance_bypass_staff: boolean;
  default_locale: Locale;
  enabled_locales: Locale[];
  header_sticky: boolean;
  header_progress_bar: boolean;
  ticker_enabled: boolean;
  ticker_speed_sec: number;
  /**
   * Başlıktaki son dakika şeridi açık mı (yama 175).
   * Kapalıyken piyasa şeridi tek başına kalır, dönüşüm olmaz.
   */
  son_dakika_enabled: boolean;
  /**
   * Bir haberin ekranda kalma süresi (saniye).
   *
   * ⚠ PİYASA ŞERİDİNDEN AYRI. Başlıklar sembollerden uzun
   * olduğu için aynı hız ikisine birden uymuyordu.
   * Veritabanında 1,5-30 aralığına kısıtlı.
   */
  son_dakika_hiz_sn: number;
  ticker_symbols: TickerSymbol[];
  city_strip_enabled: boolean;
  city_strip_slugs: string[];
  comments_enabled: boolean;
  comments_require_approval: boolean;
  comment_filter_enabled: boolean;
  comments_min_len: number;
  comments_max_len: number;
  likes_enabled: boolean;
  views_enabled: boolean;
  ai_summary_enabled: boolean;
  tts_enabled: boolean;
  weather_enabled: boolean;
  /* ---- Hizmet görünürlüğü (panelden) ---- */
  pharmacy_enabled: boolean;
  scores_enabled: boolean;
  traffic_enabled: boolean;
  earthquake_enabled: boolean;
  /* Wikimedia 'tarihte bugün' hizmeti */
  onthisday_enabled: boolean;
  /** 36: yerleşik servislerin görüneceği yerler (ana_sayfa, haber); yazılmayan yer açık */
  hizmet_gorunum?: Record<string, Record<string, boolean>> | null;
  /** 36: yerleşik servis ayarları (lib/hizmet-ayar.ts okur; ham değer) */
  hizmet_ayar?: unknown;
  /* ---- Yönetici tanıtımı (panelden) ---- */
  yonetici_ad: string | null;
  yonetici_unvan: string | null;
  yonetici_slug: string | null;
  yonetici_foto_key: string | null;
  yonetici_kapak_key: string | null;
  yonetici_ozet: string | null;
  yonetici_biyografi: string | null;
  yonetici_linkedin: string | null;
  yonetici_x: string | null;
  yonetici_instagram: string | null;
  yonetici_email: string | null;
  /* 55: imtiyaz sahibi sayfası — doğum tarihi (YYYY-AA-GG), doğum yeri ve diğer bağlantılar (tam https adresi) */
  yonetici_dogum_tarihi?: string | null;
  yonetici_dogum_yeri?: string | null;
  yonetici_facebook?: string | null;
  yonetici_youtube?: string | null;
  yonetici_tiktok?: string | null;
  yonetici_web?: string | null;
  yonetici_kart_acik: boolean;
  yonetici_sayfa_acik: boolean;
  prayer_enabled: boolean;
  markets_enabled: boolean;
  ads_enabled: boolean;
  /* Reklam tanıtım sayfası — panelden yönetiliyor */
  ads_page_enabled: boolean;
  /* Reklam alanları — ayrı ayrı kapatılabiliyor */
  ads_rail_enabled: boolean;
  ads_banner_enabled: boolean;
  /**
   * Kayan reklamlarda BİR reklamın ekranda kalma süresi (saniye).
   * Toplam animasyon süresi reklam sayısıyla çarpılır; böylece
   * liste uzayınca algılanan hız değişmez. Panelden ayarlanır,
   * veritabanında 1,5-20 aralığına kısıtlı (yama 169).
   */
  ads_rail_speed_sec: number;
  /**
   * Kayan reklam şeridinin sırası (yama 177).
   *   sira · ters · yeni · rastgele
   */
  ads_rail_siralama: "sira" | "ters" | "yeni" | "rastgele";
  ads_page_title: string | null;
  ads_page_intro: string | null;
  ads_shot_1_key: string | null;
  ads_shot_2_key: string | null;
  ads_shot_3_key: string | null;
  /** Yeni kayıtlar açık mı — panelden kapatılabilir */
  registration_enabled: boolean;
  registration_message: string | null;
  home_hero_count: number;
  home_mostread_count: number;
  home_featured_count: number;
  home_video_count: number;
  /** Kategori bloklarında gösterilecek haber sayısı */
  home_block_count: number;
  home_category_slugs: string[];
  /** 51: ana sayfadaki şehir sıraları (kategori sıralarının altında; ör. ankara, istanbul) */
  home_city_slugs: string[];
  home_category_count: number;
  home_feed_count: number;
  social_links: Record<string, string>;
  seo_title_suffix: string;
  seo_description: string | null;
  analytics_id: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_address: string | null;
  /* ---- yama 312: panelin Ayarlar sayfası (hepsi gerçek) ---- */
  saves_enabled: boolean;
  login_enabled: boolean;
  /** IANA saat dilimi (panel: İstanbul / Londra / Berlin) */
  saat_dilimi: string;
  /** "uzun" = 29 Kasım 2026, "nokta" = 29.11.2026, "iso" = 2026-11-29 */
  tarih_bicimi: "uzun" | "nokta" | "iso";
  saat_bicimi: 12 | 24;
  telif_metni: string | null;
  gsc_dogrulama: string | null;
  meta_pixel_id: string | null;
  arama_indeksleme: boolean;
  site_haritasi: boolean;
  baslik_yazi_tipi: string | null;
  govde_yazi_tipi: string | null;
  vurgu_rengi: string | null;
  /** 41: koyu temada vurgu (boşsa açık temanınki) */
  vurgu_rengi_koyu?: string | null;
  /** 41: bağlantı ve vurgulu yazı rengi (boşsa yazı rengi: siyah/beyaz) */
  baglanti_rengi?: string | null;
  /** 41: "Son dakika" etiketi ve şeridi (boşsa kırmızı) */
  son_dakika_rengi?: string | null;
  giris_deneme_siniri: number;
  giris_eposta: boolean;
  giris_google: boolean;
  giris_apple: boolean;
  giris_sihirli: boolean;
  eposta_dogrulama: boolean;
  hesap_silme_acik: boolean;
  misafir_yorum: boolean;
  yorum_yanit: boolean;
  yorum_begeni: boolean;
  takip_acik: boolean;
  paylasim_acik: boolean;
  sikayet_acik: boolean;
  /** açıksa beğenme/kaydetme yalnız üyelere; kapalıysa misafir de beğenir ve cihazına kaydeder */
  etkilesim_uyelik: boolean;
  bakim_eposta_goster: boolean;
  /** yama 312: bildirim izni penceresi kaçıncı sayfada (0 = ilk ziyarette) */
  push_davet_sayfa?: number;
  /** yama 312: web bildirimi platformu açık mı (kapalıysa izin penceresi sorulmaz) */
  push_web?: boolean;
}

export interface TickerSymbol {
  key: string;
  label: string;
  /* 36: "marketcore" — MarketCore'un kendi sembolü (fiyat piyasa_anlik 'teklif' görüntüsünden) */
  source: "bist" | "yahoo" | "derived" | "marketcore";
  sinif?: string;
}

export interface Quote {
  key: string;
  label: string;
  value: number;
  changePercent: number;
  currency?: string;
  /** Mini grafik noktaları (eskiden yeniye) */
  spark?: number[];
  /**
   * Sembolün ÇÖZÜLMÜŞ kodu — "USD", "altin", "BTC".
   *
   * Panelde yazılan ham anahtar aynı varlık için farklı olabiliyor
   * ("GRAMALTIN", "ALTIN", "XAU" üçü de altın). Geçmiş kaydı ve
   * okuması bu koda göre yapılıyor ki üçü aynı seriye yazsın.
   */
  kod?: string;
  /** 78: sağlayıcıdan seçilen değerin varlık sınıfı (index, bist, forex…) ve sağlayıcıdaki sembolü */
  sinif?: string;
  sembol?: string;
}

export interface Comment {
  id: string;
  article_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  user_id: string;
  author_name: string;
  author_username: string | null;
  author_avatar: string | null;
  author_role: string;
  /**
   * Onay bekleyen kendi yorumumuz.
   *
   * Sunucudan gelmiyor — gönderildiği anda listeye eklenen
   * yorumda işaretleniyor ki okur yorumunun gittiğini görsün.
   */
  bekliyor?: boolean;
  /** 30k: haberin sabitlenmiş yorumu (panelden; en üstte gösterilir) */
  sabit?: boolean;
}
