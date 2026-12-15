"use client";
import { useMemo, useState } from "react";
import type { MediaRow } from "@/lib/types";
import { pickImage } from "@/lib/media";
import Gallery from "@/components/article/Gallery";
import { useSozluk } from "@/i18n/SozlukBaglami";
import type { KonuMedyaOkur } from "@/lib/queries";

/* ══════════════════════════════════════════════════════════════
   KONUNUN GÖRSEL ARŞİVİ

   ┌─ HABER GALERİSİ YENİDEN KULLANILIYOR ⚠️ ──────────────────┐
   │ Tam ekran görüntüleyici (`article/Gallery`) klavye okları, │
   │ dokunmatik kaydırma, küçük resim şeridi ve açıklama satırı │
   │ taşıyor. Konu için ikinci bir görüntüleyici yazmak aynı    │
   │ davranışın iki ayrı kopyasını bakmak demekti.               │
   │                                                              │
   │ Bedeli: konu medyası `MediaRow` biçimine ÇEVİRİLİYOR.      │
   │ `konu_medya` tablosu daha sade (varyant yok, video yok).    │
   │                                                              │
   │ ⚠ `variants: { direct: true }` İŞARETİ ŞART.               │
   │   `pickImage` o işareti görmezse anahtarı KLASÖR sanıp     │
   │   sonuna `/card.avif` ekliyor ve bütün görseller 404       │
   │   veriyor (bkz. `lib/media.ts` → "PANELDEN YÜKLENEN        │
   │   MEDYA"). Konu medyası her zaman tek dosya.                │
   └──────────────────────────────────────────────────────────────┘

   ┌─ IZGARA MI ŞERİT Mİ ⚠️ ───────────────────────────────────┐
   │ Dosya arşivi onlarca kare taşıyabiliyor. Yatay şerit       │
   │ denendi: masaüstünde ekranın yarısı boş kalıyor,           │
   │ telefonda okur şeridi hiç kaydırmıyordu. Izgara hepsini    │
   │ bir bakışta gösteriyor; sekizden fazlası "tümünü gör" ile  │
   │ açılıyor ki sayfa haber listesini gömmesin.                 │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

const ILK_GOSTERIM = 8;

export default function KonuGaleri({ medya }: { medya: KonuMedyaOkur[] }) {
  const d = useSozluk();
  const [acik, setAcik] = useState(false);
  const [indeks, setIndeks] = useState(0);
  const [hepsi, setHepsi] = useState(false);

  const satirlar = useMemo<MediaRow[]>(
    () => medya.map((m, i) => ({
      id: `konu-${i}`,
      article_id: "",
      type: "image" as const,
      sort_order: i,
      storage_key: m.storage_key,
      poster_key: null,
      variants: { direct: true },
      width: m.width,
      height: m.height,
      blurhash: null,
      dominant_color: null,
      duration_sec: null,
      caption: m.baslik,
      credit: m.aciklama,
    })),
    [medya],
  );

  if (satirlar.length === 0) return null;

  const gorunen = hepsi ? satirlar : satirlar.slice(0, ILK_GOSTERIM);
  const kalan = satirlar.length - gorunen.length;

  return (
    <section style={{ marginBottom: 30 }}>
      <div
        style={{
          display: "flex", alignItems: "baseline", gap: 10,
          marginBottom: 12, flexWrap: "wrap",
        }}
      >
        <h2 style={{ fontSize: "clamp(17px, 2.4vw, 21px)", fontWeight: 800, margin: 0 }}>
          {d.konu.archive}
        </h2>
        <span style={{ fontSize: 13, color: "var(--mu)" }}>
          {d.konu.gallery.replace("{n}", String(satirlar.length))}
        </span>
      </div>

      <ul
        style={{
          display: "grid",
          /*
           * ⚠ `auto-fill` + `minmax`: SABİT SÜTUN SAYISI YOK.
           *   Dört sütun sabitlenince telefonda kareler 80 px'e
           *   düşüyor ve içindeki kimse seçilemiyordu.
           */
          gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
          gap: 10,
          listStyle: "none", margin: 0, padding: 0,
        }}
      >
        {gorunen.map((m, i) => {
          const adres = pickImage(m, "card");
          return (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => { setIndeks(i); setAcik(true); }}
                aria-label={m.caption ?? d.konu.openPhoto}
                style={{
                  display: "block", width: "100%", aspectRatio: "4 / 3",
                  border: 0, padding: 0, cursor: "pointer",
                  borderRadius: 14, overflow: "hidden",
                  background: "var(--s2)",
                }}
              >
                {adres && (
                  <img
                    src={adres} alt={m.caption ?? ""} loading="lazy"
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                )}
              </button>
              {m.caption && (
                <span
                  style={{
                    marginTop: 5, fontSize: 12,
                    color: "var(--mu)", lineHeight: 1.45,
                    /*
                     * ⚠ `display: "block"` DEĞİL `-webkit-box`.
                     *   İki satırdan uzun açıklama ızgarayı
                     *   bozuyordu; kırpma yalnızca bu kutu
                     *   modeliyle çalışıyor.
                     */
                    display: "-webkit-box",
                    overflow: "hidden",
                    WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
                  }}
                >
                  <bdi>{m.caption}</bdi>
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {kalan > 0 && (
        <button
          type="button"
          onClick={() => setHepsi(true)}
          style={{
            marginTop: 12, padding: "9px 18px", borderRadius: 999,
            border: "1px solid var(--bd)", background: "transparent",
            color: "inherit", fontSize: 13.5, fontWeight: 700, cursor: "pointer",
          }}
        >
          {/*
            ⚠ "2 görsel" DEĞİL "2 görsel daha".
              `gallery` anahtarı bir SAYI etiketi ("10 görsel");
              düğmede o metin bir eylem gibi okunmuyordu —
              yöneticinin değil okurun ekranı, "2 görsel" yazan
              bir düğme ne yapacağını söylemiyor.
          */}
          {d.konu.morePhotos.replace("{n}", String(kalan))}
        </button>
      )}

      <Gallery
        media={satirlar}
        open={acik}
        index={indeks}
        onClose={() => setAcik(false)}
        onIndex={setIndeks}
      />
    </section>
  );
}
