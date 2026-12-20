import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import { publicConfig } from "@/lib/config";
import {
  BANT_YERLERI, BOS_PAKET,
  type BantReklami, type BantYeri, type ReklamPaketi, type SeritReklami, type YuvaReklami,
} from "@/lib/reklam-turleri";

/* ══════════════════════════════════════════════════════════════
   REKLAM PAKETİ — SUNUCUDA, SAYFAYLA BİRLİKTE (50)

   ┌─ REKLAM ALANLARI SAYFAYI ZIPLATIYORDU ⚠️ ──────────────────┐
   │ Her reklam bileşeni verisini tarayıcıda kendisi istiyordu │
   │ (`/api/kg`, `public_reklamlar`). İstek sürerken iskelet    │
   │ duruyor, reklam yoksa iskelet kapanıyor ve altındaki her  │
   │ şey yukarı kayıyordu (ölçüldü: yan sütunda 600 piksellik  │
   │ iskelet, telefonda 120 piksellik yatay şerit iskeleti,    │
   │ haber içinde bant iskeleti). Reklam varsa da aynı zıplama │
   │ ters yönde oluyordu.                                         │
   │                                                              │
   │ Artık sayfa çizilirken sunucu hangi alanda reklam olduğunu │
   │ biliyor: reklam yoksa alan HİÇ çizilmiyor, varsa ilk       │
   │ çizimde yerinde duruyor. İskelet yok, sonradan gelen alan │
   │ yok, zıplama yok. Görseller sitenin genel yumuşak geliş    │
   │ betiğiyle (gorsel-yumusak.ts) solarak geliyor.              │
   │                                                              │
   │ Yan etki: reklam listesi isteği tarayıcıdan çıkmadığı için │
   │ adında "reklam" geçen isteği düşüren engelleyiciler artık  │
   │ şeritleri boşaltamıyor.                                     │
   └──────────────────────────────────────────────────────────────┘

   ⚠ TAZELİK. Okuma `createPublicClient` üzerinden; o istemci
     okumaları 15 saniye önbellekliyor. Panelde değişen reklam en
     geç bu sürede siteye yansıyor (önceki uç 60 saniyeydi).
   ⚠ İSTEK BAŞINA TEK OKUMA. `cache()` aynı istekte birden çok
     bileşenin çağrısını tek okumaya indiriyor.
   ⚠ HATADA BOŞ PAKET. Reklam sayfanın olmazsa olmazı değil; okuma
     düşerse sayfa reklamsız çiziliyor, günlükte sebebi kalıyor.
   ══════════════════════════════════════════════════════════════ */

export const reklamPaketi = cache(async (): Promise<ReklamPaketi> => {
  /*
   * Rastgele sıranın tohumu — istek başına bir kez (bkz. reklam-turleri.ts).
   * Kriptografik değil; yalnız reklamların sırasını karıştırıyor.
   */
  const tohum = (Math.floor(Math.random() * 0x7fffffff) || 1) >>> 0;
  if (!publicConfig().supabaseUrl) return { ...BOS_PAKET, tohum };

  try {
    const sb = createPublicClient();
    const [reklamlar, yuvalar] = await Promise.all([
      sb.from("public_reklamlar")
        .select("id, yer, gorsel_key, mobil_key, hedef_url, sira, created_at")
        .order("sira")
        .order("created_at"),
      sb.from("public_ads")
        .select("id, placement, advertiser, image_key, image_dark_key, target_url, headline, body, cta_label, embed_html, sort_order")
        .order("sort_order"),
    ]);

    if (reklamlar.error) console.error("[REKLAM] şerit ve bantlar okunamadı:", reklamlar.error.message);
    if (yuvalar.error) console.error("[REKLAM] reklam yuvaları okunamadı:", yuvalar.error.message);

    type Satir = SeritReklami & { yer: string | null; mobil_key: string | null };
    const satirlar = ((reklamlar.data ?? []) as Satir[]).filter((r) => Boolean(r.gorsel_key) && Boolean(r.hedef_url));

    const serit: SeritReklami[] = satirlar
      .filter((r) => r.yer === "rail")
      .map(({ id, gorsel_key, hedef_url, sira, created_at }) => ({ id, gorsel_key, hedef_url, sira, created_at }));

    const bant: Partial<Record<BantYeri, BantReklami>> = {};
    for (const yer of BANT_YERLERI) {
      const r = satirlar.find((x) => x.yer === yer);
      if (r) bant[yer] = { id: r.id, gorsel_key: r.gorsel_key, mobil_key: r.mobil_key ?? null, hedef_url: r.hedef_url };
    }

    const yuva: Record<string, YuvaReklami> = {};
    for (const a of (yuvalar.data ?? []) as (YuvaReklami & { placement: string })[]) {
      /* Sıralı geliyor: her yerleşimin ilki (önceki `/api/kg` ile aynı seçim) */
      if (!a.placement || yuva[a.placement]) continue;
      const { placement, ...reklam } = a;
      yuva[placement] = {
        id: reklam.id,
        advertiser: reklam.advertiser ?? null,
        image_key: reklam.image_key ?? null,
        image_dark_key: reklam.image_dark_key ?? null,
        target_url: reklam.target_url ?? null,
        headline: reklam.headline ?? null,
        body: reklam.body ?? null,
        cta_label: reklam.cta_label ?? null,
        embed_html: reklam.embed_html ?? null,
      };
    }

    return { serit, bant, yuva, tohum };
  } catch (e) {
    console.error("[REKLAM] reklamlar okunamadı:", e instanceof Error ? e.message : String(e));
    return { ...BOS_PAKET, tohum };
  }
});
