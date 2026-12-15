"use client";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type ReactNode,
} from "react";
import { CityPickerSheet, type CityOption } from "@/components/ui/CityPicker";
import type { Dictionary } from "@/i18n/get-dictionary";

/**
 * SEÇİLİ ŞEHİR — SİTE GENELİ
 *
 * Hava durumu, namaz vakitleri ve nöbetçi eczane tek bir seçime
 * bağlıdır. Seçim iki yere yazılır:
 *
 *   • çerez        → sunucu bileşenleri okuyabilsin (hizmet sayfaları)
 *   • localStorage → çerez temizlenirse seçim kaybolmasın
 *
 * Seçim değişince sayfa yenilenir; sunucu tarafı yeni şehre göre
 * render eder. İstemcide durum tutup her bileşeni tek tek
 * güncellemek yerine bu daha basit ve tutarlı.
 */
interface Ctx {
  slug: string;
  name: string;
  open: () => void;
}

const CityCtx = createContext<Ctx | null>(null);

export function useCity(): Ctx {
  const c = useContext(CityCtx);
  if (!c) throw new Error("useCity, CityProvider içinde kullanılmalı");
  return c;
}

const COOKIE = "kb-city";

/**
 * Okur şehrini KENDİSİ mi seçti?
 * Çerez yalnız seçimle (şehir seçici, hesap, giriş) yazılıyor; yoksa
 * sitenin varsayılan şehri gösteriliyor. Bildirim kaydı varsayılanı
 * okurun şehri sanıp haberin şehrinin üstüne yazmasın diye.
 */
export function sehirSecildi(): boolean {
  try {
    return new RegExp(`(?:^|; )${COOKIE}=[^;]+`).test(document.cookie);
  } catch {
    return false;
  }
}

export default function CityProvider({
  cities, initial, dict, children,
}: {
  cities: CityOption[];
  initial: string;
  dict: Dictionary;
  children: ReactNode;
}) {
  const [slug, setSlug] = useState(initial);
  const [sheet, setSheet] = useState(false);

  /*
   * Oturum durumu: kalıcı mı geçici mi seçimini belirliyor.
   * Sunucudan gelmiyor; tarayıcı istemcisinden okunuyor.
   */
  const [girisli, setGirisli] = useState(false);
  /* Oturum okunana kadar şehir kararı VERİLMİYOR — aşağıdaki açıklama */
  const [oturumBilindi, setOturumBilindi] = useState(false);
  useEffect(() => {
    let iptal = false;
    (async () => {
      try {
        const sb = supabaseBrowser();
        /*
         * ⚠ `getSession()` KULLANILIYOR.
         * `getUser()` her çağrıda Supabase sunucusuna gidiyor;
         * bu bileşen yalnızca "giriş yapılmış mı" bilgisini
         * istiyor ve o bilgi zaten yerel oturumda var.
         *
         * Sayfa açılışında hem burası hem `AuthState` ağa
         * çıkıyordu — iki gereksiz istek.
         */
        const { data } = await sb.auth.getSession();
        if (!iptal) setGirisli(Boolean(data?.session?.user?.id));
      } catch { /* oturum okunamadı — geçici sayılmıyor */ }
      finally { if (!iptal) setOturumBilindi(true); }
    })();
    return () => { iptal = true; };
  }, []);

  function writeCookie(v: string) {
    // 1 yıl, tüm site, SameSite=Lax — kişisel veri değil, tercih.
    document.cookie = `${COOKIE}=${encodeURIComponent(v)}; path=/; max-age=31536000; samesite=lax`;
  }

  function cerezOku(): string | null {
    const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]*)`));
    return m ? decodeURIComponent(m[1]) : null;
  }

  /*
   * ┌─ ÇEREZ YOKKEN YEREL SEÇİMİ GERİ YÜKLE ⚠️ ──────────────────┐
   * │ ÖLÇÜLEN SORUN — "sayfa yüklendi, sonra tekrar yüklendi"    │
   * │                                                              │
   * │ Eski hâl, oturum durumunu BEKLEMEDEN `localStorage`daki    │
   * │ şehri çerezle karşılaştırıp `location.reload()` çağırıyordu.│
   * │ İki ayrı yoldan yeniden yükleme doğuruyordu:                │
   * │                                                              │
   * │  1. GİRİŞLİ KULLANICI                                       │
   * │     `SehirSenkron` her tam yüklemede çerezi profildeki      │
   * │     şehre geri yazıyor. localStorage'da başka bir şehir     │
   * │     varsa ikisi sürekli çekişiyor.                          │
   * │     Ölçüm: her açılışta 2 belge — yani bir yenileme.       │
   * │                                                              │
   * │  2. ÇEREZ YAZILAMIYOR (gizli sekme, engelli çerez, ITP)     │
   * │     Yazma sessizce düşüyor, `initial` asla `saved` olmuyor  │
   * │     ve her yenileme bir yenileme daha doğuruyor.            │
   * │     Ölçüm: 8 saniyede 9 belge — SONSUZ DÖNGÜ.              │
   * │                                                              │
   * │ Üç koruma:                                                   │
   * │   • oturum bilinmeden karar verilmiyor                      │
   * │   • girişliyken yerel seçim yok sayılıp SİLİNİYOR          │
   * │     (anahtar şehir hesabın şehri — çekişme kaynağı gider)  │
   * │   • çerez gerçekten yazıldı mı diye OKUNUYOR; yazılmadıysa │
   * │     yenileme yapılmıyor                                      │
   * │   • sekme başına en fazla BİR yenileme                      │
   * └──────────────────────────────────────────────────────────────┘
   */
  useEffect(() => {
    if (!oturumBilindi) return;

    try {
      if (girisli) {
        /* Anahtar şehir hesabın şehri; eski yerel seçim çekişmesin */
        if (localStorage.getItem(COOKIE)) localStorage.removeItem(COOKIE);
        return;
      }

      const saved = localStorage.getItem(COOKIE);
      if (!saved || saved === initial) return;
      if (!cities.some((c) => c.slug === saved)) return;

      writeCookie(saved);

      /* Çerez tutmadıysa yenileme sonsuz döngü olur — vazgeç */
      if (cerezOku() !== saved) {
        localStorage.removeItem(COOKIE);
        return;
      }

      /* Sekme başına tek yenileme */
      if (sessionStorage.getItem("kb-city-tazelendi")) return;
      sessionStorage.setItem("kb-city-tazelendi", "1");

      window.location.reload();
    } catch {
      /* gizli sekmede depolama kapalı; çerez yeter */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oturumBilindi, girisli, initial]);

  const pick = useCallback((next: string) => {
    if (next === slug) return;
    setSlug(next);
    writeCookie(next);

    /*
     * ┌─ GİRİŞ YAPILMIŞSA SEÇİM GEÇİCİ ⚠️ ────────────────────────┐
     * │ Anahtar şehir hesabın şehridir. Buradan yapılan seçim    │
     * │ yalnızca "şu an başka bir şehre bakmak" içindir.          │
     * │                                                              │
     * │ Bu yüzden `localStorage`a YAZILMIYOR: sayfa yenilendiğinde│
     * │ `SehirSenkron` profildeki şehri geri getiriyor. Kalıcı    │
     * │ değişiklik yalnızca Hesap → Ayarlar'dan yapılıyor.        │
     * │                                                              │
     * │ Giriş yapmamış ziyaretçide seçim kalıcı — onun profili    │
     * │ yok, tercihini başka yerde saklayamayız.                    │
     * └──────────────────────────────────────────────────────────────┘
     */
    if (!girisli) {
      try { localStorage.setItem(COOKIE, next); } catch { /* yok sayılır */ }
    }

    // Sunucu tarafı yeni şehre göre yeniden render etsin
    window.location.reload();
  }, [slug, girisli]);

  const value = useMemo<Ctx>(() => ({
    slug,
    name: cities.find((c) => c.slug === slug)?.name ?? slug,
    open: () => setSheet(true),
  }), [slug, cities]);

  return (
    <CityCtx.Provider value={value}>
      {children}
      {/* Global şehir seçici — tüm site aynı bileşeni kullanır */}
      <CityPickerSheet
        open={sheet}
        onClose={() => setSheet(false)}
        cities={cities}
        current={slug}
        onPick={pick}
        title={dict.srv.province}
        searchPlaceholder={dict.search.placeholder}
        emptyText={dict.search.noResults}
      />
    </CityCtx.Provider>
  );
}

/** Header ve hizmet sayfalarındaki "şehir değiştir" düğmesi */
export function CityButton({
  compact = false, label,
}: {
  compact?: boolean;
  label?: string;
}) {
  const { name, open } = useCity();
  return (
    <button
      onClick={open}
      title={label}
      aria-label={label}
      style={{
        display: "flex", alignItems: "center", gap: 6,
        padding: compact ? "7px 12px" : "9px 16px",
        borderRadius: 999, background: "var(--s2)", color: "var(--tx)",
        fontSize: compact ? 12.5 : 14, fontWeight: 700,
        flexShrink: 0, whiteSpace: "nowrap",
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" />
        <circle cx="12" cy="10" r="2.6" />
      </svg>
      {name}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ opacity: .55 }}>
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
}
