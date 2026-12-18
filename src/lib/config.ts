import { guvenliJsonLd } from "@/lib/format";
/**
 * ÇALIŞMA ANINDA YAPILANDIRMA
 *
 * `NEXT_PUBLIC_*` değişkenleri Next.js tarafından DERLEME anında
 * koda gömülür. Docker'da bu iki sorun çıkarır:
 *
 *   • Dokploy compose-interpolation sırasında değişkeni her zaman
 *     vermez → "variable is not set" → BOŞ değer imaja gömülür ve
 *     site sessizce Supabase'e bağlanamaz
 *   • Değer değişince imajı yeniden derlemek gerekir
 *
 * Panelde (kuzeybati-admin) bu sorun `window.__KB_CONFIG` ile
 * çözülmüştü; site tarafında aynısı yapılmamıştı. Bu dosya onu
 * kapatıyor.
 *
 * Bu modül İZOMORFİKTİR — hem sunucu hem tarayıcı tarafında
 * import edilebilir:
 *   • tarayıcıda  → sayfaya gömülen `window.__KB_CONFIG`
 *   • sunucuda    → 30m: yönetim panelinden alınan ayar paketi
 *                   (`lib/yapilandirma`, süreç içi bellek); paket yoksa
 *                   eski ortam değişkenleri (geçiş), o da yoksa öntanımlı
 *
 * ┌─ 30m: ORTAM DEĞİŞKENİ YOK ⚠️ ──────────────────────────────────┐
 * │ Web konteynerine hiçbir değişken yazılmıyor. Site panelden      │
 * │ aldığı kodla yönetime bağlanıyor; Supabase adresi, CDN, site/   │
 * │ panel adresi ve VAPID açık anahtarı dakikada bir oradan geliyor.│
 * │ Eski ortam değişkenleri yalnız geçiş içindir: paket gelince     │
 * │ paketteki değer kazanır.                                         │
 * └──────────────────────────────────────────────────────────────────┘
 */
export interface PublicConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  siteUrl: string;
  cdnBase: string;
  /**
   * Yönetim panelinin adresi.
   *
   * ┌─ KENDİ ALT ALAN ADINDA ⚠️ ─────────────────────────────────┐
   * │ Panelden "Yönetim paneli" bağlantısı `/admin` yoluna      │
   * │ gidiyordu; panel ise AYRI bir dağıtımda, kendi alan       │
   * │ adında duruyor. Bağlantı sitenin kendi içinde var olmayan │
   * │ bir yola çıkıyordu.                                         │
   * │                                                              │
   * │ ⚠ KODA GÖMÜLMÜYOR. Alan adı ortamdan geliyor; test,       │
   * │   sahne ve canlı aynı imajı kullanıyor.                     │
   * └──────────────────────────────────────────────────────────────┘
   */
  adminUrl: string;
  /**
   * VAPID açık anahtarı — tarayıcı bildirim aboneliği için.
   *
   * ┌─ "AÇIK" ANAHTAR, GERÇEKTEN AÇIK ⚠️ ───────────────────────┐
   * │ Bu anahtarın tarayıcıya gitmesi tasarımın kendisi: push  │
   * │ aboneliği onunla imzalanıyor. Gizli olan ÖZEL anahtar ve │
   * │ o yalnızca haber-bot'ta duruyor.                           │
   * │                                                              │
   * │ ⚠ ÇALIŞMA ANINDA OKUNUYOR, DERLEMEDE GÖMÜLMÜYOR.           │
   * │   Anahtar değiştiğinde imajı yeniden derlemek gerekmesin   │
   * │   diye diğer değerlerle aynı yolu izliyor.                 │
   * └──────────────────────────────────────────────────────────────┘
   */
  vapidPublicKey: string;
}

declare global {
  interface Window {
    __KB_CONFIG?: PublicConfig;
  }
}

const strip = (s: string) => s.replace(/\/+$/, "");

/** Ortam değişkenini güvenle oku — tarayıcıda `process` olmayabilir. */
function fromEnv(name: string): string | undefined {
  if (typeof process === "undefined" || !process.env) return undefined;
  return process.env[name] || undefined;
}

/* ══════════════════════════════════════════════════════════════
   DERLEMEDE GÖMÜLEN YEDEK

   ┌─ `process.env[name]` İSTEMCİDE HİÇ ÇALIŞMIYORDU ⚠️ ───────┐
   │ Yukarıdaki `fromEnv` değişkeni DEĞİŞKEN anahtarla okuyor: │
   │     process.env[name]                                       │
   │                                                              │
   │ Next.js `NEXT_PUBLIC_*` değerlerini yalnızca kaynakta      │
   │ HARFİ HARFİNE geçen `process.env.NEXT_PUBLIC_X` yazımları  │
   │ için derleme anında gömüyor. Değişken anahtarlı okuma      │
   │ gömülemiyor; tarayıcıda `process.env` boş bir nesne olarak │
   │ kalıyor ve yedek hiçbir zaman devreye girmiyordu.          │
   │                                                              │
   │ Sonuç: istemci TAMAMEN `window.__KB_CONFIG` betiğine bağlı │
   │ kalıyordu. O betik `[locale]/layout.tsx` içinde basılıyor. │
   │ Kök 404 sayfası o düzenin DIŞINDA olduğu için betik hiç    │
   │ sayfaya girmiyor, `supabaseBrowser()` fırlatıyor ve okur   │
   │ 404 yerine "Bir şeyler ters gitti" ekranını görüyordu.     │
   │                                                              │
   │ Burada değerler harfi harfine yazılıyor; Next bunları      │
   │ gömüyor ve yedek gerçekten çalışıyor.                      │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
const GOMULU = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  cdnBase: process.env.NEXT_PUBLIC_CDN_BASE,
  adminUrl: process.env.NEXT_PUBLIC_ADMIN_URL,
  vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
} as const;

/**
 * Sunucuda yönetimden alınan paketin okura açık kısmı (`lib/yapilandirma`).
 * ⚠ Burada düğüm içe aktarımı YOK (modül tarayıcıya da gidiyor); değer
 * süreç içi durumdan (`globalThis.__KB_WEB`) okunuyor.
 */
function paketGenel(): Partial<PublicConfig> | null {
  if (typeof window !== "undefined") return null;
  const d = (globalThis as unknown as { __KB_WEB?: { paket?: { genel?: Record<string, unknown> } | null } }).__KB_WEB;
  const g = d?.paket?.genel;
  if (!g || typeof g.supabaseUrl !== "string" || typeof g.supabaseAnonKey !== "string") return null;
  const m = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return {
    supabaseUrl: g.supabaseUrl, supabaseAnonKey: g.supabaseAnonKey,
    siteUrl: m(g.siteUrl), cdnBase: m(g.cdnBase), adminUrl: m(g.adminUrl), vapidPublicKey: m(g.vapidPublicKey),
  };
}

export function publicConfig(): PublicConfig {
  /*
   * Tarayıcı: sunucunun gömdüğü değer kesin doğrudur.
   *
   * ⚠ DOLU OLDUĞU DA DENETLENİYOR. Betik basılmış ama değerler
   * boşsa (derleme anında ortam değişkeni verilmemişse olur)
   * eskiden boş yapılandırma dönüyordu. Artık böyle bir
   * durumda gömülü yedeğe düşülüyor.
   */
  if (typeof window !== "undefined") {
    const w = window.__KB_CONFIG;
    if (w?.supabaseUrl && w.supabaseAnonKey) return w;
  }

  const p = paketGenel();
  return {
    supabaseUrl: strip(
      p?.supabaseUrl
        ?? fromEnv("SUPABASE_URL")
        ?? fromEnv("NEXT_PUBLIC_SUPABASE_URL")
        ?? GOMULU.supabaseUrl
        ?? "",
    ),
    supabaseAnonKey:
      p?.supabaseAnonKey
        ?? fromEnv("SUPABASE_ANON_KEY")
        ?? fromEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY")
        ?? GOMULU.supabaseAnonKey
        ?? "",
    siteUrl: strip(
      p?.siteUrl
        ?? fromEnv("SITE_URL")
        ?? fromEnv("NEXT_PUBLIC_SITE_URL")
        ?? GOMULU.siteUrl
        /* yama 313: öntanımlı (marka) adres yok — panel › Ayarlar › Genel › Alan adı */
        ?? "",
    ),
    cdnBase: strip(
      p?.cdnBase
        ?? fromEnv("CDN_BASE")
        ?? fromEnv("NEXT_PUBLIC_CDN_BASE")
        ?? GOMULU.cdnBase
        ?? "",
    ),
    adminUrl: strip(
      p?.adminUrl
        ?? fromEnv("ADMIN_URL")
        ?? fromEnv("NEXT_PUBLIC_ADMIN_URL")
        ?? GOMULU.adminUrl
        ?? "",
    ),
    /*
     * ⚠ VARSAYILAN YOK.
     *   Uydurma bir anahtar, tarayıcıda anlaşılmaz bir
     *   "InvalidAccessError" veriyor. Boş kalırsa arayüz
     *   bildirim düğmesini hiç göstermiyor — sebebi de
     *   panelde yazıyor.
     */
    vapidPublicKey:
      p?.vapidPublicKey
        ?? fromEnv("VAPID_PUBLIC_KEY")
        ?? fromEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY")
        ?? GOMULU.vapidPublicKey
        ?? "",
  };
}

/**
 * Sayfaya gömülecek script gövdesi.
 *
 * Yalnızca ANON anahtar taşınır — zaten herkese açık bir değerdir
 * ve RLS koruması ona göre kurulmuştur. `service_role` bu pakette
 * hiç bulunmaz.
 *
 * DERLEME SIRASINDA FIRLATMA: Next.js statik sayfaları üretirken
 * ortam değişkenleri henüz verilmemiş olabilir. Eksik değer boş
 * dize olarak geçer; gerçek hata istemci bağlanmaya çalıştığında
 * anlaşılır bir mesajla verilir.
 */
export function configScript(ek?: { vapidPublicKey?: string | null }): string {
  /*
   * yama 287: Web Push açık anahtarı panelden (Sağlayıcılar › Altyapı ›
   * Web Push) gelebiliyor; varsa ortamdakinin yerine o basılıyor. Bot
   * aynı satırın özel anahtarıyla imzalıyor: iki taraf aynı çifti kullanır.
   */
  const panel = ek?.vapidPublicKey && /^B[A-Za-z0-9_-]{86}$/.test(ek.vapidPublicKey) ? ek.vapidPublicKey : null;
  const c = panel ? { ...publicConfig(), vapidPublicKey: panel } : publicConfig();
  /*
   * ⚠ `JSON.stringify` TEK BAŞINA SCRIPT İÇİNE GÜVENLİ DEĞİL.
   * Değer içinde `</script>` ya da U+2028/U+2029 geçerse etiket
   * erken kapanıyor ve kalan metin HTML olarak çalışıyor. Bugün
   * değerler ortam değişkeninden geliyor, ama bir alan ileride
   * veritabanından beslenirse doğrudan XSS olur.
   *
   * `guvenliJsonLd` aynı işi JSON-LD için zaten doğru yapıyor.
   */
  return `window.__KB_CONFIG=${guvenliJsonLd(c)};`;
}

/**
 * 36: tarayıcıya giden yapılandırma nesnesi (YapilandirmaYukle bileşeni). 404 gibi yanıtlarda düzen istemcide
 * yeniden kuruluyor ve React'in eklediği satır içi betik ÇALIŞMIYOR: `window.__KB_CONFIG` oluşmuyor, tarayıcı
 * istemcisi fırlatıyor ve okur 404 yerine "Bir şeyler ters gitti" görüyordu.
 */
export function istemciYapilandirmasi(ek?: { vapidPublicKey?: string | null }): PublicConfig {
  const panel = ek?.vapidPublicKey && /^B[A-Za-z0-9_-]{86}$/.test(ek.vapidPublicKey) ? ek.vapidPublicKey : null;
  return panel ? { ...publicConfig(), vapidPublicKey: panel } : publicConfig();
}
