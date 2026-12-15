"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { useSozluk } from "@/i18n/SozlukBaglami";
import { publicConfig } from "@/lib/config";
import {
  anaEkrandaMi, bildirimAc, bildirimDurumu, iosMu, izinDegisinceIzle, okurKapatti,
} from "@/lib/bildirim";
import { sehirSecildi, useCity } from "./CityProvider";
import { sebepMetni } from "./BildirimSwitch";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM DAVETİ — alttan çıkan pencere (yama 276 · bölüm 31, 35)

   ┌─ NE SÖYLÜYOR ⚠️ ────────────────────────────────────────────┐
   │ Haber sayfasında haberin ŞEHRİ: "Son dakika Kastamonu      │
   │ haberleri için…"; şehri olmayan haberde kategorisi; başka  │
   │ her yerde genel son dakika. Üstteki bildirim balonunda      │
   │ gerçek haberler sırayla geliyor: haber sayfasında o şehrin  │
   │ son 3 haberi, başka yerde son dakika etiketli son 3 haber.  │
   └──────────────────────────────────────────────────────────────┘

   ┌─ HIZLI OLMALI ⚠️ (okur: "bazı telefonlarda, bilgisayarlarda  │
   │ kasıyor") ─────────────────────────────────────────────────── │
   │ Telefon görünümü kaldırıldı. Ölçüm (işlemci ÷6, kaydırırken):│
   │ telefonlu pencere ana iş parçacığının yükünü %40–50 artırıyor│
   │ du; sebep bütün pencerenin arkasını bulanıklaştıran cam ve   │
   │ bulanık kartlar. Şimdi tek balon: bulanıklık, maske, saat    │
   │ sayacı yok; canlandırma yalnız `transform`/`opacity`; balon  │
   │ en çok iki tur dönüp en yeni haberde duruyor, sekme arkadayken│
   │ ve sonuç ekranlarında hiç dönmüyor.                          │
   └──────────────────────────────────────────────────────────────┘

   ┌─ TARAYICI İZNİ YALNIZCA "İZİN VER"E BASINCA ⚠️ ─────────────┐
   │ Pencere kendi başına izin istemiyor. Chrome ve Firefox      │
   │ kendiliğinden gelen izin isteklerini sessize alıyor.        │
   │ Chrome izni sessizce engellerse (adres çubuğunda üstü      │
   │ çizili zil) okura oradan açmasını söylüyor; izin verildiği │
   │ an kayıt kendiliğinden tamamlanıyor (bkz. BildirimEsitleyici)│
   └──────────────────────────────────────────────────────────────┘

   ┌─ iPHONE ⚠️ ──────────────────────────────────────────────────┐
   │ iOS Safari'de web bildirimi YALNIZ ana ekrana eklenmiş      │
   │ sitede var; normal sekmede `Notification` nesnesi bile yok. │
   │ Pencere bu yüzden iPhone'da HİÇ çıkmıyordu (ölçülen hata).  │
   │ Artık iPhone'da "ana ekrana ekle" yolu gösteriliyor; panelde│
   │ App Store adresi varsa "Uygulamayı indir" de.               │
   └──────────────────────────────────────────────────────────────┘

   ┌─ RAHATSIZ ETMEME KURALLARI (panelden: Bildirimler → Ayarlar)┐
   │ · Panelde bildirimler ya da davet kapalıysa çıkmıyor        │
   │ · İlk ziyarette N saniye, "Şimdi değil"den sonra M saniye;  │
   │   süre yalnız sekme öndeyken işliyor                         │
   │ · "Şimdi değil"den sonra G gün bekleniyor; en çok K kez     │
   │ · Bir oturumda en fazla bir kez                              │
   │ · İstenirse yalnız haber sayfalarında; telefon / bilgisayar │
   │   ayrı ayrı kapatılabiliyor                                  │
   │ · Reels, /app ve bülten ekranlarında, açık bir pencere      │
   │   (giriş, onay) varken çıkmıyor                              │
   │ · Odak çalmıyor; Esc kapatıyor                               │
   │ · `?bildirim-onizleme=1`: kurallar atlanıp hemen açılıyor   │
   │   (panelin "Sitede dene" düğmesi); ret sayılmıyor            │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type DavetAyari = {
  acik: boolean;
  ilkSn: number;
  tekrarSn: number;
  beklemeGun: number;
  enCok: number;
  yer: "hepsi" | "haber";
  mobil: boolean;
  masaustu: boolean;
  /** yama 312: 0 = ilk ziyarette; 3 = okur bu oturumda 3. sayfaya geçince ("3. sayfada") */
  sayfa?: number;
};

const HAFIZA = "kb-bildirim-davet";
/** yama 312: bu sekmede gezilen sayfa sayısı (oturum boyunca) */
const SAYFA_SAYACI = "kb-sayfa-sayaci";
function sayfaSayisi(): number {
  try { return Number(sessionStorage.getItem(SAYFA_SAYACI) || 0) || 0; } catch { return 0; }
}
const OTURUM = "kb-bildirim-davet-oturum";
const ONIZLEME_PARAM = "bildirim-onizleme";
/** Kapanış canlandırmasının süresi (CSS ile aynı) */
const KAPANIS_MS = 260;

type Hafiza = { kez: number; son: number; tamam?: boolean };
type Faz = "soru" | "bekliyor" | "tamam" | "engel" | "hata" | "sessiz" | "ios";
type Baglam = {
  kategori: string | null;
  kategoriSlug: string | null;
  baslik: string | null;
  sehir: string | null;
  sehirSlug: string | null;
};
export type OnizlemeOgesi = { id: string; baslik: string; zaman: string };

const BOS_BAGLAM: Baglam = { kategori: null, kategoriSlug: null, baslik: null, sehir: null, sehirSlug: null };

function hafizaOku(): Hafiza {
  try {
    const h = JSON.parse(localStorage.getItem(HAFIZA) || "null") as Partial<Hafiza> | null;
    if (h && typeof h.kez === "number" && typeof h.son === "number") {
      return { kez: h.kez, son: h.son, tamam: h.tamam === true };
    }
  } catch { /* gizli sekme ya da bozuk değer: sıfırdan */ }
  return { kez: 0, son: 0 };
}

function hafizaYaz(h: Hafiza): void {
  try { localStorage.setItem(HAFIZA, JSON.stringify(h)); } catch { /* yazılamıyorsa sorun değil */ }
}

function sorulabilir(h: Hafiza, a: DavetAyari): boolean {
  if (h.tamam || h.kez >= a.enCok) return false;
  if (h.kez === 0) return true;
  return Date.now() - h.son >= a.beklemeGun * 86_400_000;
}

function oturumdaGosterildi(): boolean {
  try { return sessionStorage.getItem(OTURUM) === "1"; } catch { return false; }
}

function oturumaYaz(): void {
  try { sessionStorage.setItem(OTURUM, "1"); } catch { /* yoksay */ }
}

function baglamOku(): Baglam {
  const ds = document.body.dataset;
  return {
    kategori: ds.haberKategori?.trim() || null,
    kategoriSlug: ds.haberKategoriSlug?.trim() || null,
    baslik: ds.haberBaslik?.trim() || null,
    sehir: ds.haberSehir?.trim() || null,
    sehirSlug: ds.haberSehirSlug?.trim() || null,
  };
}

/** Telefon ve tablet: dokunmatik ana işaretçi ya da mobil tarayıcı kimliği */
function mobilMi(): boolean {
  try { if (window.matchMedia("(pointer: coarse)").matches) return true; } catch { /* yoksay */ }
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || iosMu();
}

/** Tam ekran modlarda ve açık bir pencere varken davet çıkmıyor */
function engelVar(): boolean {
  const kok = document.documentElement.classList;
  if (kok.contains("kb-reels-modu") || kok.contains("kb-app-modu") || kok.contains("kb-bulten-modu")) {
    return true;
  }
  /*
   * ⚠ YALNIZ GÖRÜNEN PENCERE SAYILIYOR.
   *   Kapalıyken DOM'da kalan (display:none) bir menü ya da sayfa
   *   "açık pencere" sayılırsa davet o sayfada hiç çıkmıyordu.
   */
  for (const e of document.querySelectorAll<HTMLElement>('[aria-modal="true"]:not([aria-hidden="true"])')) {
    if (e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden") return true;
  }
  return false;
}

function azHareket(): boolean {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

/*
 * ⚠ "SON DAKİKA" ADLI KATEGORİDE BAŞLIK TEKRAR ETMESİN.
 *   "Son dakika Son Dakika haberleri…" yazmasın diye o kategori
 *   genel başlığa düşüyor.
 */
function kategoriAnlamli(b: Baglam): boolean {
  if (!b.kategori) return false;
  const ad = b.kategori.toLocaleLowerCase("tr");
  return !(b.kategoriSlug === "son-dakika" || ad.includes("son dakika") || ad.includes("sondakika"));
}

/** Alt sekme çubuğu görünüyorsa yüksekliği (pencere onun üstünde duruyor) */
function altBosluk(): number {
  const tb = document.querySelector<HTMLElement>("nav[data-tabbar]");
  if (!tb) return 0;
  const st = window.getComputedStyle(tb);
  if (st.display === "none" || st.visibility === "hidden") return 0;
  return Math.round(tb.getBoundingClientRect().height);
}

/** "Son dakika {x} haberleri…" kalıbını vurgulu parçaya böler */
function bol(kalip: string, yer: string): [string, string] {
  const i = kalip.indexOf(yer);
  if (i < 0) return [kalip, ""];
  return [kalip.slice(0, i), kalip.slice(i + yer.length)];
}

export default function BildirimDavet({
  pushAcik, ayar, uygulamaAdi, simge, appStoreUrl,
}: {
  /** Panelde bildirimler açık mı */
  pushAcik: boolean;
  /** Panelden gelen davet kuralları */
  ayar: DavetAyari;
  uygulamaAdi: string;
  /** Uygulama simgesi (tam adres) */
  simge: string;
  /** iPhone'da "Uygulamayı indir" (yoksa düğme yok) */
  appStoreUrl: string | null;
}) {
  const sz = useSozluk();
  const c = sz.common;
  const { slug: sehir } = useCity();
  const yol = usePathname();

  const [gorunur, setGorunur] = useState(false);
  const [cikiyor, setCikiyor] = useState(false);
  const [faz, setFaz] = useState<Faz>("soru");
  const [sebep, setSebep] = useState<string | null>(null);
  const [baglam, setBaglam] = useState<Baglam>(BOS_BAGLAM);
  const [alt, setAlt] = useState(0);
  const [ogeler, setOgeler] = useState<OnizlemeOgesi[] | null>(null);
  const zamanlayici = useRef<number | undefined>(undefined);
  const gorunurRef = useRef(false);
  /** `?bildirim-onizleme=1` ile açıldı: kurallar yok, ret hafızaya yazılmıyor */
  const zorlaRef = useRef(false);
  const acmaSecenegiRef = useRef<Parameters<typeof bildirimAc>[0]>({});

  /* Kapat: `ret` ise okur reddetti sayılıyor ve bekleme süresi başlıyor */
  const kapat = useCallback((ret: boolean) => {
    if (!gorunurRef.current) return;
    if (zamanlayici.current !== undefined) window.clearTimeout(zamanlayici.current);
    if (ret && !zorlaRef.current) {
      const h = hafizaOku();
      hafizaYaz({ kez: h.kez + 1, son: Date.now() });
    }
    gorunurRef.current = false;
    setCikiyor(true);
    zamanlayici.current = window.setTimeout(() => {
      setGorunur(false);
      setCikiyor(false);
      setFaz("soru");
      setSebep(null);
    }, azHareket() ? 0 : KAPANIS_MS);
  }, []);

  /* ── Ne zaman çıkacak: kurallar uygunsa, panelin verdiği saniyede ── */
  const { acik, ilkSn, tekrarSn, beklemeGun, enCok, yer, mobil, masaustu } = ayar;
  const sayfa = Math.max(0, Math.min(10, Number(ayar.sayfa) || 0));
  /* yama 312: her sayfa geçişinde sayaç (tam yükleme de, istemci geçişi de) */
  const yolAdi = usePathname();
  useEffect(() => {
    try { sessionStorage.setItem(SAYFA_SAYACI, String(sayfaSayisi() + 1)); } catch { /* gizli sekme */ }
  }, [yolAdi]);
  useEffect(() => {
    if (!pushAcik) return;
    const a: DavetAyari = { acik, ilkSn, tekrarSn, beklemeGun, enCok, yer, mobil, masaustu, sayfa };
    let iptal = false;
    let sayac: number | undefined;
    let sure = 0;

    const birak = () => {
      if (sayac !== undefined) window.clearInterval(sayac);
      sayac = undefined;
    };

    void (async () => {
      let zorla = false;
      try { zorla = new URLSearchParams(window.location.search).get(ONIZLEME_PARAM) === "1"; } catch { /* yoksay */ }
      const ios = iosMu() && !anaEkrandaMi();

      if (!zorla) {
        if (!a.acik) return;
        if (mobilMi() ? !a.mobil : !a.masaustu) return;
        if (!sorulabilir(hafizaOku(), a) || oturumdaGosterildi()) return;
        /* Sunucuda push anahtarı yoksa iPhone'a "ana ekrana ekle" denmiyor: eklese de açılamaz */
        if (ios && !publicConfig().vapidPublicKey) return;
        if (!ios) {
          if (!("Notification" in window) || Notification.permission !== "default") return;
          /* Okur menüden kapattıysa ısrar edilmiyor */
          if (okurKapatti()) return;
          const d = await bildirimDurumu();
          if (iptal || d !== "kapali") return;
        }
      }

      const gecikme = zorla ? 1 : (hafizaOku().kez === 0 ? a.ilkSn : a.tekrarSn);
      sayac = window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        sure += 1;
        if (sure < gecikme) return;
        /* "Yalnız haber sayfaları": süre dolduysa okur bir habere girince */
        if (!zorla && a.yer === "haber" && !document.body.dataset.haberId) return;
        /* yama 312: "3. sayfada" — okur bu oturumda yeterince sayfa gezmediyse bekle */
        if (!zorla && (a.sayfa ?? 0) > 0 && sayfaSayisi() < (a.sayfa ?? 0)) return;
        if (engelVar()) return;
        /* Bu arada başka sekmede açılmış olabilir */
        if (!zorla && !ios && Notification.permission !== "default") { birak(); return; }
        birak();
        if (!zorla) oturumaYaz();
        zorlaRef.current = zorla;
        setBaglam(baglamOku());
        setAlt(altBosluk());
        setFaz(ios ? "ios" : "soru");
        gorunurRef.current = true;
        setGorunur(true);
      }, 1000);
    })();

    return () => { iptal = true; birak(); };
  }, [pushAcik, acik, ilkSn, tekrarSn, beklemeGun, enCok, yer, mobil, masaustu, sayfa]);

  /* Açıkken: haber değişirse metin güncellensin, ekran boyu değişirse yer */
  useEffect(() => {
    if (!gorunur) return;
    const haber = () => setBaglam(baglamOku());
    const boy = () => setAlt(altBosluk());
    window.addEventListener("kb-haber", haber);
    window.addEventListener("resize", boy);
    return () => {
      window.removeEventListener("kb-haber", haber);
      window.removeEventListener("resize", boy);
    };
  }, [gorunur]);

  /* Balondaki gerçek haberler: şehir değişince tazeleniyor */
  const onizlemeSehir = baglam.sehirSlug;
  useEffect(() => {
    if (!gorunur) return;
    const kontrol = new AbortController();
    const dil = document.documentElement.lang || "tr";
    const q = new URLSearchParams({ dil });
    if (onizlemeSehir) q.set("sehir", onizlemeSehir);
    setOgeler(null);
    fetch(`/api/bildirim-onizleme?${q.toString()}`, { signal: kontrol.signal })
      .then((r) => (r.ok ? r.json() : { ogeler: [] }))
      .then((j: { ogeler?: OnizlemeOgesi[] }) => {
        const liste = Array.isArray(j.ogeler) ? j.ogeler.filter((o) => o && typeof o.baslik === "string") : [];
        setOgeler(liste.slice(0, 3));
      })
      .catch(() => { if (!kontrol.signal.aborted) setOgeler([]); });
    return () => kontrol.abort();
  }, [gorunur, onizlemeSehir]);

  /*
   * Reels gibi tam ekran bir sayfaya geçildiyse sessizce çekil
   * (ret sayılmaz). Kök sınıfı yeni sayfanın etkisinde ekleniyor;
   * kısa bir gecikmeyle bakılıyor.
   */
  useEffect(() => {
    if (!gorunurRef.current) return;
    const z = window.setTimeout(() => {
      const kok = document.documentElement.classList;
      if (kok.contains("kb-reels-modu") || kok.contains("kb-app-modu") || kok.contains("kb-bulten-modu")) {
        kapat(false);
      }
    }, 80);
    return () => window.clearTimeout(z);
  }, [yol, kapat]);

  /* Esc kapatır — başka bir pencere açık değilse */
  useEffect(() => {
    if (!gorunur) return;
    const tus = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || faz === "bekliyor") return;
      if (document.querySelector('[aria-modal="true"]:not([aria-hidden="true"])')) return;
      kapat(faz === "soru" || faz === "ios");
    };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, [gorunur, faz, kapat]);

  useEffect(() => () => {
    if (zamanlayici.current !== undefined) window.clearTimeout(zamanlayici.current);
  }, []);

  const sonucuIsle = useCallback((s: Awaited<ReturnType<typeof bildirimAc>>) => {
    if (!gorunurRef.current) return;
    if (zamanlayici.current !== undefined) window.clearTimeout(zamanlayici.current);
    if (s.ok) {
      if (!zorlaRef.current) hafizaYaz({ kez: 0, son: Date.now(), tamam: true });
      setFaz("tamam");
      zamanlayici.current = window.setTimeout(() => kapat(false), 2800);
      return;
    }
    if (s.durum === "engellendi") {
      /* Engellendiyse site bir daha soramıyor: davet de bir daha çıkmasın */
      if (!zorlaRef.current) hafizaYaz({ kez: 99, son: Date.now() });
      setFaz("engel");
      zamanlayici.current = window.setTimeout(() => kapat(false), 6500);
      return;
    }
    if (s.sessizEngel) {
      /* Tarayıcı pencereyi göstermedi: nereden açılacağı söyleniyor, pencere açık kalıyor */
      setFaz("sessiz");
      return;
    }
    if (!s.sebepKodu) {
      /* Okur izin penceresini cevapsız kapattı: ret say, sessizce çekil */
      kapat(true);
      return;
    }
    if (!zorlaRef.current) {
      const h = hafizaOku();
      hafizaYaz({ kez: h.kez + 1, son: Date.now() });
    }
    setSebep(sebepMetni(s.sebepKodu, sz));
    setFaz("hata");
    zamanlayici.current = window.setTimeout(() => kapat(false), 6500);
  }, [sz, kapat]);

  const izinVer = useCallback(() => {
    if (faz !== "soru") return;
    setFaz("bekliyor");
    const b = baglamOku();
    /*
     * Konu: haberin şehri ("Son dakika Kastamonu haberleri" dedik);
     * şehri yoksa anlamlı kategorisi. Cihazın şehri okurun seçtiği
     * şehir, seçmemişse haberin şehri.
     */
    const konular = b.sehirSlug ? [b.sehirSlug]
      : b.kategoriSlug && kategoriAnlamli(b) ? [b.kategoriSlug] : undefined;
    const secenek = {
      sehir: (sehirSecildi() ? sehir : null) || b.sehirSlug || sehir || null,
      dil: document.documentElement.lang || "tr",
      konular,
    };
    acmaSecenegiRef.current = secenek;
    /*
     * ⚠ `bildirimAc` İZNİ İLK SATIRDA İSTİYOR.
     *   Bu işleyici tıklamanın içinde; araya `await` girmeden
     *   çağrılıyor ki Safari ve Firefox pencereyi açsın.
     */
    void bildirimAc(secenek).then(sonucuIsle).catch(() => {
      if (!gorunurRef.current) return;
      setSebep(null);
      setFaz("hata");
      zamanlayici.current = window.setTimeout(() => kapat(false), 6500);
    });
  }, [faz, sehir, sonucuIsle, kapat]);

  /*
   * Sessiz engelden sonra okur adres çubuğundan izin verirse aynı
   * seçenekle (şehir konusu dahil) kayıt hemen tamamlanıyor.
   */
  useEffect(() => {
    if (!gorunur || faz !== "sessiz") return;
    return izinDegisinceIzle((izin) => {
      if (izin === "granted") {
        setFaz("bekliyor");
        void bildirimAc(acmaSecenegiRef.current).then(sonucuIsle);
      } else if (izin === "denied") {
        sonucuIsle({ ok: false, durum: "engellendi", sebepKodu: "engellendi" });
      }
    });
  }, [gorunur, faz, sonucuIsle]);

  if (!gorunur) return null;

  const baslikId = "kb-bd-baslik";
  const metinId = "kb-bd-metin";

  /* Pencere başlığı: şehir > anlamlı kategori > genel */
  let baslik: React.ReactNode = c.notifPromptTitle;
  if (baglam.sehir) {
    const [o, s] = bol(c.notifPromptTitleCity, "{sehir}");
    baslik = <>{o}<em>{baglam.sehir}</em>{s}</>;
  } else if (kategoriAnlamli(baglam)) {
    const [o, s] = bol(c.notifPromptTitleCat, "{kategori}");
    baslik = <>{o}<em>{baglam.kategori}</em>{s}</>;
  }

  /* Balonun kalın satırı: şehir adı ya da "Son dakika" */
  const kartBaslik = baglam.sehir || c.notifPromptSampleTitle;
  /* Sonuç ekranlarında balon dönmüyor */
  const balonDursun = faz === "tamam" || faz === "engel" || faz === "hata" || faz === "sessiz";

  return (
    <div
      className="kb-bd"
      data-cikis={cikiyor ? "" : undefined}
      data-faz={faz}
      role="dialog"
      aria-modal="false"
      aria-labelledby={baslikId}
      aria-describedby={metinId}
      style={{ "--kb-bd-alt": `${alt}px` } as React.CSSProperties}
    >
      <div className="kb-bd-sahne" role="img" aria-label={c.notifPromptPreview}>
        <BildirimBalonu
          ogeler={ogeler}
          kartBaslik={kartBaslik}
          uygulamaAdi={uygulamaAdi}
          simge={simge}
          simdi={c.notifPromptNow}
          ornek={c.notifPromptSampleText}
          durdu={balonDursun}
        />
      </div>

      <div className="kb-bd-alt-bolum">
      <div className="kb-bd-govde" aria-live="polite">
        {faz === "tamam" ? (
          <>
            <h2 id={baslikId} className="kb-bd-baslik kb-bd-sonuc">
              <span className="kb-bd-durum-ikon" aria-hidden><Icon name="check" size={16} /></span>
              {c.notifPromptDone}
            </h2>
            <p id={metinId} className="kb-bd-metin">{c.notifPromptDoneText}</p>
          </>
        ) : faz === "engel" || faz === "hata" || faz === "sessiz" ? (
          <>
            <h2 id={baslikId} className="kb-bd-baslik kb-bd-sonuc">
              <span className="kb-bd-durum-ikon kb-bd-durum-ikon--uyari" aria-hidden><Icon name="warn" size={16} /></span>
              {faz === "engel" ? c.notifPromptBlocked : faz === "sessiz" ? c.notifPromptQuietTitle : c.notifPromptFailed}
            </h2>
            <p id={metinId} className="kb-bd-metin">
              {faz === "engel" ? c.notifPromptBlockedText
                : faz === "sessiz" ? c.notifPromptQuietText
                  : (sebep ?? c.notifSubFailed)}
            </p>
            <div className="kb-bd-dugmeler">
              <button type="button" className="kb-bd-sonra" onClick={() => kapat(faz === "sessiz")}>
                {faz === "sessiz" ? c.notifPromptGotIt : c.notifPromptClose}
              </button>
            </div>
          </>
        ) : faz === "ios" ? (
          <>
            <span className="kb-bd-ust" aria-hidden><Icon name="bell" size={13} />{c.notifTitle}</span>
            <h2 id={baslikId} className="kb-bd-baslik">{c.notifPromptIosTitle}</h2>
            <p id={metinId} className="kb-bd-metin">{c.notifPromptIosText}</p>
            <ol className="kb-bd-adimlar">
              <li><span className="kb-bd-adim-ikon" aria-hidden><PaylasSimgesi /></span>{c.notifPromptIosStep1}</li>
              <li><span className="kb-bd-adim-ikon" aria-hidden><EkleSimgesi /></span>{c.notifPromptIosStep2}</li>
              <li><span className="kb-bd-adim-ikon" aria-hidden><Icon name="bell" size={13} /></span>{c.notifPromptIosStep3}</li>
            </ol>
            <div className="kb-bd-dugmeler">
              {appStoreUrl ? (
                <a className="kb-bd-izin" href={appStoreUrl} target="_blank" rel="noopener noreferrer"
                   onClick={() => kapat(false)}>
                  {c.notifPromptGetApp}
                </a>
              ) : null}
              <button type="button" className={appStoreUrl ? "kb-bd-sonra" : "kb-bd-izin"} onClick={() => kapat(true)}>
                {c.notifPromptGotIt}
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="kb-bd-ust" aria-hidden><Icon name="bell" size={13} />{c.notifTitle}</span>
            <h2 id={baslikId} className="kb-bd-baslik">{baslik}</h2>
            <p id={metinId} className="kb-bd-metin">{c.notifPromptText}</p>
            <div className="kb-bd-dugmeler">
              <button
                type="button"
                className="kb-bd-izin"
                onClick={izinVer}
                disabled={faz === "bekliyor"}
                aria-busy={faz === "bekliyor" || undefined}
              >
                {faz === "bekliyor"
                  ? <span className="kb-bd-donen" aria-hidden />
                  : <Icon name="bell" size={16} />}
                {faz === "bekliyor" ? c.notifOpening : c.notifPromptAllow}
              </button>
              <button
                type="button"
                className="kb-bd-sonra"
                onClick={() => kapat(true)}
                disabled={faz === "bekliyor"}
              >
                {c.notifPromptLater}
              </button>
            </div>
          </>
        )}
      </div>
      {/*
        ⚠ ÇARPI DÜĞMESİ YOK (okur: "Şimdi değil zaten var"). Her aşamanın
          kendi kapanışı var: soru → "Şimdi değil", iPhone → "Anladım",
          sonuçlar → "Kapat"/"Anladım", başarı kendiliğinden kapanıyor.
          Esc de kapatıyor.
      */}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM BALONU — iPhone'daki gibi tek balon

   ⚠ YENİSİ ÜSTTEN İNİYOR, ÖNCEKİ ARKAYA ÇEKİLİP SÖNÜYOR (iOS'ta
     üst üste gelen bildirim). Aynı anda en çok iki balon var.
   ⚠ EN ÇOK İKİ TUR (n × 2 geliş), sonunda en yeni haber önde
     kalıyor; okurken sürekli kıpırdamasın. Sekme arkadayken ve
     sonuç ekranlarında dönmüyor; hareket azaltılmışsa sabit.
   ⚠ HABERLER GELENE DEK örnek metin görünüyor (iskelet ve parıltı
     yok: parıltı her karede yeniden çiziliyordu).
   ══════════════════════════════════════════════════════════════ */

const GELIS_MS = 3200;

function BildirimBalonu({
  ogeler, kartBaslik, uygulamaAdi, simge, simdi, ornek, durdu,
}: {
  /** null: yükleniyor */
  ogeler: OnizlemeOgesi[] | null;
  kartBaslik: string;
  uygulamaAdi: string;
  simge: string;
  simdi: string;
  ornek: string;
  /** Sonuç ekranı: dönmesin */
  durdu: boolean;
}) {
  const [hareketsiz] = useState(azHareket);
  const [sira, setSira] = useState(0);

  const metinler = ogeler && ogeler.length ? ogeler.map((o) => o.baslik) : [ornek];
  const n = metinler.length;
  /* Liste değişince (haberler geldi, şehir değişti) baştan */
  const anahtar = ogeler === null ? "" : ogeler.map((o) => o.id).join("|");
  useEffect(() => { setSira(0); }, [anahtar]);

  useEffect(() => {
    if (hareketsiz || durdu || n < 2) return;
    const enCok = n * 2;
    const z = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setSira((k) => {
        if (k + 1 >= enCok) window.clearInterval(z);
        return Math.min(k + 1, enCok);
      });
    }, GELIS_MS);
    return () => window.clearInterval(z);
  }, [hareketsiz, durdu, n, anahtar]);

  const simdiki = metinler[sira % n] ?? ornek;
  const onceki = !hareketsiz && sira > 0 ? metinler[(sira - 1) % n] ?? null : null;

  return (
    <div className="kb-bd-balonlar" aria-hidden>
      {onceki !== null ? (
        <Balon key={`g${anahtar}-${sira - 1}`} durum="gidiyor" baslik={kartBaslik} metin={onceki}
               simdi={simdi} simge={simge} uygulamaAdi={uygulamaAdi} />
      ) : null}
      <Balon key={`g${anahtar}-${sira}`} durum={sira === 0 ? "ilk" : "geliyor"} baslik={kartBaslik}
             metin={simdiki} simdi={simdi} simge={simge} uygulamaAdi={uygulamaAdi} />
    </div>
  );
}

function Balon({
  durum, baslik, metin, simdi, simge, uygulamaAdi,
}: {
  durum: "ilk" | "geliyor" | "gidiyor";
  baslik: string;
  metin: string;
  simdi: string;
  simge: string;
  uygulamaAdi: string;
}) {
  return (
    <div className="kb-bd-balon" data-durum={durum}>
      <Simge src={simge} ad={uygulamaAdi} />
      <span className="kb-bd-balon-icerik">
        <span className="kb-bd-balon-ust">
          <span className="kb-bd-balon-baslik" dir="auto">{baslik}</span>
          <span className="kb-bd-balon-zaman">{simdi}</span>
        </span>
        <span className="kb-bd-balon-metin" dir="auto">{metin}</span>
      </span>
    </div>
  );
}

function Simge({ src, ad }: { src: string; ad: string }) {
  const [bozuk, setBozuk] = useState(false);
  return (
    <span className="kb-bd-simge" aria-hidden>
      {!bozuk ? (
        <img src={src} alt="" width={38} height={38} decoding="async" onError={() => setBozuk(true)} />
      ) : (
        <span>{ad.trim().charAt(0).toLocaleUpperCase("tr") || "K"}</span>
      )}
    </span>
  );
}

/* iOS Paylaş simgesi (kare + yukarı ok) */
function PaylasSimgesi() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V3M8 7l4-4 4 4" />
      <path d="M8 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-2" />
    </svg>
  );
}

/* Ana Ekrana Ekle simgesi (artılı kare) */
function EkleSimgesi() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}
