import { createHash, createHmac } from "node:crypto";

/**
 * IP ÖZETİ (32 · G-02)
 *
 * Önce sha256(ip) yazılıyordu: biberzsiz özet, IPv4'ün küçük uzayı yüzünden dakikalar içinde geri çözülebilir.
 * Artık HMAC-SHA256(ip, biber) — biber yalnız veritabanında (hiçbir role açık olmayan tablo) ve web sunucusunda
 * (ayar paketi); veritabanının `ip_ozetle()` işleviyle AYNI biçim (ilk 32 hex).
 *
 * Geçiş: biber henüz gelmediyse (eski panel/paket) eski biçim kullanılır; eski biçimli yasaklar veritabanında
 * geçiş sütununda tutulduğu için iki durumda da eşleşir. `eskiOzet` geçiş başlığı (x-kb-ip-eski) içindir.
 */
export function ipOzeti(ip: string, biber: string | null): string {
  const t = ip.trim();
  return biber && /^[0-9a-f]{64}$/.test(biber)
    ? createHmac("sha256", biber).update(t, "utf8").digest("hex").slice(0, 32)
    : eskiOzet(t);
}

/** Eski (31 ve öncesi) biçim: sha256'nın ilk 32 hex'i */
export function eskiOzet(ip: string): string {
  return createHash("sha256").update(ip.trim(), "utf8").digest("hex").slice(0, 32);
}

/** Veritabanına giden geçiş başlığı: eski biçimli yasaklar için (yalnız biber varken anlamlı) */
export function ipGecisBasligi(ip: string | null, biber: string | null): Record<string, string> {
  return ip && biber ? { "x-kb-ip-eski": eskiOzet(ip) } : {};
}
