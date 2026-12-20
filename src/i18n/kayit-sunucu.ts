/**
 * SİTENİN DİLLERİ — SUNUCU YÜKLEYİCİSİ (yama 314)
 *
 * `public_diller()` (okura açık uç: yalnız yayındaki diller) okunur ve
 * config.ts'deki süreç kaydına yazılır. Middleware, kök yerleşim,
 * instrumentation ve dil kullanan uçlar `await dilKaydi()` ile başlar.
 *
 * ┌─ ÖNBELLEK ─────────────────────────────────────────────────────────────┐
 * │ 60 saniye taze sayılır; süre dolunca istek BEKLEMEDEN arka planda      │
 * │ yenilenir. Yalnız hiç yüklenmemişken (sürecin ilk isteği) beklenir —    │
 * │ en çok 3 saniye. Okunamazsa son sağlam kayıt kalır; hiç yoksa yalnız    │
 * │ Türkçe (site dilsiz kalmaz). Panelde dil yayınlanınca `/api/revalidate` │
 * │ `dilKaydiniTazele()` çağırır: yeni dil hemen tanınır.                   │
 * └──────────────────────────────────────────────────────────────────────────┘
 * Durum globalThis'te (bkz. config.ts "KAYIT globalThis'TE").
 */
import { publicConfig } from "@/lib/config";
import { dilleriAyarla, dilListesi, type DilBilgisi } from "./config";

const TAZE_MS = 60_000;
const ZAMAN_ASIMI_MS = 3_000;

interface Yukleyici { zaman: number; suren: Promise<void> | null }
function durum(): Yukleyici {
  const g = globalThis as unknown as Record<string, Yukleyici | undefined>;
  return (g.__KB_DIL_YUKLEYICI ??= { zaman: 0, suren: null });
}

async function cek(): Promise<unknown[] | null> {
  const { supabaseUrl, supabaseAnonKey } = publicConfig();
  if (!supabaseUrl || !supabaseAnonKey) return null;
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/rpc/public_diller`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(ZAMAN_ASIMI_MS),
    });
    if (!r.ok) return null;
    const j: unknown = await r.json();
    return Array.isArray(j) ? j : null;
  } catch {
    return null;
  }
}

function yenile(): Promise<void> {
  const d = durum();
  d.suren ??= cek()
    .then((liste) => { if (liste) dilleriAyarla(liste); })
    .finally(() => { const s = durum(); s.zaman = Date.now(); s.suren = null; });
  return d.suren;
}

/** Yayındaki diller; kayıt eskiyse arka planda tazelenir (yalnız ilk yüklemede beklenir) */
export async function dilKaydi(): Promise<readonly DilBilgisi[]> {
  const d = durum();
  if (d.zaman === 0) await yenile();
  else if (Date.now() - d.zaman > TAZE_MS) void yenile();
  return dilListesi();
}

/** Panelde dil değişti: bir sonraki istek beklemeden yeni kaydı alsın */
export async function dilKaydiniTazele(): Promise<readonly DilBilgisi[]> {
  /* süren okuma değişiklikten önce başlamış olabilir: bitsin, sonra taze okuma */
  const suren = durum().suren;
  if (suren) await suren.catch(() => undefined);
  await yenile();
  return dilListesi();
}
