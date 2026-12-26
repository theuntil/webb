"use client";
import { useState } from "react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";

/* ══════════════════════════════════════════════════════════════
   BÜLTEN SONUÇ EKRANI

   Onay ve çıkış sayfalarının ortak gövdesi. İki sayfa da aynı
   şeyi çiziyordu; tek yerde durması, birinin diğerinden farklı
   görünmeye başlamasını engelliyor.

   ┌─ ÇIKIŞ SAYFASI "GERİ AL" SUNUYOR ⚠️ ──────────────────────┐
   │ Çıkış bağlantısı GET ve tek tık: çıkmak isteyene ikinci   │
   │ bir engel koymak hem yanlış hem de "spam" işaretlenmenin  │
   │ en hızlı yolu. Ama tek tık YANLIŞLIKLA da tıklanır —      │
   │ üstelik kurumsal posta tarayıcıları maildeki bağlantıları │
   │ okura göstermeden açabiliyor. O zaman abone hiç           │
   │ dokunmadan listeden düşüyor ve bunu hiç öğrenemiyor.       │
   │                                                              │
   │ Çözüm: çıkış anında olsun, ama ekranda tek tıkla geri      │
   │ alınabilsin. Geri alma POST (bkz. /api/bulten/geri).       │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
export default function BultenSonuc({
  ok, baslik, metin, eylemAdres, eylemEtiket,
  geriToken, geriEtiket, geriBasarili, geriHata, zatenCikmisti,
}: {
  ok: boolean;
  baslik: string;
  metin: string;
  eylemAdres: string;
  eylemEtiket: string;
  /** Yalnızca çıkış sayfasında dolu. */
  geriToken?: string;
  geriEtiket?: string;
  geriBasarili?: string;
  geriHata?: string;
  /**
   * Okur ZATEN çıkmıştı, bu tık bir şeyi değiştirmedi.
   *
   * ⚠ O ZAMAN "geri al" SESSİZ BİR BAĞLANTI DEĞİL.
   *   Yeni çıkanda sessiz kalmak doğru: kimseye "emin misin"
   *   baskısı yapılmıyor. Ama aylar önce çıkmış biri bu sayfaya
   *   geldiyse aradığı şey tam da geri dönmek; onu altta soluk
   *   bir yazıya gömmek yardım etmiyor.
   */
  zatenCikmisti?: boolean;
}) {
  const [durum, setDurum] = useState<"bos" | "gidiyor" | "tamam" | "hata">("bos");

  async function geriAl() {
    if (!geriToken) return;
    setDurum("gidiyor");
    try {
      const y = await fetch("/api/bulten/geri", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: geriToken }),
      });
      const j = (await y.json()) as { ok?: boolean };
      setDurum(j.ok ? "tamam" : "hata");
    } catch {
      setDurum("hata");
    }
  }

  const geriGeldi = durum === "tamam";
  const olumlu = geriGeldi || ok;

  return (
    <>
      {/*
        ⚠ KART, ÇIPLAK METİN DEĞİL. Önceki sürüm boş bir sayfanın
          ortasında duran metindi; mail'den gelen okur "doğru yere
          mi geldim" diye tereddüt ediyordu. Kart, sayfanın geri
          kalanıyla aynı dili konuşuyor.
      */}
      {/*
        ⚠ DIŞ SARMALAYICI YOK. Dikey ortalama ve logo artık
          `BultenKabuk` işinde; burada iki kez `minHeight:100dvh`
          olsaydı sayfa ekranın iki katı olur ve kayardı.
      */}
      <div style={{
        width: "100%", textAlign: "center",
        background: "var(--s1)", border: "1px solid var(--bd-kart)",
        borderRadius: 28, padding: "36px 26px 28px",
      }}>
        {/*
          ⚠ "ZATEN ÇIKMIŞSIN" YEŞİL ONAY İŞARETİ ALMIYOR.
            Yeşil tik "işlem başarılı" diyor; oysa o tıkta hiçbir
            şey olmadı ve okurun durumu zaten istemediği durum.
            Nötr bir zarf, hâli olduğu gibi anlatıyor.
        */}
        <span style={{
          width: 72, height: 72, borderRadius: 999, margin: "0 auto 22px",
          display: "grid", placeItems: "center",
          background: zatenCikmisti ? "var(--s2)"
            : olumlu ? "color-mix(in srgb, var(--ac2) 14%, transparent)"
              : "color-mix(in srgb, var(--dn) 12%, transparent)",
          color: zatenCikmisti ? "var(--mu)" : olumlu ? "var(--ac2)" : "var(--dn)",
          transition: "background .2s, color .2s",
        }}>
          <Icon
            name={zatenCikmisti && !geriGeldi ? "mail" : olumlu ? "verified" : "warn"}
            size={34}
          />
        </span>

        <h1 style={{ fontSize: 25, fontWeight: 800, letterSpacing: "-.02em", lineHeight: 1.25 }}>
          {geriGeldi ? (geriBasarili ?? baslik) : baslik}
        </h1>
        <p style={{
          fontSize: 15.5, color: "var(--mu)", marginTop: 12, lineHeight: 1.65,
        }}>
          {geriGeldi ? "" : metin}
        </p>

        <Link href={eylemAdres} style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          marginTop: 26, minHeight: 50, padding: "0 24px",
          borderRadius: 18, background: "var(--tx)", color: "var(--bg)",
          fontSize: 15.5, fontWeight: 700,
        }}>{eylemEtiket}</Link>

        {/*
          ⚠ GERİ ALMA İKİNCİL KALIYOR. Asıl eylem "siteye dön";
            geri alma sessiz bir metin bağlantısı. Çıkmak isteyen
            okura "emin misin" baskısı yapmıyor, yanlışlıkla
            tıklayana da yol bırakıyor.
        */}
        {geriToken && !geriGeldi && (
          <div style={{ marginTop: 18, minHeight: 22 }}>
            {durum === "hata" ? (
              <span style={{ fontSize: 13.5, color: "var(--dn)" }}>{geriHata}</span>
            ) : zatenCikmisti ? (
              <button
                type="button"
                onClick={() => void geriAl()}
                disabled={durum === "gidiyor"}
                className="field"
                style={{
                  width: "100%", minHeight: 48, cursor: "pointer",
                  fontSize: 15, fontWeight: 700, color: "var(--tx)",
                  opacity: durum === "gidiyor" ? .5 : 1,
                  transition: "opacity .18s",
                }}
              >{geriEtiket}</button>
            ) : (
              <button
                type="button"
                onClick={() => void geriAl()}
                disabled={durum === "gidiyor"}
                style={{
                  border: 0, background: "none", font: "inherit", cursor: "pointer",
                  fontSize: 13.5, color: "var(--mu)", textDecoration: "underline",
                  textUnderlineOffset: 3, opacity: durum === "gidiyor" ? .5 : 1,
                }}
              >{geriEtiket}</button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
