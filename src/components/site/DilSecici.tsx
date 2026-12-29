"use client";
import { useState } from "react";
import {
  dilKodlari, dilVar, dilAdi, dilBayragi, dilOneki, varsayilanDil, KANONIK_SEGMENTLER, yolParcasi,
  href, type Locale,
} from "@/i18n/config";
import Sheet from "@/components/ui/Sheet";
import Link from "next/link";

/* ══════════════════════════════════════════════════════════════
   DİL SEÇİCİ

   ┌─ TEK BİLEŞEN ⚠️ ──────────────────────────────────────────┐
   │ Header'da ve haber sayfasında iki ayrı dil düğmesi vardı;  │
   │ farklı davranıyorlardı. Aynı bileşen ikisinde de           │
   │ kullanılıyor artık.                                          │
   └──────────────────────────────────────────────────────────────┘

   ┌─ AYNI SAYFADA KALIYOR ⚠️ ─────────────────────────────────┐
   │ Eski kod yalnızca `/kategori/...` gibi ÖNEKLİ adresleri    │
   │ tanıyordu. Temiz adrese geçtikten sonra (`/egitim/haber`)  │
   │ eşleşme bulamıyor ve ana sayfaya atıyordu.                 │
   │                                                              │
   │ Artık yolun kendisi korunuyor, yalnızca dil öneki          │
   │ değişiyor. Bir haberdeyken dil değiştirince aynı haberin   │
   │ o dildeki hâli açılıyor.                                    │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/**
 * Düğmede gösterilecek bayrak.
 *
 * ⚠ DÖNEN BAYRAK KALDIRILDI.
 * Bayraklar üç saniyede bir değişiyordu; hangi dilde olduğunu
 * anlamak zorlaşıyor ve göz sürekli oraya kayıyordu.
 *
 * Basit kural: varsayılan dildeyken sıradaki dilin bayrağı ("çevir"),
 * başka dildeyken varsayılan dilin bayrağı ("geri dön"). Düğme ne
 * yapacağını gösteriyor, nerede olduğunu değil.
 * (yama 314: diller panelden; tek dil yayındaysa seçici hiç görünmüyor.)
 */
function karsiDil(locale: Locale): Locale {
  const v = varsayilanDil();
  if (locale !== v) return v;
  return dilKodlari().find((l) => l !== locale) ?? locale;
}

/** Bayrak yoksa (panelde seçilmemiş) dil kodu rozet olarak görünür */
function Bayrak({ dil, genislik, yukseklik }: { dil: Locale; genislik: number; yukseklik: number }) {
  const b = dilBayragi(dil);
  const kutu = {
    width: genislik, height: yukseklik, minWidth: genislik, maxWidth: genislik,
    borderRadius: 3, flexShrink: 0,
  } as const;
  if (!b) {
    return (
      <span
        aria-hidden
        style={{
          ...kutu, display: "inline-flex", alignItems: "center", justifyContent: "center",
          background: "var(--s2)", color: "var(--mu)", fontSize: Math.max(8, Math.round(yukseklik * 0.5)),
          fontWeight: 700, letterSpacing: 0.2, textTransform: "uppercase",
        }}
      >
        {dil}
      </span>
    );
  }
  return (
    <img
      src={`https://flagcdn.com/w40/${b}.png`}
      alt=""
      width={genislik}
      height={yukseklik}
      /* Satır içi boyut: üst kaptaki `img` kuralları ezmesin */
      style={{ ...kutu, objectFit: "cover" }}
    />
  );
}

export default function DilSecici({
  locale, etiket, boyut = 18,
}: {
  locale: Locale;
  etiket: string;
  boyut?: number;
}) {
  const [acik, setAcik] = useState(false);
  const diller = dilKodlari();
  const gosterilen = karsiDil(locale);

  /**
   * Hedef dildeki aynı sayfanın adresi.
   *
   * Yolu olduğu gibi taşıyor; yalnızca dil öneki değişiyor.
   * Kategori ve haber adresleri artık öneksiz olduğu için
   * segment eşleştirmeye gerek kalmadı.
   */
  function hedefAdres(hedef: Locale): string {
    if (typeof window === "undefined") return href(hedef, "home");

    const parts = window.location.pathname.split("/").filter(Boolean);
    if (dilVar(parts[0])) parts.shift();
    if (parts.length === 0) return href(hedef, "home");

    /*
     * Dile göre değişen segmentler (arama, video, sayfa…)
     * çevriliyor. Kategori ve haber adresleri değişmiyor.
     */
    for (const key of KANONIK_SEGMENTLER) {
      if (yolParcasi(locale, key) === parts[0]) {
        return href(hedef, key, parts.slice(1).join("/") || undefined);
      }
    }

    return `${dilOneki(hedef)}/${parts.join("/")}`;
  }

  if (diller.length < 2) return null;

  return (
    <>
      <button
        type="button"
        className="icon-btn"
        onClick={() => setAcik(true)}
        title={etiket}
        aria-label={etiket}
        style={{ position: "relative", overflow: "hidden" }}
      >

        <Bayrak dil={gosterilen} genislik={boyut + 4} yukseklik={boyut} />
      </button>

      <Sheet open={acik} onClose={() => setAcik(false)} title={etiket}>
        {/*
          ⚠ BAYRAK BOYUTU AÇIKÇA VERİLİYOR.
          `width`/`height` özniteliği yetmiyordu: bir üst kap
          `img { width: 100% }` gibi bir kural uygularsa bayrak
          100 piksele büyüyordu. Satır içi stil bunu keser.
        */}
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {diller.map((l) => {
            const secili = l === locale;
            return (
              <Link
                key={l}
                href={hedefAdres(l)}
                onClick={() => setAcik(false)}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "11px 12px", borderRadius: 16,
                  background: secili ? "var(--s2)" : "transparent",
                  color: "inherit", textDecoration: "none",
                }}
              >

                <Bayrak dil={l} genislik={24} yukseklik={18} />
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span
                    style={{
                      display: "block", fontSize: 14.5,
                      fontWeight: secili ? 700 : 500,
                    }}
                  >
                    {dilAdi(l)}
                  </span>
                </span>
                {secili && (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2.6"
                    strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m5 13 4 4L19 7" />
                  </svg>
                )}
              </Link>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}
