"use client";

import { useEffect } from "react";
import { nextIcHatasiMi } from "@/lib/next-hata";
import { useSozluk } from "@/i18n/SozlukBaglami";

/* ══════════════════════════════════════════════════════════════
   HATA SINIRI

   ┌─ NEDEN GEREKLİ ⚠️ ─────────────────────────────────────────┐
   │ Bu dosya yokken çizim sırasında oluşan bir hata Next.js'in │
   │ ham ekranına düşüyordu:                                     │
   │   "Application error: a client-side exception has occurred" │
   │                                                              │
   │ Okur ne olduğunu anlamıyor, geri dönecek bir bağlantı da   │
   │ bulamıyordu.                                                 │
   └──────────────────────────────────────────────────────────────┘

   ⚠ `reset` ÖNCE DENENİYOR.
   Geçici bir hata (ağ kesintisi, yarım yüklenen veri) yeniden
   denemeyle geçiyor; sayfayı tamamen yenilemeye gerek yok.
   ══════════════════════════════════════════════════════════════ */

export default function Hata({
  error, reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  /*
   * ┌─ 404 BURAYA DÜŞMEMELİ ⚠️ ──────────────────────────────────┐
   * │ `notFound()` özel bir hata fırlatıyor. Hata sınırı onu   │
   * │ yakalayınca okur 404 yerine "bir şeyler ters gitti"      │
   * │ ekranını görüyordu.                                        │
   * │                                                              │
   * │ ⚠ DENETİM ESKİ DİJESTE BAKIYORDU: `"NEXT_NOT_FOUND"`.    │
   * │ Next 15'te dijest `"NEXT_HTTP_ERROR_FALLBACK;404"` oldu  │
   * │ ve denetim hiç tutmuyordu. Artık `nextIcHatasiMi`        │
   * │ ÖNEKLERE bakıyor; yönlendirme ve dinamik veri hataları   │
   * │ da yakalanıyor (onlar da buraya düşmemeli).              │
   * └──────────────────────────────────────────────────────────────┘
   */
  const d = useSozluk();
  const icHata = nextIcHatasiMi(error);

  /*
   * ⚠ `useEffect` KOŞULSUZ ÇAĞRILIYOR.
   * Fırlatma işlemi eskiden hook'lardan ÖNCE yapılıyordu;
   * React'in hook sırası kuralını bozuyor ve eslint
   * `react-hooks/rules-of-hooks` uyarısı veriyordu. Artık
   * hook her zaman çalışıyor, fırlatma aşağıda.
   */
  useEffect(() => {
    if (icHata) return;
    /*
     * ⚠ SUNUCU GÜNLÜĞÜNE DÜŞMÜYOR.
     * İstemci hatası yalnızca tarayıcıda görünüyor; `digest`
     * sunucu kaydıyla eşleştirmeye yarıyor.
     */
    console.error("[SAYFA HATASI]", error.digest ?? "", error.message);
  }, [error, icHata]);

  /* Next'in kendi akış hatası: ona geri ver, 404/yönlendirme çizilsin */
  if (icHata) throw error;

  return (
    <main
      style={{
        minHeight: "60vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        padding: "48px 24px",
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>
        {d.common.errorTitle}
      </h1>

      <p style={{ color: "var(--muted)", fontSize: 15, margin: 0, maxWidth: 420 }}>
        {d.common.errorBody}
      </p>

      <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
        <button
          onClick={reset}
          style={{
            padding: "11px 22px",
            borderRadius: 999,
            border: "none",
            background: "var(--fg)",
            color: "var(--bg)",
            fontSize: 15,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {d.common.retry}
        </button>

        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- hata sınırında TAM yeniden yükleme bilinçli: bozulan istemci durumu taşınmasın */}
        <a
          href="/"
          style={{
            padding: "11px 22px",
            borderRadius: 999,
            border: "1px solid var(--bd)",
            fontSize: 15,
            fontWeight: 600,
            textDecoration: "none",
            color: "inherit",
          }}
        >
          {d.common.home}
        </a>
      </div>

      {/* Destek istenirse bu kod işe yarıyor */}
      {error.digest && (
        <code style={{ fontSize: 11.5, color: "var(--muted2)", marginTop: 6 }}>
          {error.digest}
        </code>
      )}
    </main>
  );
}
