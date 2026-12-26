import { cacheSignal } from "react";

/* ══════════════════════════════════════════════════════════════
   ÇİZİM BİTİNCE BELLEK BIRAKILSIN (65)

   ┌─ YÜKTEN SONRA BELLEK BOŞALMIYORDU ⚠️ ─────────────────────┐
   │ Ölçüm (yığın görüntüsü): 20 eşzamanlı ziyaretçiden sonra  │
   │ boşta, çöp toplamadan sonra bile 120–135 MB kalıyor ve bir │
   │ sonraki trafiğe dek inmiyordu (başlangıç 46 MB). Tutulan:   │
   │ son yük dalgasındaki isteklerin yanıtları ve sayfa durumu.  │
   │                                                              │
   │ Zincir: React her sunucu çiziminin sonunda `cacheSignal`'ı  │
   │ bir Error ile iptal ediyor ("This render completed          │
   │ successfully…"). V8 hatanın yığınını okunana dek ham        │
   │ tutuyor — çerçevelerin alıcılarıyla, burada Node'un işlenmiş│
   │ `setImmediate` nesneleri. İşlenmiş Immediate'ler birbirine  │
   │ bağlı kalıyor (`_idleNext`); her biri kendi isteğinin       │
   │ bağlamını taşıyor. Kökü: undici'nin modül düzeyindeki       │
   │ zamanlayıcısı (bir çizim sırasında kurulduğu için o çizimin │
   │ bağlamını taşıyor).                                          │
   │                                                              │
   │ Çözüm: iptal anında hatanın yığını bir kez metne çevriliyor;│
   │ V8 ham çerçeveleri (ve alıcılarını) bırakıyor, zincir       │
   │ kopuyor. Davranış değişmez (hata zaten kimseye atılmıyor).  │
   │ Kök yerleşim ilk çizimi, [locale] şablonu her gezinmeyi     │
   │ kapsıyor; aynı sinyale bir kez bağlanır.                    │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

const baglananlar = new WeakSet<AbortSignal>();

export function cizimBitinceBirak(): void {
  let s: AbortSignal | null = null;
  try {
    s = cacheSignal() as AbortSignal | null;
  } catch {
    return;
  }
  if (!s || s.aborted || baglananlar.has(s)) return;
  baglananlar.add(s);
  const sinyal = s;
  sinyal.addEventListener("abort", () => {
    try {
      void (sinyal.reason as { stack?: unknown } | undefined)?.stack;
    } catch {
      /* biçimlendirme hatası önemsiz */
    }
  }, { once: true });
}
