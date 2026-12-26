/* ══════════════════════════════════════════════════════════════
   SOSYAL MEDYA GÖMÜLERİ — Instagram · X · YouTube · TikTok · Facebook
   (yama 276 · bölüm 38; TikTok ve Facebook yama 329 · 46)

   Veritabanı her öğeyi `{platform, tur, kimlik}` olarak saklıyor;
   bağlantıyı sunucu çözüyor (`gomu_cozumle`), tetikleyici doğruluyor.
   Burada YALNIZ bu üç alandan adres kuruluyor.

   ┌─ İSTEMCİDE DE DOĞRULAMA ⚠️ ───────────────────────────────┐
   │ Sunucu bozuk veri kabul etmiyor; yine de okunan her öğe     │
   │ aynı desenlerden geçiyor. Kimlik bir adrese yazılmadan önce │
   │ ya desenle sınırlı ya da `encodeURIComponent`'ten geçiyor:  │
   │ veritabanına el ile yazılmış bir değer bile sayfaya adres   │
   │ ya da HTML olarak sızamıyor.                                 │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type GomuPlatform = "instagram" | "x" | "youtube" | "tiktok" | "facebook";
export type GomuTur = "gonderi" | "reel" | "video" | "kisa" | "hesap";

export interface Gomu {
  platform: GomuPlatform;
  tur: GomuTur;
  kimlik: string;
}

/** Sunucunun `gomu_cozumle` hata kodları */
export type GomuHata = "bos" | "adres" | "platform" | "bicim" | "hikaye" | "liste" | "kisa";

export const GOMU_EN_FAZLA = 10;

const IG_KOD = /^[A-Za-z0-9_-]{5,64}$/;
const IG_AD = /^[a-z0-9._]{1,30}$/;
const X_NO = /^[1-9][0-9]{0,18}$/;
const X_AD = /^[A-Za-z0-9_]{1,15}$/;
const YT_NO = /^[A-Za-z0-9_-]{11}$/;
const YT_TUTAMAK = /^@[^/?#%&=+\s<>"'\\\u0000-\u001f\u007f]{3,30}$/u;
const YT_KANAL = /^UC[A-Za-z0-9_-]{22}$/;
const YT_ESKI = /^(c|user)\/[A-Za-z0-9._-]{1,100}$/;
/* 46: TikTok ve Facebook — sunucudaki gomu_gecerli / gomu_tt_kullanici_mi / gomu_fb_sayfa_mi ile AYNI */
const TT_NO = /^[1-9][0-9]{8,24}$/;
const TT_AD = /^[a-z0-9._]{2,24}$/;
const FB_NO = /^[1-9][0-9]{4,24}$/;
const FB_SAYFA = /^[A-Za-z0-9.]{1,80}$/;
const FB_GONDERI = /^([A-Za-z0-9.]{1,80})\/posts\/[A-Za-z0-9]{1,100}$/;
const FB_AYRILMIS = new Set([
  "about", "ads", "apps", "bookmarks", "business", "careers", "checkpoint", "developers", "dialog",
  "events", "friends", "fundraisers", "gaming", "games", "groups", "hashtag", "help", "home", "home.php",
  "jobs", "l.php", "legal", "live", "login", "login.php", "marketplace", "media", "memories", "messages",
  "notifications", "pages", "people", "permalink.php", "photo", "photo.php", "photos", "plugins",
  "policies", "privacy", "profile.php", "public", "r.php", "recover", "reg", "reel", "reels", "saved",
  "search", "settings", "share", "sharer", "sharer.php", "stories", "story.php", "video.php", "videos",
  "watch", "posts", "pg", "tr", "en",
]);
const ttAdMi = (k: string) => TT_AD.test(k) && !k.startsWith(".") && !k.endsWith(".");
const fbSayfaMi = (k: string) => FB_SAYFA.test(k) && !k.startsWith(".") && !k.endsWith(".") && !k.includes("..") && !FB_AYRILMIS.has(k.toLowerCase());

/* Platformların ayrılmış yolları — sunucudaki `gomu_ig_kullanici_mi` / `gomu_x_kullanici_mi` ile AYNI */
const IG_AYRILMIS = new Set([
  "about", "accounts", "api", "ar", "challenge", "developer", "developers",
  "direct", "direct_v2", "directory", "emails", "embed", "embed.js", "explore",
  "graphql", "help", "i", "igtv", "legal", "lite", "location", "locations",
  "nametag", "oauth", "p", "press", "privacy", "qr", "reel", "reels", "s",
  "session", "sessions", "static", "stories", "terms", "threads", "topics",
  "tv", "web", "your_activity",
]);
const X_AYRILMIS = new Set([
  "about", "account", "ar", "articles", "bookmarks", "communities", "compose",
  "connect", "de", "display", "download", "embed", "en", "es", "explore",
  "followers", "following", "fr", "grok", "hashtag", "help", "home", "i",
  "i18n", "intent", "it", "ja", "jobs", "likes", "lists", "live", "login",
  "logout", "media", "messages", "notifications", "oauth", "onboarding",
  "places", "premium", "privacy", "pt", "rules", "ru", "safety", "search",
  "session", "sessions", "settings", "share", "signup", "spaces", "status",
  "statuses", "topics", "tos", "tr", "verified", "who_to_follow", "widgets",
]);

/** Tek öğe: geçerliyse temiz kopya, değilse null (sunucudaki `gomu_gecerli` ile aynı kural) */
export function gomuGecerli(x: unknown): Gomu | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const p = o.platform, t = o.tur, k = o.kimlik;
  if (typeof p !== "string" || typeof t !== "string" || typeof k !== "string") return null;
  if (p === "youtube") {
    if ((t === "video" || t === "kisa") && YT_NO.test(k)) return { platform: p, tur: t, kimlik: k };
    if (t === "hesap" && (YT_TUTAMAK.test(k) || YT_KANAL.test(k) || YT_ESKI.test(k))) {
      return { platform: p, tur: t, kimlik: k };
    }
    return null;
  }
  if (p === "instagram") {
    if ((t === "gonderi" || t === "reel") && IG_KOD.test(k)) return { platform: p, tur: t, kimlik: k };
    const ad = k.toLowerCase();
    if (t === "hesap" && IG_AD.test(ad) && !ad.startsWith(".") && !ad.endsWith(".")
        && !ad.includes("..") && !IG_AYRILMIS.has(ad)) {
      return { platform: p, tur: t, kimlik: ad };
    }
    return null;
  }
  if (p === "x") {
    if (t === "gonderi" && X_NO.test(k)) return { platform: p, tur: t, kimlik: k };
    if (t === "hesap" && X_AD.test(k) && !X_AYRILMIS.has(k.toLowerCase())) return { platform: p, tur: t, kimlik: k };
    return null;
  }
  if (p === "tiktok") {
    if (t === "video" && TT_NO.test(k)) return { platform: p, tur: t, kimlik: k };
    const ad = k.toLowerCase();
    if (t === "hesap" && ttAdMi(ad)) return { platform: p, tur: t, kimlik: ad };
    return null;
  }
  if (p === "facebook") {
    if (t === "gonderi") {
      const m = FB_GONDERI.exec(k);
      return m && fbSayfaMi(m[1]!) ? { platform: p, tur: t, kimlik: k } : null;
    }
    if ((t === "video" || t === "reel") && FB_NO.test(k)) return { platform: p, tur: t, kimlik: k };
    if (t === "hesap" && fbSayfaMi(k)) return { platform: p, tur: t, kimlik: k };
    return null;
  }
  return null;
}

/** Aynı gönderi/hesap: YouTube video↔kısa, Instagram gönderi↔reel aynı öğe */
export function gomuAnahtari(g: Gomu): string {
  return g.tur === "hesap"
    ? `${g.platform}|h|${g.kimlik.toLowerCase()}`
    : `${g.platform}|g|${g.kimlik}`;
}

/** Veritabanından gelen ham değer → temiz liste (bozuk öğe atlanır, en çok 10) */
export function gomuleriOku(ham: unknown): Gomu[] {
  if (!Array.isArray(ham)) return [];
  const gorulen = new Set<string>();
  const sonuc: Gomu[] = [];
  for (const x of ham) {
    const g = gomuGecerli(x);
    if (!g) continue;
    const a = gomuAnahtari(g);
    if (gorulen.has(a)) continue;
    gorulen.add(a);
    sonuc.push(g);
    if (sonuc.length >= GOMU_EN_FAZLA) break;
  }
  return sonuc;
}

const kod = encodeURIComponent;

/** Okurun yeni sekmede açacağı asıl adres */
export function gomuAdresi(g: Gomu): string {
  switch (g.platform) {
    case "instagram":
      if (g.tur === "hesap") return `https://www.instagram.com/${kod(g.kimlik)}/`;
      return `https://www.instagram.com/${g.tur === "reel" ? "reel" : "p"}/${kod(g.kimlik)}/`;
    case "x":
      return g.tur === "hesap"
        ? `https://x.com/${kod(g.kimlik)}`
        : `https://x.com/i/status/${kod(g.kimlik)}`;
    case "youtube":
      if (g.tur === "kisa") return `https://www.youtube.com/shorts/${kod(g.kimlik)}`;
      if (g.tur === "video") return `https://www.youtube.com/watch?v=${kod(g.kimlik)}`;
      if (g.kimlik.startsWith("@")) return `https://www.youtube.com/@${kod(g.kimlik.slice(1))}`;
      if (g.kimlik.startsWith("UC")) return `https://www.youtube.com/channel/${kod(g.kimlik)}`;
      {
        const [on, ad] = g.kimlik.split("/");
        return `https://www.youtube.com/${on === "user" ? "user" : "c"}/${kod(ad ?? "")}`;
      }
    case "tiktok":
      return g.tur === "hesap" ? `https://www.tiktok.com/@${kod(g.kimlik)}` : `https://www.tiktok.com/@/video/${kod(g.kimlik)}`;
    case "facebook":
      return facebookAdresi(g);
  }
}

/** Facebook'taki asıl adres (gömme eklentisi de bunu ister) */
export function facebookAdresi(g: Gomu): string {
  if (g.tur === "video") return `https://www.facebook.com/watch/?v=${kod(g.kimlik)}`;
  if (g.tur === "reel") return `https://www.facebook.com/reel/${kod(g.kimlik)}`;
  if (g.tur === "gonderi") {
    const [sayfa, , no] = g.kimlik.split("/");
    return `https://www.facebook.com/${kod(sayfa ?? "")}/posts/${kod(no ?? "")}`;
  }
  return FB_NO.test(g.kimlik) ? `https://www.facebook.com/profile.php?id=${kod(g.kimlik)}` : `https://www.facebook.com/${kod(g.kimlik)}`;
}

/**
 * Kartta görünen kısa ad: "@kuzeybatihaber", "c/Ad" → "Ad", kanal kimliği → null
 *
 * ⚠ Görünmez biçim karakterleri (Unicode Cf: yön değiştirme, sıfır genişlik)
 *   atılıyor — bir ad kendini başka bir ad gibi gösteremez. Açılan adres
 *   kimliğin kendisinden kuruluyor (iOS'taki `Gomu.hesapAdi` ile aynı).
 */
export function hesapAdi(g: Gomu): string | null {
  if (g.tur !== "hesap") return null;
  let ham: string | null;
  if (g.platform === "youtube") {
    if (g.kimlik.startsWith("@")) ham = g.kimlik;
    else if (g.kimlik.startsWith("UC")) ham = null;
    else ham = g.kimlik.split("/")[1] ?? null;
  } else if (g.platform === "facebook") {
    /* sayısal profil kimliği ad değil */
    ham = FB_NO.test(g.kimlik) ? null : g.kimlik;
  } else {
    ham = `@${g.kimlik}`;
  }
  if (ham === null) return null;
  const temiz = ham.replace(/\p{Cf}/gu, "");
  return temiz === "" || temiz === "@" ? null : temiz;
}

/** Sitenin dili (yama 314: diller panelden — iki/üç harfli kod) */
export type GomuDili = string;

/**
 * Çerçeve adresi — yalnız çerçeveyle gösterilenler için:
 * Instagram gönderi/reel/hesap ve X gönderisi. YouTube (ön yüzle) ve
 * X/YouTube hesabı (kart) için null.
 */
export function cerceveAdresi(g: Gomu, o: { koyu: boolean; dil: GomuDili }): string | null {
  if (g.platform === "instagram") {
    if (g.tur === "hesap") return `https://www.instagram.com/${kod(g.kimlik)}/embed/`;
    return `https://www.instagram.com/${g.tur === "reel" ? "reel" : "p"}/${kod(g.kimlik)}/embed/`;
  }
  if (g.platform === "tiktok" && g.tur === "video") {
    /* 46: TikTok'un resmî oynatıcısı (betik sayfaya girmez) */
    return `https://www.tiktok.com/player/v1/${kod(g.kimlik)}?description=1&music_info=1&rel=0`;
  }
  if (g.platform === "facebook" && g.tur !== "hesap") {
    const eklenti = g.tur === "gonderi" ? "post" : "video";
    const genislik = g.tur === "reel" ? 320 : g.tur === "video" ? 560 : 500;
    return `https://www.facebook.com/plugins/${eklenti}.php?href=${kod(facebookAdresi(g))}`
      + `&show_text=${g.tur === "gonderi" ? "true" : "false"}&width=${genislik}`;
  }
  if (g.platform === "x" && g.tur === "gonderi") {
    /*
     * ⚠ `dnt=true`: X kişiselleştirme için iz bırakmıyor.
     *   widgets.js YÜKLENMİYOR — çerçeve X'in kendi kökeninde,
     *   sayfamızda X betiği çalışmıyor.
     */
    return `https://platform.twitter.com/embed/Tweet.html?id=${kod(g.kimlik)}`
      + `&dnt=true&theme=${o.koyu ? "dark" : "light"}&lang=${/^[a-z]{2,3}$/.test(o.dil) ? o.dil : "tr"}`;
  }
  return null;
}

/** YouTube ön yüzü: küçük resim (4:3, `object-fit: cover` siyah bantları kesiyor) */
export function ytKapak(id: string): string {
  return `https://i.ytimg.com/vi/${kod(id)}/hqdefault.jpg`;
}

/**
 * YouTube oynatıcı — `youtube-nocookie`: okur oynatmadan çerez yok.
 * ⚠ Sayfanın `Referrer-Policy`si `strict-origin-when-cross-origin`
 *   OLMALI; `no-referrer` YouTube'da "Hata 153" veriyor.
 */
export function ytOynatici(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${kod(id)}?autoplay=1&rel=0&playsinline=1`;
}

const IG_KOKEN = new Set(["https://www.instagram.com", "https://instagram.com"]);
const X_KOKEN = new Set(["https://platform.twitter.com", "https://platform.x.com"]);

function sayi(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Çerçevenin bildirdiği yükseklik.
 *   Instagram: '{"type":"MEASURE","details":{"height":N}}' (metin ya da nesne)
 *   X:         {"twttr.embed":{"method":"twttr.private.resize","params":[{"height":N}]}}
 * ⚠ Köken ve kaynak pencere çağıran tarafından da denetleniyor;
 *   burada köken yalnız biçimi seçmek için.
 */
export function yukseklikOku(platform: GomuPlatform, koken: string, veri: unknown): number | null {
  let d: unknown = veri;
  if (typeof d === "string") {
    if (d.length > 20000) return null;
    try { d = JSON.parse(d); } catch { return null; }
  }
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  let h: number | null = null;
  if (platform === "instagram" && IG_KOKEN.has(koken)) {
    if (o.type === "MEASURE" && o.details && typeof o.details === "object") {
      h = sayi((o.details as Record<string, unknown>).height);
    }
  } else if (platform === "x" && X_KOKEN.has(koken)) {
    const e = o["twttr.embed"];
    if (e && typeof e === "object") {
      const m = e as Record<string, unknown>;
      if (m.method === "twttr.private.resize" && Array.isArray(m.params)) {
        const p0 = m.params[0];
        if (p0 && typeof p0 === "object") h = sayi((p0 as Record<string, unknown>).height);
      }
    }
  }
  if (h === null) return null;
  return Math.min(3000, Math.max(80, Math.ceil(h)));
}

/** Mesaj gelmeden önceki tahmini yükseklik (sayfa kaymasın diye yer ayrılıyor) */
export function ilkYukseklik(g: Gomu, genislik: number): number {
  const w = Math.max(240, Math.min(genislik, 540));
  if (g.platform === "instagram") {
    return g.tur === "hesap" ? Math.round(w * 0.67 + 250) : Math.round(w * 1.25 + 200);
  }
  /* 46: TikTok ve Facebook çerçeveleri yükseklik bildirmiyor — sabit oran */
  if (g.platform === "tiktok") return Math.round(Math.min(w, 325) * 16 / 9);
  if (g.platform === "facebook") {
    if (g.tur === "reel") return Math.round(Math.min(w, 320) * 16 / 9);
    if (g.tur === "video") return Math.round(Math.min(w, 560) * 9 / 16);
    return 560;
  }
  return 360;
}

/** Çerçevenin yüksekliği platformdan gelir mi (TikTok ve Facebook'ta gelmez; yer tutucu yüklenince kalkar) */
export function yukseklikBildirir(g: Gomu): boolean {
  return g.platform === "instagram" || g.platform === "x";
}
