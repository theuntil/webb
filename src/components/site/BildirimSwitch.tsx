"use client";

import { useCallback, useEffect, useState } from "react";
import {
  bildirimAc, bildirimKapat, bildirimDurumu, izinDegisinceIzle, DURUM_OLAYI, type BildirimDurumu,
} from "@/lib/bildirim";
import { useCity } from "./CityProvider";
import { useSozluk } from "@/i18n/SozlukBaglami";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { BildirimSebep } from "@/lib/bildirim";
import { MenuAnahtarSatiri } from "./MenuParcalari";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM ANAHTARI

   ┌─ DURUM BEŞ HÂLDE, ANAHTAR İKİ HÂLDE ⚠️ ───────────────────┐
   │ İlk hâlinde yalnızca aç/kapa vardı. Ama okurun karşısına  │
   │ çıkan durumlar beş tane: desteklenmiyor, iOS'ta ana       │
   │ ekrana eklenmeli, sunucuda anahtar yok, tarayıcıda        │
   │ engellenmiş, hazır. Hepsini "kapalı" göstermek, okurun    │
   │ anahtara basıp hiçbir şey olmadığını görmesi demekti.      │
   │                                                              │
   │ Artık her durum kendi cümlesini söylüyor ve basılamayan   │
   │ durumda anahtar hiç basılabilir görünmüyor.                │
   └──────────────────────────────────────────────────────────────┘

   ┌─ SUNUCUDA ÇİZİLMİYOR ⚠️ ───────────────────────────────────┐
   │ `Notification.permission` sunucuda yok. İlk çizimde durum  │
   │ bilinmiyor; `null` ile başlayıp etki içinde ölçülüyor.     │
   │ Aksi hâlde sunucu "kapalı" çiziyor, tarayıcı "açık" diyor  │
   │ ve React hidrasyon uyumsuzluğu veriyordu.                  │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/*
 * ⚠ ARTIK SABİT DEĞİL, SÖZLÜKTEN KURULUYOR.
 * Modül düzeyinde sabit bir harita sözlüğe erişemiyordu; harita
 * her çizimde sözlükten üretiliyor.
 */
function metinler(d: Dictionary): Record<BildirimDurumu, string> {
  return {
    desteklenmiyor: d.common.notifUnsupported,
    "anaekrana-ekle": d.common.notifAddToHome,
    yapilandirilmadi: d.common.notifDisabled,
    engellendi: d.common.notifNeedPermission,
    kapali: d.common.notifTitle,
    acik: d.common.notifOn,
  };
}

/*
 * ⚠ SEBEP ARTIK KOD OLARAK GELİYOR.
 * `bildirimAc` eskiden Türkçe bir cümle (`sebep`) döndürüyordu ve
 * burada olduğu gibi basılıyordu. Artık `sebepKodu` dönüyor;
 * cümleye çevirme işi — metni gösteren yer olduğu için — burada.
 */
/* Bildirim daveti de aynı cümleleri kullanıyor */
export function sebepMetni(kod: BildirimSebep, d: Dictionary): string {
  switch (kod) {
    case "sw-kayit": return d.common.notifSwFailed;
    case "engellendi": return d.common.notifDenied;
    case "abonelik": return d.common.notifSubFailed;
    case "push-servisi": return d.common.notifPushServiceOff;
    case "sunucu": return d.common.notifServerFailed;
  }
}

/** Anahtara basılabilir mi */
function basilabilir(d: BildirimDurumu | null): boolean {
  return d === "kapali" || d === "acik";
}

export default function BildirimSwitch({ etiket, gorunum }: {
  etiket?: boolean;
  /** 44: "satir" — mobil menüde Wise anahtar satırı (durum metni satırın altında) */
  gorunum?: "satir";
}) {
  const [durum, setDurum] = useState<BildirimDurumu | null>(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [uyari, setUyari] = useState<string | null>(null);
  const { slug: sehir } = useCity();
  const sz = useSozluk();
  const METIN = metinler(sz);

  useEffect(() => {
    let iptal = false;
    const olc = () => {
      void (async () => {
        const d = await bildirimDurumu();
        if (!iptal) setDurum(d);
      })();
    };
    olc();
    /*
     * Kendiliğinden eşitleme (izin ayarlardan açıldı) ya da başka bir
     * düğme durumu değiştirdiyse anahtar da tazeleniyor; yoksa "kapalı"
     * görünüp okuru ikinci kez açmaya zorluyordu.
     */
    window.addEventListener(DURUM_OLAYI, olc);
    const birak = izinDegisinceIzle(olc);
    return () => {
      iptal = true;
      window.removeEventListener(DURUM_OLAYI, olc);
      birak();
    };
  }, []);

  const degistir = useCallback(() => {
    if (calisiyor || !basilabilir(durum)) return;
    setCalisiyor(true);
    setUyari(null);
    void (async () => {
      if (durum === "acik") {
        const ok = await bildirimKapat();
        setDurum(ok ? "kapali" : "acik");
        if (!ok) setUyari(sz.common.notifTurnOffFailed);
      } else {
        const s = await bildirimAc({
          sehir: sehir || null,
          dil: document.documentElement.lang || "tr",
        });
        setDurum(s.durum);
        if (!s.ok && s.sebepKodu) setUyari(sebepMetni(s.sebepKodu, sz));
      }
      setCalisiyor(false);
    })();
  }, [calisiyor, durum, sehir, sz]);

  const acik = durum === "acik";
  const aktif = basilabilir(durum);

  if (gorunum === "satir") {
    return (
      <MenuAnahtarSatiri
        simge="bell"
        etiket={sz.common.notifTitle}
        alt={calisiyor ? sz.common.notifOpening : durum ? METIN[durum] : null}
        acik={acik}
        degis={degistir}
        devreDisi={!aktif}
        mesgul={calisiyor}
        uyari={uyari}
      />
    );
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 3 }}>
      <button
        type="button"
        onClick={degistir}
        disabled={!aktif || calisiyor}
        aria-pressed={acik}
        aria-label={acik ? sz.common.notifDisable : sz.common.notifEnable}
        title={durum ? METIN[durum] : sz.common.notifTitle}
        style={{
          display: "inline-flex", alignItems: "center",
          gap: etiket ? 10 : 7,
          height: 38, padding: etiket ? "0 14px" : "0 11px",
          borderRadius: 999, border: "none",
          cursor: aktif && !calisiyor ? "pointer" : "default",
          background: acik ? "rgba(190,30,45,.14)" : "transparent",
          color: acik ? "#be1e2d" : "inherit",
          /*
           * ⚠ `disabled` TEK BAŞINA GÖRSEL İPUCU VERMİYOR.
           *   Basılamayan anahtar normal görünüyordu; okur
           *   basıp hiçbir şey olmadığını görüyordu.
           */
          opacity: aktif ? (calisiyor ? 0.6 : 1) : 0.45,
          transition: "background .25s ease, color .25s ease, opacity .2s ease",
        }}
      >
        <span
          aria-hidden
          style={{
            position: "relative",
            width: 30, height: 17, borderRadius: 999, flexShrink: 0,
            background: acik ? "#be1e2d" : "var(--s3, rgba(128,128,128,.35))",
            transition: "background .28s cubic-bezier(.34,1.56,.64,1)",
          }}
        >
          <span
            style={{
              position: "absolute", top: 2.5, left: 2.5,
              width: 12, height: 12, borderRadius: "50%",
              background: "#fff",
              transform: `translateX(${acik ? 13 : 0}px)`,
              transition: "transform .3s cubic-bezier(.34,1.56,.64,1)",
            }}
          />
        </span>
        <span style={{
          fontSize: etiket ? 14.5 : 13, fontWeight: 600, whiteSpace: "nowrap",
        }}>
          {calisiyor ? sz.common.notifOpening : durum ? METIN[durum] : sz.common.notifTitle}
        </span>
      </button>

      {uyari && (
        <span style={{
          fontSize: 11.5, lineHeight: 1.35, color: "var(--tx2, #888)",
          maxWidth: 230, paddingLeft: etiket ? 14 : 11,
        }}>
          {uyari}
        </span>
      )}
    </span>
  );
}
