"use client";
import { useEffect, useRef, useState } from "react";
import { SonDakikaTurContext } from "./sd-tur";

/**
 * DÖNÜŞÜMLÜ ŞERİT — piyasa ↔ son dakika
 *
 * Header'ın en üstündeki tek satır iki içerik arasında beş
 * saniyede bir geçiyor. İkisini yan yana koymak için yer yok;
 * alt alta koymak header'ı iki kat uzatırdı.
 *
 * ┌─ GEÇİŞ NEDEN ÇAPRAZ SOLMA ⚠️ ──────────────────────────────┐
 * │ Kaydırarak geçiş (slide) denendiğinde iki sorun çıkıyor:   │
 * │  · masaüstü şeridi KENDİSİ zaten yatay akıyor; üstüne      │
 * │    yatay bir geçiş binince hareket okunamaz hâle geliyor   │
 * │  · mobilde şerit parmakla kaydırılabilir, yatay geçiş o    │
 * │    jestle çakışıyor                                          │
 * │                                                              │
 * │ Çapraz solma (eski sönerken yeni belirir) her iki durumda  │
 * │ da sakin duruyor ve 260 ms'de bitiyor — "hızlı ama güzel". │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ İKİ KATMAN ÜST ÜSTE DURUYOR ⚠️ ──────────────────────────┐
 * │ Geçiş sırasında ikisi birden görünür olmalı, yoksa şerit  │
 * │ bir an boş kalıp header "zıplıyor". Bu yüzden ikisi de     │
 * │ `grid` ile AYNI hücreye konuyor: yükseklik ikisinin        │
 * │ büyüğü kadar sabit kalıyor ve hiç kayma olmuyor.           │
 * │                                                              │
 * │ Görünmeyen katman `visibility: hidden` ile erişilebilirlik │
 * │ ağacından ve sekme sırasından çıkıyor — ekran okuyucu iki  │
 * │ şeridi birden okumuyor, görünmeyen bağlantılara TAB ile    │
 * │ gidilemiyor.                                                 │
 * └──────────────────────────────────────────────────────────────┘
 */
export default function SeritDonusumlu({
  piyasa, sonDakika, sureMs = 5000,
}: {
  piyasa: React.ReactNode;
  sonDakika: React.ReactNode;
  sureMs?: number;
}) {
  /* İkisinden biri yoksa dönüşüm yok; olan sabit duruyor. */
  const tekBasina = !piyasa || !sonDakika;

  const [haberde, setHaberde] = useState(false);
  /* Son dakika şeridine "yeni tur" sinyali — sıradaki başlığa geçsin */
  const [tur, setTur] = useState(0);
  const durdu = useRef(false);

  useEffect(() => {
    if (tekBasina) return;

    /*
     * ⚠ SEKME ARKA PLANDAYKEN SAYMIYOR.
     * Arka planda zamanlayıcılar kısılıyor ve sekmeye dönünce
     * birikmiş geçişler üst üste tetikleniyordu; şerit bir anda
     * iki kez atlıyordu. Sayfa gizliyken duruyor, görünür olunca
     * baştan başlıyor.
     */
    let z: ReturnType<typeof setInterval> | null = null;

    const basla = () => {
      if (z) return;
      z = setInterval(() => {
        if (durdu.current) return;
        setHaberde((v) => {
          /* Haber şeridine her GİRİŞTE sıradaki başlığa geç */
          if (!v) setTur((t) => t + 1);
          return !v;
        });
      }, sureMs);
    };
    const dur = () => { if (z) { clearInterval(z); z = null; } };

    const gorunurluk = () => (document.hidden ? dur() : basla());
    gorunurluk();
    document.addEventListener("visibilitychange", gorunurluk);

    return () => {
      dur();
      document.removeEventListener("visibilitychange", gorunurluk);
    };
  }, [tekBasina, sureMs]);

  /*
   * ⚠ İŞARET TEK İÇERİKTE DE BASILIYOR.
   * Burada doğrudan `<>{piyasa ?? sonDakika}</>` dönüyordu ve
   * `data-serit-donusumlu` işareti DOM'a hiç girmiyordu. Şeridin
   * basıldığını doğrulamak isteyen test (ve hata ararken DOM'a
   * bakan kişi) şeridi bulamıyordu — "basılmıyor" sanılıyordu.
   * İşaret her iki durumda da duruyor; `data-tek` hangi durumda
   * olduğunu söylüyor.
   */
  if (tekBasina) {
    return (
      <div data-serit-donusumlu data-tek="true" style={{ minWidth: 0 }}>
        {piyasa ?? sonDakika}
      </div>
    );
  }

  /*
   * ⚠ İMLEÇ ÜSTÜNDEYKEN BEKLİYOR.
   * Okur bir başlığı okumaya ya da tıklamaya çalışırken şeridin
   * altından kayması en sinir bozucu davranış. İmleç şeridin
   * üstündeyken geçiş duruyor.
   */
  const katman = (gorunur: boolean, cocuk: React.ReactNode) => (
    <div
      style={{
        gridArea: "1 / 1",
        opacity: gorunur ? 1 : 0,
        visibility: gorunur ? "visible" : "hidden",
        transition: "opacity .26s ease",
        minWidth: 0,
      }}
    >
      {cocuk}
    </div>
  );

  return (
    <div
      data-serit-donusumlu
      onMouseEnter={() => { durdu.current = true; }}
      onMouseLeave={() => { durdu.current = false; }}
      style={{ display: "grid", minWidth: 0 }}
    >
      {katman(!haberde, piyasa)}
      {katman(haberde, (
        <SonDakikaTurContext.Provider value={tur}>
          {sonDakika}
        </SonDakikaTurContext.Provider>
      ))}
    </div>
  );
}

/*
 * ⚠ `TurTasiyici` KALDIRILDI — GERİ EKLEMEYİN.
 * Serileştirilmiş (RSC) bir öğeyi `<el.type {...props} />` ile
 * yeniden kurmak yeni özelliği taşımıyordu; sayaç çocuğa hiç
 * ulaşmıyor ve mobilde şerit hiç ilerlemiyordu. Yerine bağlam
 * kullanılıyor (`sd-tur.ts`).
 */
