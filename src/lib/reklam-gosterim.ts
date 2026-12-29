"use client";
import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/* ══════════════════════════════════════════════════════════════
   REKLAM GÖSTERİMİ (yama 350 · 70)

   Panelde "Gösterim" ve CTR hep 0'dı: hiçbir istemci ekranda
   görünen reklamı bildirmiyordu. Artık kayan şerit, bant ve
   yerleşim reklamı ekranda görününce `reklam_gosterildi` çağrılır.

   ⚠ ÇİFT SAYIM YOK. Sunucu aynı kişiyi (oturum ya da adres +
   tarayıcı özeti) aynı reklamda 30 dakikada bir sayar. Bu sekme
   de aynı reklamı 30 dakikada bir bildirir (gereksiz istek
   gitmesin); aynı anda görünenler tek istekte gider.

   ⚠ GÖRÜNMEYEN SÜRÜM SAYILMAZ. Şeridin dikey ve yatay sürümü
   ikisi de HTML'de, biri CSS ile gizli: gizli öğe ekrana hiç
   girmediği için bildirilmez.
   ══════════════════════════════════════════════════════════════ */

const SURE_MS = 30 * 60 * 1000;
const ANAHTAR = "kb_kg_gosterim";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Sunucunun tek istekte kabul ettiği en çok kimlik */
const TEK_ISTEK = 30;

const bekleyen = new Set<string>();
let zamanlayici: ReturnType<typeof setTimeout> | null = null;

function gecmisOku(): Record<string, number> {
  try {
    const ham: unknown = JSON.parse(window.sessionStorage.getItem(ANAHTAR) ?? "{}");
    return ham && typeof ham === "object" && !Array.isArray(ham) ? (ham as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function gecmisYaz(gecmis: Record<string, number>): void {
  try {
    window.sessionStorage.setItem(ANAHTAR, JSON.stringify(gecmis));
  } catch {
    /* özel kip: yalnız sunucunun 30 dakikalık kuralı kalır */
  }
}

function gonder(): void {
  zamanlayici = null;
  const liste = [...bekleyen].slice(0, TEK_ISTEK);
  for (const id of liste) bekleyen.delete(id);
  if (liste.length) {
    const simdi = Date.now();
    const gecmis = gecmisOku();
    for (const [id, at] of Object.entries(gecmis)) {
      if (typeof at !== "number" || simdi - at > SURE_MS) delete gecmis[id];
    }
    for (const id of liste) gecmis[id] = simdi;
    gecmisYaz(gecmis);
    /* Sayaç beklenmiyor; hata okuru etkilemez */
    void supabaseBrowser()
      .rpc("reklam_gosterildi", { p_ids: liste })
      .then(() => undefined, () => undefined);
  }
  if (bekleyen.size) zamanlayici = setTimeout(gonder, 400);
}

/** Ekranda görünen reklamlar: kısa bir beklemeden sonra (aynı anda görünenler birlikte) bildirilir. */
export function reklamGorundu(ids: readonly string[]): void {
  if (typeof window === "undefined") return;
  const simdi = Date.now();
  const gecmis = gecmisOku();
  for (const id of ids) {
    if (!UUID.test(id)) continue;
    const at = gecmis[id];
    if (typeof at === "number" && simdi - at < SURE_MS) continue;
    bekleyen.add(id);
  }
  if (bekleyen.size && !zamanlayici) zamanlayici = setTimeout(gonder, 400);
}

/**
 * Öğe ekrana girince (en az `esik` oranında görününce) reklamları bir kez bildirir.
 * Uzun dikey şerit için küçük eşik verilir (öğe ekrandan uzun: oran yarıya hiç çıkmayabilir).
 */
export function useReklamGosterimi(el: Element | null, ids: readonly string[], esik = 0.5): void {
  const anahtar = ids.filter((id) => UUID.test(id)).join(",");
  useEffect(() => {
    if (!el || !anahtar) return;
    const liste = anahtar.split(",");
    if (typeof IntersectionObserver === "undefined") {
      reklamGorundu(liste);
      return;
    }
    const gozlem = new IntersectionObserver((girdiler) => {
      if (girdiler.some((g) => g.isIntersecting && g.intersectionRatio + 0.001 >= esik)) {
        reklamGorundu(liste);
        gozlem.disconnect();
      }
    }, { threshold: esik });
    gozlem.observe(el);
    return () => gozlem.disconnect();
  }, [el, anahtar, esik]);
}
