"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";

/**
 * POLİTİKA DEĞİŞTİ DUYURUSU (yama 312)
 *
 * Panel › Ayarlar › Politikalar › "Değişince bildir" açık politika yeni
 * sürümle yayımlanınca 14 gün boyunca sayfanın altında ince bir şerit.
 * Okur kapatınca o sürüm için bir daha gösterilmez (cihazda saklanır).
 * Çerez bandıyla çakışmasın diye çerez bandı açıkken görünmez.
 */
type Duyuru = { slug: string; version: number; baslik: string; yol: string };
type Metin = { baslik: string; oku: string; kapat: string };

const anahtar = (d: Duyuru) => `kb_politika_${d.slug}_v${d.version}`;

export default function PolitikaDuyurusu({ duyurular, metin }: { locale: Locale; duyurular: Duyuru[]; metin: Metin }) {
  const [goster, setGoster] = useState<Duyuru | null>(null);

  useEffect(() => {
    try {
      const cerezBekliyor = !localStorage.getItem("kb_cerez") && document.querySelector('[role="dialog"][aria-live="polite"]');
      if (cerezBekliyor) return;
      setGoster(duyurular.find((d) => !localStorage.getItem(anahtar(d))) ?? null);
    } catch {
      setGoster(null);
    }
  }, [duyurular]);

  if (!goster) return null;
  const kapat = () => {
    try { localStorage.setItem(anahtar(goster), "1"); } catch { /* gizli sekme */ }
    setGoster(null);
  };
  return (
    <div
      role="status"
      style={{
        position: "fixed", insetInline: 12, bottom: 12, zIndex: 2147482000, maxWidth: 560, marginInline: "auto",
        display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 18,
        background: "var(--bg)", color: "var(--tx)", border: "1px solid var(--bd-kart)", boxShadow: "0 10px 30px rgba(0,0,0,.15)",
        fontSize: 14, lineHeight: 1.45,
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong>{metin.baslik.replace("{ad}", goster.baslik)}</strong>{" "}
        <Link href={goster.yol} onClick={kapat} style={{ color: "var(--ac-yazi)", fontWeight: 600 }}>{metin.oku}</Link>
      </span>
      <button type="button" onClick={kapat} aria-label={metin.kapat}
        style={{ background: "none", border: 0, cursor: "pointer", color: "var(--mu)", fontSize: 18, lineHeight: 1, padding: 4 }}>
        ×
      </button>
    </div>
  );
}
