"use client";
import { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback } from "react";

/* ══════════════════════════════════════════════════════════════
   ÇOCUK MODU

   ┌─ ÜÇ DURUM, İZİN LİSTESİ ⚠️ (31) ──────────────────────────┐
   │   true  → yapay zekâ ya da editör "UYGUN" dedi → görünür     │
   │   false → "UYGUN DEĞİL" → örtülür ("uygun değil")            │
   │   null  → henüz değerlendirilmedi → örtülür ("incelenmedi")  │
   │                                                              │
   │ Çocuk modunda yalnız açıkça uygun denen haber görünür.       │
   │ Önce null "güvenli" sayılıyordu: yapay zekâ kapalıyken,      │
   │ kuyruktaki ya da hata alan haber (en çok son dakika)         │
   │ çocuk modunda açık kalıyordu. Örtü metni iki durumu ayırır;  │
   │ "uygun değil" demek yerine "henüz incelenmedi" der.          │
   └──────────────────────────────────────────────────────────────┘

   ┌─ SUNUCU VE İSTEMCİ UYUŞMAZLIĞI ⚠️ ────────────────────────┐
   │ Tercih `localStorage`'da. Sunucu onu bilemiyor; ilk çizimde │
   │ mod KAPALI varsayılıyor, sonra istemcide açılıyor. Doğrudan │
   │ okusaydık React "hydration mismatch" hatası verirdi.        │
   │                                                              │
   │ `hazir` bayrağı bu yüzden var: yerleşim oturana kadar örtü  │
   │ çizilmiyor, ekran zıplamıyor.                                │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

const ANAHTAR = "kb_cocuk";

interface Baglam {
  acik: boolean;
  hazir: boolean;
  degistir: () => void;
}

const Ctx = createContext<Baglam>({ acik: false, hazir: false, degistir: () => {} });

/*
 * 68: HER TÜKETİCİ KENDİ İLK ÇİZİMİNDE "HAZIR DEĞİL".
 * Akışlı sunucu çiziminde iç bölümler sağlayıcıdan SONRA hidrate olabiliyor; sağlayıcı o arada `hazir`ı açmışsa
 * bölümün ilk istemci çizimi sunucunun HTML'inden farklı çıkıyordu (örtü, kapak, uyarı) → React #418. Bileşen
 * kendi ilk çizimini sunucuyla aynı yapar, bağlanınca (boyamadan önce) gerçek durumla yeniden çizer; arada medya
 * CSS'le görünmez (<html data-cocuk>).
 */
export function useCocukModu(): Baglam {
  const c = useContext(Ctx);
  const [bagli, setBagli] = useState(false);
  useLayoutEffect(() => { setBagli(true); }, []);
  return bagli ? c : { acik: false, hazir: false, degistir: c.degistir };
}

export function CocukModuSaglayici({ children }: { children: React.ReactNode }) {
  const [acik, setAcik] = useState(false);
  const [hazir, setHazir] = useState(false);

  useEffect(() => {
    try {
      setAcik(localStorage.getItem(ANAHTAR) === "1");
    } catch { /* gizli sekmede depolama kapalı */ }
    setHazir(true);
  }, []);

  const degistir = useCallback(() => {
    setAcik((o) => {
      const y = !o;
      try { localStorage.setItem(ANAHTAR, y ? "1" : "0"); } catch { /* yok say */ }
      /*
       * Gövdeye işaret konuyor: CSS bazı yerlerde React'e
       * gerek kalmadan tepki verebiliyor (yazdırma, geçişler).
       */
      document.documentElement.dataset.cocuk = y ? "1" : "0";
      return y;
    });
  }, []);

  useEffect(() => {
    if (hazir) document.documentElement.dataset.cocuk = acik ? "1" : "0";
  }, [acik, hazir]);

  return (
    <Ctx.Provider value={{ acik, hazir, degistir }}>{children}</Ctx.Provider>
  );
}

/**
 * Bu haber çocuk modunda örtülmeli mi?
 *
 * @param guvenli  `article_ai.cocuk_guvenli` — true/false/null
 */
export function ortulmeli(acik: boolean, guvenli: boolean | null | undefined): boolean {
  // ⚠ İZİN LİSTESİ: yalnız AÇIKÇA `true` olan görünür; `null`/eksik değer örtülür.
  return acik && guvenli !== true;
}

/** Örtünün nedeni: açıkça "uygun değil" mi, yoksa henüz incelenmedi mi */
export function ortuNedeni(guvenli: boolean | null | undefined): "uygun_degil" | "incelenmedi" {
  return guvenli === false ? "uygun_degil" : "incelenmedi";
}
