"use client";
import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Locale } from "@/i18n/config";
import type { CityOption } from "@/components/ui/CityPicker";
import GirisAkisi from "./GirisAkisi";

/* ══════════════════════════════════════════════════════════════
   GİRİŞ PENCERESİ

   ┌─ SAYFA DEĞİŞTİRMİYOR ⚠️ ──────────────────────────────────┐
   │ Beğenme, yorum, kaydetme, takip… giriş isteyen her işlem   │
   │ okuru bulunduğu sayfada tutar: giriş akışı tam ekran        │
   │ katman olarak açılır (panelin kurulum ekranı düzeni),       │
   │ giriş yapınca sayfa yenilenir ve okur kaldığı yerden devam  │
   │ eder. /giris sayfasıyla AYNI bileşen (GirisAkisi).          │
   └──────────────────────────────────────────────────────────────┘

   ┌─ TEK YERDEN AÇILIYOR ⚠️ ──────────────────────────────────┐
   │ Bağlam (context) üzerinden: hangi bileşen olursa olsun     │
   │ `girisIste()` çağırıyor. Her bileşen kendi penceresini      │
   │ taşısaydı sayfada onlarca kopya olurdu.                     │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

interface Baglam {
  /** Giriş penceresini açar. Zaten girişliyse hiçbir şey yapmaz. */
  girisIste: () => void;
  /** Oturum var mı — bileşenler buna göre davranıyor */
  girisli: boolean;
  hazir: boolean;
}

const Ctx = createContext<Baglam>({
  girisIste: () => {},
  girisli: false,
  hazir: false,
});

export function useGiris() {
  return useContext(Ctx);
}

export function GirisSaglayici({
  children, locale, sehirler, kayitAcik, kayitMesaji,
}: {
  children: React.ReactNode;
  locale: Locale;
  sehirler: CityOption[];
  kayitAcik: boolean;
  kayitMesaji?: string | null;
}) {
  const [acik, setAcik] = useState(false);
  const [girisli, setGirisli] = useState(false);
  const [hazir, setHazir] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser();
    let iptal = false;
    void (async () => {
      const { data } = await sb.auth.getUser();
      if (iptal) return;
      setGirisli(Boolean(data.user));
      setHazir(true);
    })();

    /* Başka sekmede giriş yapılırsa burada da yansısın */
    const { data: sub } = sb.auth.onAuthStateChange((_e: string, session: { user?: unknown } | null) => {
      setGirisli(Boolean(session?.user));
      if (session?.user) setAcik(false);
    });
    return () => { iptal = true; sub.subscription.unsubscribe(); };
  }, []);

  const girisIste = useCallback(() => {
    if (girisli) return;
    setAcik(true);
  }, [girisli]);

  const kapat = useCallback(() => setAcik(false), []);

  return (
    <Ctx.Provider value={{ girisIste, girisli, hazir }}>
      {children}
      <GirisModal
        acik={acik} onKapat={kapat} locale={locale}
        sehirler={sehirler} kayitAcik={kayitAcik} kayitMesaji={kayitMesaji}
      />
    </Ctx.Provider>
  );
}

/* ══════════════════════════════════════════════════════════════ */

const ODAKLANABILIR = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]):not([hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function GirisModal({
  acik, onKapat, locale, sehirler, kayitAcik, kayitMesaji,
}: {
  acik: boolean;
  onKapat: () => void;
  locale: Locale;
  sehirler: CityOption[];
  kayitAcik: boolean;
  kayitMesaji?: string | null;
}) {
  /* Kapanırken kısa bir solma; bitince akış DOM'dan kalkar (yeniden açılınca baştan başlar) */
  const [gorunur, setGorunur] = useState(false);
  const [kapaniyor, setKapaniyor] = useState(false);
  const onceki = useRef<HTMLElement | null>(null);
  const zaman = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (zaman.current) { clearTimeout(zaman.current); zaman.current = null; }
    if (acik) {
      onceki.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setKapaniyor(false);
      setGorunur(true);
      return;
    }
    setKapaniyor(true);
    zaman.current = setTimeout(() => {
      setGorunur(false);
      setKapaniyor(false);
      onceki.current?.focus?.({ preventScroll: true });
    }, 220);
  }, [acik]);

  useEffect(() => () => { if (zaman.current) clearTimeout(zaman.current); }, []);

  /* Açıkken: arka plan kaymasın, Esc kapatsın, Tab katmandan çıkmasın, odak içeri girsin */
  useEffect(() => {
    if (!acik || !gorunur) return;
    const eski = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const kok = () => document.querySelector<HTMLElement>('.kb-akis[data-kip="pencere"]');

    const ilkOdak = window.setTimeout(() => {
      const k = kok();
      if (!k || k.contains(document.activeElement)) return;
      /* masaüstünde e-posta alanına; dokunmatikte klavye kendiliğinden açılmasın diye başlığa */
      const inceIsaretci = window.matchMedia("(pointer: fine)").matches;
      const hedef = (inceIsaretci ? k.querySelector<HTMLElement>("[data-ilk-alan]") : null) ?? k.querySelector<HTMLElement>(".kb-akis-h1");
      hedef?.focus({ preventScroll: true });
    }, 60);

    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        /* üstte başka katman (il seçici) açıksa Esc'yi o aldı (Tabaka preventDefault eder) */
        if (e.defaultPrevented) return;
        onKapat();
        return;
      }
      if (e.key !== "Tab") return;
      /* il seçici gibi üst katman açıkken odak onun içinde kalsın */
      if (document.querySelector(".kb-tabaka")) return;
      const k = kok();
      if (!k) return;
      const liste = Array.from(k.querySelectorAll<HTMLElement>(ODAKLANABILIR)).filter((el) => el.offsetParent !== null);
      if (!liste.length) return;
      const ilk = liste[0];
      const son = liste[liste.length - 1];
      const etkin = document.activeElement;
      if (e.shiftKey && (etkin === ilk || !k.contains(etkin))) { e.preventDefault(); son.focus(); }
      else if (!e.shiftKey && (etkin === son || !k.contains(etkin))) { e.preventDefault(); ilk.focus(); }
    };
    window.addEventListener("keydown", tus);
    return () => {
      window.clearTimeout(ilkOdak);
      document.documentElement.style.overflow = eski;
      window.removeEventListener("keydown", tus);
    };
  }, [acik, gorunur, onKapat]);

  if (!gorunur) return null;

  return (
    <GirisAkisi
      kip="pencere"
      ilkMod={kayitAcik ? "kayit" : "giris"}
      locale={locale}
      sehirler={sehirler}
      kayitAcik={kayitAcik}
      kayitMesaji={kayitMesaji}
      kapat={onKapat}
      kapaniyor={kapaniyor}
    />
  );
}
