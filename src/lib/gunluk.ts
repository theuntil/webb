import "server-only";

/**
 * SUNUCU GÜNLÜĞÜ — AYNI SATIRI TEKRAR TEKRAR BASMAZ
 *
 * ┌─ ÖLÇÜLEN SORUN ⚠️ ─────────────────────────────────────────┐
 * │ Dokploy günlüğünden 10 SANİYELİK bir kesit:                │
 * │                                                              │
 * │   13:50:10 [PIYASA] 500 — servis yanıt vermiyor. /v1/crypto │
 * │   13:50:10 [PIYASA] alınamayan bölümler: crypto             │
 * │   13:50:10 [PIYASA] bu kaynakta karşılığı yok: XU100, BZ=F  │
 * │   13:50:10 [PIYASA] 500 — servis yanıt vermiyor. /v1/crypto │
 * │   … aynı üç satır 10 saniyede ~40 kez                       │
 * │   13:50:11 [YAZI TIPI] public/fonts BOŞ — … (12 kez)        │
 * │                                                              │
 * │ Sebep: bunlar SÜREKLİ DOĞRU olan durumlar — kaynakta kripto │
 * │ bölümü yok, `public/fonts` boş. Her istek aynı tespiti      │
 * │ yeniden yazıyordu. Sonuç: gerçek bir hata çıktığında        │
 * │ günlükte GÖRÜNMEZ hâle geliyor ve disk boşuna doluyor.      │
 * │                                                              │
 * │ Bu yardımcı aynı anahtarı penceresi dolmadan tekrar         │
 * │ basmıyor. Durum DEĞİŞİRSE (farklı metin) hemen yazıyor;     │
 * │ yani bilgi kaybı yok, tekrar yok.                            │
 * │                                                              │
 * │ ⚠ Yeni bir "her istekte oluşabilecek" uyarı eklerken        │
 * │   `birKez` kullan, düz `console.warn` KULLANMA.             │
 * └──────────────────────────────────────────────────────────────┘
 */

type Kayit = { metin: string; zaman: number; atlanan: number };

const gorulen = new Map<string, Kayit>();

/** Aynı anahtar için iki satır arasındaki en kısa süre */
const PENCERE_MS = 10 * 60_000;   // 10 dakika

/*
 * Süreç uzun yaşıyor; harita sınırsız büyümesin.
 * Anahtar sayısı sabit ve küçük olmalı — değilse bu bir
 * hatadır (anahtara değişken gömülmüştür).
 */
const EN_FAZLA_ANAHTAR = 500;

function temizle(simdi: number): void {
  if (gorulen.size <= EN_FAZLA_ANAHTAR) return;
  for (const [k, v] of gorulen) {
    if (simdi - v.zaman > PENCERE_MS) gorulen.delete(k);
  }
}

/**
 * Aynı `anahtar` için aynı metni pencere dolmadan bir daha
 * yazmaz. Metin değişirse hemen yazar.
 *
 * @param anahtar Sabit bir etiket — içine değişken GÖMME.
 *                Doğru: `"piyasa:bolum-yok"`.
 *                Yanlış: `` `piyasa:${yol}:${Date.now()}` ``.
 */
export function birKez(
  anahtar: string,
  metin: string,
  seviye: "log" | "warn" | "error" = "warn",
): void {
  const simdi = Date.now();
  const onceki = gorulen.get(anahtar);

  if (onceki && onceki.metin === metin && simdi - onceki.zaman < PENCERE_MS) {
    onceki.atlanan += 1;
    return;
  }

  /*
   * Susturulan tekrar sayısı YAZILIYOR. "Bir kez gördüm"le
   * "bin kez gördüm" farklı şeyler; sayı olmadan sorunun
   * büyüklüğü günlükten okunamıyor.
   */
  const kuyruk = onceki && onceki.atlanan > 0
    ? `  (son ${Math.round(PENCERE_MS / 60_000)} dk içinde ${onceki.atlanan} kez daha)`
    : "";

  gorulen.set(anahtar, { metin, zaman: simdi, atlanan: 0 });
  temizle(simdi);

  const yaz = seviye === "error" ? console.error
            : seviye === "log" ? console.log
            : console.warn;
  yaz(`${metin}${kuyruk}`);
}

/** Bir durum düzeldiğinde sayaç sıfırlanır ki tekrar yazılabilsin. */
export function unut(anahtar: string): void {
  gorulen.delete(anahtar);
}
