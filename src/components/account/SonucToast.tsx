"use client";
import { useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { useSozluk } from "@/i18n/SozlukBaglami";
import type { Dictionary } from "@/i18n/get-dictionary";

/* ══════════════════════════════════════════════════════════════
   KAYDETME SONUCU BİLDİRİMİ

   Adres çentiğinden okunuyor: `#kb=yayinlandi`.

   ⚠ NEDEN ÇENTİK?
   Kaydetme sonrası sayfa değişiyor; durumu React durumunda
   taşıyamıyoruz. Sorgu dizesi kullanılsaydı adres çubuğunda
   kalırdı ve okur sayfayı yenilediğinde bildirim tekrar
   çıkardı. Çentik okunduktan sonra siliniyor.

   ⚠ MEVCUT TOAST SİSTEMİ KULLANILIYOR.
   Projede zaten `useToast()` var; ayrı bir bildirim altyapısı
   kurmak ikisinin üst üste çıkmasına yol açardı.
   ══════════════════════════════════════════════════════════════ */

/*
 * ⚠ METİNLER SÖZLÜKTEN — HARİTA ARTIK İŞLEV.
 * Modül düzeyinde sabit nesne sözlüğe erişemiyordu; harita
 * çizim sırasında `dict` ile kuruluyor.
 */
const metinler = (
  d: Dictionary,
): Record<string, { yazi: string; tur: "success" | "info" | "error" }> => ({
  yayinlandi:  { yazi: d.panel.resPublished, tur: "success" },
  beklemede:   { yazi: d.panel.resPending, tur: "info" },
  guncellendi: { yazi: d.panel.resUpdated, tur: "success" },
  /* Yazar doğrudan yayın yetkisi olmadan taslak kaydettiğinde */
  taslakta:    { yazi: d.panel.resDraft, tur: "info" },
  ceviri_kaydedildi: { yazi: d.panel.resTranslation, tur: "success" },
  degisiklik_bekliyor: {
    yazi: d.panel.resEditPending,
    tur: "info",
  },
  sifre_degisti: { yazi: d.profile.passwordChanged, tur: "success" },
  hata: { yazi: d.common.errorTitle, tur: "error" },
});

export default function SonucToast() {
  const toast = useToast();
  const d = useSozluk();

  useEffect(() => {
    function oku() {
      const h = window.location.hash;
      if (!h.startsWith("#kb=")) return;

      const m = metinler(d)[h.slice(4)];
      if (!m) return;

      toast.toast(m.yazi, m.tur);

      /* Yenilemede tekrar çıkmasın */
      history.replaceState(
        null, "",
        window.location.pathname + window.location.search,
      );
    }

    oku();
    window.addEventListener("hashchange", oku);
    return () => window.removeEventListener("hashchange", oku);
  }, [toast, d]);

  return null;
}
