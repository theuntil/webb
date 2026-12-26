import { NextResponse } from "next/server";
import { piyasaHepsi, piyasaHazir, altinlar, birimTl } from "@/lib/piyasa/client";
import { gecmisiKaydet } from "@/lib/piyasa/gecmis";
import type { Quote } from "@/lib/types";

export const revalidate = 60;

/**
 * Kur ve maden verisi — mobil uygulama için.
 *
 * ┌─ `/api/markets` FARKLI BİR ŞEY DÖNDÜRÜYOR ⚠️ ──────────────┐
 * │ O uç, sitenin üstündeki kayan şerit için sembol listesi    │
 * │ (`quotes`) veriyor. Mobil uygulama kur ve maden tablosu    │
 * │ istiyor — ikisi aynı veri değil.                            │
 * │                                                              │
 * │ Ayrı uç açıldı; mevcut şerit bozulmasın.                    │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ ADIM 13: KRİPTO, ALTIN TÜRLERİ, GEÇMİŞ ⚠️ ─────────────────┐
 * │ • `crypto` — sağlayıcının kripto listesi (zaten çekiliyordu,│
 * │   yanıta konmuyordu).                                        │
 * │ • `gold`   — `/v1/gold` olduğu gibi (çeyrek, yarım, tam…).  │
 * │ • Her okumada günün değerleri `piyasa_gecmis`e yazılıyor    │
 * │   (beklenmeden): grafikler bütün kurlar için birikir.       │
 * │   Kodlar ve değerler şeritle AYNI ("USD" = 1 birim TL,      │
 * │   "altin" = gram TL, "BTC" = TL) — iki yol aynı seriye yazar.│
 * │ Eski uygulama sürümleri yeni alanları görmezden gelir.     │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ ANAHTAR SUNUCUDA KALIYOR.
 * `PIYASA_API_KEY` yalnızca burada okunuyor. Mobil doğrudan
 * `piyasa.rovandcloud.com` adresine gitseydi anahtarı
 * uygulamaya gömmek gerekirdi ve APK açıldığında okunurdu.
 */
export async function GET() {
  if (!piyasaHazir()) {
    return NextResponse.json(
      { currencies: [], metals: [], crypto: [], gold: [], unavailable: true },
      { status: 200 },
    );
  }

  const [d, altin] = await Promise.all([piyasaHepsi(), altinlar().catch(() => [])]);

  if (!d) {
    /*
     * Kaynak ulaşılamazsa boş yapı — `null` dönseydi mobil
     * taraf alan okurken çökerdi.
     */
    return NextResponse.json(
      { currencies: [], metals: [], crypto: [], gold: altin, unavailable: true },
      { status: 200 },
    );
  }

  const kurlar = d.currencies?.data ?? [];
  const madenler = (d.metals?.data ?? []).filter((m) => !m.noData && m.spot?.tryPerGram);
  const kriptolar = d.crypto?.data ?? [];

  /* Geçmiş kaydı — beklenmiyor; başarısızlık yalnızca günlüğe. */
  const kayit: Quote[] = [];
  for (const k of kurlar) {
    const deger = birimTl(k);
    if (k?.code && deger) kayit.push({ key: k.code, label: k.code, value: deger, changePercent: 0, kod: k.code.toUpperCase() });
  }
  for (const m of madenler) {
    const deger = m.spot?.tryPerGram;
    if (m?.id && deger) kayit.push({ key: m.id, label: m.id, value: deger, changePercent: 0, kod: m.id.toLowerCase() });
  }
  for (const c of kriptolar) {
    if (c?.symbol && c.try) kayit.push({ key: c.symbol, label: c.symbol, value: c.try, changePercent: 0, kod: c.symbol.toUpperCase() });
  }
  gecmisiKaydet(kayit);

  /*
   * ⚠ YAPI İÇ İÇE.
   * Kaynak `{ currencies: { data: [...] } }` biçiminde
   * döndürüyor. Doğrudan aktarılsaydı mobil taraf diziyi
   * bulamaz, tablo boş kalırdı.
   */
  return NextResponse.json(
    {
      currencies: kurlar,
      metals: d.metals?.data ?? [],
      crypto: kriptolar,
      gold: altin,
      updatedAt: d.date ?? new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
  );
}
