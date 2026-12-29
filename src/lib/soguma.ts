/* ══════════════════════════════════════════════════════════════
   DIŞ SERVİS SOĞUMASI (65)

   ┌─ BAŞARISIZ İSTEK HER ÇİZİMDE TEKRARLANIYORDU ⚠️ ───────────┐
   │ `next: { revalidate }` yalnız BAŞARILI yanıtı saklıyor.     │
   │ Servis kapalıyken (çıkış engeli, zaman aşımı, 5xx, 429)     │
   │ her sayfa çizimi aynı isteği yeniden atıyordu. Ölçüm (65,   │
   │ Wikimedia'ya çıkışı olmayan sunucu): ana sayfa tek istekte  │
   │ ~670 ms, 20 eşzamanlı ziyaretçide ~2,9 sn; günlükte her     │
   │ istekte bir yığın izi. Gerçek kesintide her ziyaretçi için  │
   │ zaman aşımı kadar (3–9 sn) bekleme, 429'da çizimin içinde   │
   │ Retry-After kadar uyku demekti; sağlayıcı da dövülüyordu.   │
   │                                                              │
   │ Servis başarısız olunca bir süre hiç istek atılmıyor; kart  │
   │ boş kalıyor (önceden de öyleydi), sayfa beklemiyor. Ardışık │
   │ hatada süre ikiye katlanıyor (30 sn → en çok 5 dk);         │
   │ Retry-After daha uzunsa o. İlk başarılı yanıtta sıfırlanır. │
   │ Skorun kendi soğuması var (lib/sports.ts) — aynı fikir.     │
   └──────────────────────────────────────────────────────────────┘

   ⚠ `servis` SABİT BİR AD OLMALI ("wikimedia", "piyasa:/v1/rates").
     İçine değişken (adres, sorgu, kimlik) gömülürse harita büyür;
     yine de üst sınır var (EN_FAZLA).
   ══════════════════════════════════════════════════════════════ */

type Durum = { bitis: number; ardisik: number };

const durumlar = new Map<string, Durum>();

export const SOGUMA_TABAN_MS = 30_000;
export const SOGUMA_TAVAN_MS = 5 * 60_000;
const EN_FAZLA = 200;

/** Servis soğumada mı — `true` ise istek atılmaz */
export function soguyor(servis: string, simdi = Date.now()): boolean {
  const d = durumlar.get(servis);
  return d !== undefined && simdi < d.bitis;
}

/**
 * Başarısızlığı kaydeder; soğuma süresini (ms) döner.
 * `enAzMs`: sağlayıcının istediği bekleme (Retry-After) — daha uzunsa o, en çok 5 dk.
 */
export function basarisiz(servis: string, enAzMs = 0, simdi = Date.now()): number {
  const ardisik = (durumlar.get(servis)?.ardisik ?? 0) + 1;
  const katlanan = SOGUMA_TABAN_MS * 2 ** Math.min(ardisik - 1, 10);
  const sure = Math.min(SOGUMA_TAVAN_MS, Math.max(enAzMs > 0 ? enAzMs : 0, katlanan));
  if (!durumlar.has(servis) && durumlar.size >= EN_FAZLA) {
    for (const [k, v] of durumlar) if (simdi >= v.bitis) durumlar.delete(k);
    if (durumlar.size >= EN_FAZLA) return 0;
  }
  durumlar.set(servis, { bitis: simdi + sure, ardisik });
  return sure;
}

/** Sağlayıcı yanıt verdi: soğuma ve ardışık hata sayısı sıfırlanır */
export function basarili(servis: string): void {
  durumlar.delete(servis);
}

/** `Retry-After` (saniye ya da HTTP tarihi) → ms; okunamazsa 0 */
export function retryAfterMs(deger: string | null | undefined, simdi = Date.now()): number {
  if (!deger) return 0;
  const sn = Number(deger.trim());
  if (Number.isFinite(sn)) return sn > 0 ? Math.round(sn * 1000) : 0;
  const t = Date.parse(deger);
  return Number.isFinite(t) && t > simdi ? t - simdi : 0;
}

/** Yalnız sınama için: durumu boşaltır */
export function sogumaSifirla(): void {
  durumlar.clear();
}
