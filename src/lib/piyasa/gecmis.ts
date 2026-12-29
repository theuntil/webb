import "server-only";
import { createPublicClient } from "@/lib/supabase/server";
import { olayAnahtari } from "@/lib/yapilandirma/ayar";
import type { Quote } from "@/lib/types";

/* ══════════════════════════════════════════════════════════════
   PİYASA GEÇMİŞİ — KENDİ KAYDIMIZ

   Mini grafik için geçmiş veri gerekiyor. Döviz geçmişi TCMB
   EVDS'ten geliyor ama ALTIN, GÜMÜŞ ve KRİPTO için sağlayıcıda
   doğrulanmış bir geçmiş ucu YOK.

   ┌─ NEDEN DIŞ KAYNAK TAHMİN EDİLMEDİ ⚠️ ──────────────────────┐
   │ Altın için bir EVDS serisi kodu yazmak kolaydı. Ama o kodun │
   │ bu anahtarda çalıştığı doğrulanamıyor; yanlışsa sessizce   │
   │ boş döner, grafik yine çıkmaz ve sebebi görünmez olur.      │
   │                                                              │
   │ Bunun yerine değer KENDİMİZ kaydediliyor (yama 173):        │
   │ her piyasa okumasında günün değeri yazılıyor, grafik son    │
   │ otuz günü okuyor. Dış uca bağımlılık yok.                   │
   │                                                              │
   │ ⚠ GRAFİK GÜN GÜN DOLUYOR: ilk gün altında grafik olmaz,    │
   │   iki gün sonra iki nokta, bir ay sonra tam seri. Uydurma   │
   │   veri çizmemenin bedeli bu.                                 │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/**
 * Günün değerlerini kaydeder — BEKLENMİYOR.
 *
 * ⚠ SAYFA BU İŞİ BEKLEMİYOR.
 * Kayıt bir yan etki; başarısız olsa bile sayfanın açılmasını
 * geciktirmemeli. Bu yüzden `void` ile bırakılıyor ve hata
 * yalnızca günlüğe yazılıyor.
 */
export function gecmisiKaydet(quotes: Quote[]): void {
  const degerler: Record<string, number> = {};
  for (const q of quotes) {
    if (!q.kod) continue;
    /* 78: seçilen değerlerin ve paritelerin serisi veritabanında birikir (kb_piyasa_seri_isle; parite iki kurdan) */
    if (/^MC[A-Z0-9]/.test(q.kod) || /^[A-Z]{6}$/.test(q.kod)) continue;
    if (!Number.isFinite(q.value) || q.value <= 0) continue;
    degerler[q.kod] = q.value;
  }
  if (Object.keys(degerler).length === 0) return;

  /*
   * ┌─ SIR ŞART OLDU (yama 229) ⚠️ ─────────────────────────────┐
   * │ `piyasa_gecmis_yaz` herkese açıktı ve çağıranı hiç         │
   * │ doğrulamıyordu: `anon` anahtarıyla — yani her ziyaretçinin │
   * │ tarayıcısındaki anahtarla — bugünün dolar kuru 1.00        │
   * │ yazılabiliyordu ve site bunu grafikte gösteriyordu.        │
   * │                                                              │
   * │ Artık `trafik_kaydet` ile AYNI sırrı istiyor. Yeni ortam   │
   * │ değişkeni gerekmedi: `IZLEME_OLAY_ANAHTARI` zaten var ve   │
   * │ bu dosya `server-only` — sır tarayıcıya hiç gitmiyor.      │
   * │                                                              │
   * │ ⚠ SIR YOKSA SESSİZCE GEÇİLİYOR. Geçmiş kaydı bir yan      │
   * │   etki; eksik ayar yüzünden sayfa açılmamazlık etmemeli.   │
   * │   Sunucu da `-1` dönüyor, hata fırlatmıyor.                 │
   * └──────────────────────────────────────────────────────────────┘
   */
  /* 30m: anahtar panelden (ayar paketi); eski ortam değişkeni yalnız geçiş */
  const sir = olayAnahtari("piyasa");  /* 32 (G-06): amaç başına anahtar */
  if (!sir) return;

  void (async () => {
    try {
      const sb = createPublicClient();
      const { data } = await sb.rpc("piyasa_gecmis_yaz", {
        p_gizli: sir,
        p_degerler: degerler,
      });
      if (data === -1) {
        console.warn("[PIYASA] olay anahtari yanlis — gecmis yazilmiyor (panel › Engelleme › Canli log).");
      }
    } catch (e) {
      console.warn("[PIYASA] gecmis kaydedilemedi:",
        e instanceof Error ? e.message : String(e));
    }
  })();
}

/**
 * Grafiği olmayan sembollere kendi kaydımızdan seri ekler.
 *
 * EVDS'ten seri gelmiş sembollere DOKUNMUYOR: o veri daha uzun
 * geçmişe sahip ve resmî kaynak.
 */
export async function gecmisiEkle(
  quotes: Quote[],
  gun = 30,
): Promise<Quote[]> {
  const eksik = quotes
    .filter((q) => q.kod && (!q.spark || q.spark.length < 2))
    .map((q) => q.kod!);

  if (eksik.length === 0) return quotes;

  try {
    const sb = createPublicClient();
    const { data, error } = await sb.rpc("piyasa_gecmis_oku", {
      p_kodlar: [...new Set(eksik)],
      p_gun: gun,
    });
    if (error || !data) return quotes;

    const seriler = data as Record<string, number[]>;
    return quotes.map((q) => {
      if (!q.kod || (q.spark && q.spark.length > 1)) return q;
      const seri = seriler[q.kod];
      /* İki noktadan az ise çizgi çizilemez; grafik gösterilmiyor */
      return seri && seri.length > 1
        ? { ...q, spark: seri.map((x) => Number(x)) }
        : q;
    });
  } catch (e) {
    console.warn("[PIYASA] gecmis okunamadi:",
      e instanceof Error ? e.message : String(e));
    return quotes;
  }
}
