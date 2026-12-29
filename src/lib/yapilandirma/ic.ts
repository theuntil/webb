/**
 * SİTENİN AÇILIŞ BAŞINA İÇ SIRRI (30m)
 *
 * Açılışta ve okura giden ayarlar değişince site kendi `/api/revalidate`
 * ucunu çağırıp bütün önbelleği tazeliyor (bkz. instrumentation.ts).
 * Bu çağrı panel sırrına bağlı kalmasın diye süreç içinde üretilen,
 * hiçbir yere yazılmayan bir sır kullanılıyor (globalThis: aynı süreç).
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const ANAHTAR = "__KB_WEB_IC";

export function icSir(): string {
  const g = globalThis as unknown as Record<string, string | undefined>;
  if (!g[ANAHTAR]) g[ANAHTAR] = randomBytes(32).toString("base64url");
  return g[ANAHTAR];
}

export function icSirDogru(verilen: string | null | undefined): boolean {
  const g = globalThis as unknown as Record<string, string | undefined>;
  const beklenen = g[ANAHTAR];
  if (!beklenen || !verilen || verilen.length > 200) return false;
  const a = createHash("sha256").update(verilen).digest();
  const b = createHash("sha256").update(beklenen).digest();
  return timingSafeEqual(a, b);
}
