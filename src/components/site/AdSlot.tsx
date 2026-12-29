"use client";

import AdKart from "./AdKart";
import type { YuvaReklami } from "@/lib/reklam-turleri";

/* ══════════════════════════════════════════════════════════════
   REKLAM YUVASI

   ┌─ VERİ SUNUCUDAN, İSKELET YOK (50) ⚠️ ──────────────────────┐
   │ Yuva reklamını tarayıcıda `/api/kg` ucundan istiyor, istek  │
   │ sürerken iskelet gösteriyordu (yan sütunda 600 piksel).    │
   │ Reklam yoksa iskelet kapanıyor ve altındaki her şey yukarı │
   │ zıplıyordu; reklam varsa da kart iskeletten farklı boyda   │
   │ olduğu için yine kayıyordu.                                 │
   │                                                              │
   │ Reklam artık sayfayla birlikte sunucudan geliyor            │
   │ (lib/reklam-paketi.ts, `/api/kg` ile aynı seçim: yerleşimin │
   │ sıradaki ilki). Yoksa yuva hiç çizilmiyor, varsa ilk        │
   │ çizimde yerinde duruyor.                                     │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export default function AdSlot({
  enabled, ilk,
}: {
  placement: string;
  enabled: boolean;
  /** Bu yerleşimin reklamı (sunucudan); yoksa `null` */
  ilk: YuvaReklami | null;
  /* `locale` artık kullanılmıyor; çağrılar kırılmasın diye duruyor */
  locale?: string;
}) {
  if (!enabled || !ilk) return null;
  return <AdKart ad={ilk} />;
}
