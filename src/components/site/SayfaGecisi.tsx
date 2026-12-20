"use client";
import { ViewTransition, type ReactNode } from "react";
import { useSelectedLayoutSegments } from "next/navigation";

/* ══════════════════════════════════════════════════════════════
   SAYFA GEÇİŞİ (54) — hızlı ve yumuşak çapraz geçiş

   React'in <ViewTransition>'ı tarayıcının View Transitions API'siyle
   çalışıyor: eski sayfanın GÖRÜNTÜSÜ yerinde kalıyor, yeni sayfa
   üstünde 180 ms'de beliriyor; eskisi 80 ms sonra 140 ms'de siliniyor
   (toplam ~220 ms; kimlik.css › "Sayfa geçişi"). Üst bilgi, alt
   sekme çubuğu, yan reklam şeritleri ve alt bilgi bu sınırın DIŞINDA
   (düzende): canlı, kıpırdamıyor. Üst bilgi ve alt sekme geçiş
   sürerken kendi katmanında, en üstte (kaydırılmış eski sayfanın
   görüntüsü yapışkan üst bilginin üstüne çizilmesin). İçerik
   iskeletle geldiyse iskelet de yumuşakça siliniyor (IskeletGecisi).

   ┌─ 53'TEKİ GÖRSEL TİTREMESİ GERİ GELMEMELİ ⚠️ ──────────────────┐
   │ 53'te sayfa saydamlıktan açılıyordu (.kb-gecis, CSS animasyonu): │
   │ önceki sayfada görünen görsel bir an kaybolup geri geliyordu.   │
   │ Burada DOM öğelerinin saydamlığına dokunulmuyor; yalnız         │
   │ tarayıcının çizdiği iki görüntü (eski/yeni) arasında geçiş var. │
   │ Yeni görüntü eskinin ÜSTÜNDE ve eski, yeni neredeyse tam        │
   │ görünür olana dek tam opak kalıyor: iki sayfada aynı yerde      │
   │ duran şey geçiş boyunca sabit görünüyor (saydamlık çukuru yok). │
   └──────────────────────────────────────────────────────────────────┘

   ⚠ ANAHTAR: SEÇİLİ YOL PARÇALARI (adres değil).
   Next şablonu yalnız ilk alt parça değişince yeniden kuruyor (haber →
   ana sayfa); iki haber, iki kategori ya da iki hizmet sayfası arasında
   şablon aynı kalıyordu ve geçiş olmazdı. `usePathname` anahtar
   yapılamaz: giriş ↔ kayıt ekranı adresi `history.replaceState` ile
   değiştiriyor — sayfa baştan kurulup form durumu kaybolurdu. Yol
   parçaları yalnız gerçek gezinmede değişiyor; sorgu (?week=, ?q=)
   değişince geçiş ve yeniden kurulum yok.

   Geri/ileri tuşu (popstate) React'te geçiş başlatmıyor: anında.
   Hareket azaltma tercihinde animasyon yok (globals.css).
   ══════════════════════════════════════════════════════════════ */

export default function SayfaGecisi({ children }: { children: ReactNode }) {
  const anahtar = useSelectedLayoutSegments().join("/");
  return (
    <ViewTransition key={anahtar} enter="kb-sayfa-gir" exit="kb-sayfa-cik" update="none" share="none" default="none">
      <div className="kb-gecis">{children}</div>
    </ViewTransition>
  );
}
