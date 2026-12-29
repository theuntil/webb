/**
 * 73 — Kimlik sunucusunun (/auth/v1/user) hatası jetonun REDDİ mi, yoksa sunucuya ULAŞILAMAMASI mı.
 * Ret → "giriş yapmalısın" (401). Ulaşılamadı (ağ, zaman aşımı, 5xx) → istek yine doğrulanmaya çalışılır, olmazsa
 * "şu an doğrulanamadı" (503). Önceden ikisi de 401'di: girişli okur "giriş yapmalısın" görüyordu.
 */
export interface KimlikHatasi { status?: number; name?: string; code?: string }

const RET_KODLARI = new Set([
  "bad_jwt", "session_not_found", "session_expired", "user_not_found", "no_authorization", "refresh_token_not_found",
  "user_banned",
]);

export function jetonReddi(e: KimlikHatasi | null | undefined): boolean {
  if (!e) return true;
  if (e.name === "AuthSessionMissingError" || e.name === "AuthInvalidJwtError") return true;
  if (e.status === 400 || e.status === 401 || e.status === 403 || e.status === 404) return true;
  return RET_KODLARI.has(String(e.code ?? ""));
}
