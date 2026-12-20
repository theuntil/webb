/* ══════════════════════════════════════════════════════════════
   NEXT.JS İÇ HATALARI

   ┌─ MUHAFIZ ESKİ DİJESTİ ARIYORDU ⚠️ ────────────────────────┐
   │ `error.tsx` içinde şu denetim vardı:                       │
   │     error.digest === "NEXT_NOT_FOUND"                      │
   │                                                              │
   │ Next 13/14'te dijest buydu. Next 15'te DEĞİŞTİ:            │
   │     "NEXT_HTTP_ERROR_FALLBACK;404"                          │
   │                                                              │
   │ Denetim hiç tutmadığı için `notFound()` bir hata gibi      │
   │ karşılanıyor ve okur 404 yerine hata ekranı görüyordu.     │
   │                                                              │
   │ Tek bir dizgeye değil, ÖNEKLERE bakılıyor; Next sürüm      │
   │ atlayınca sessizce kırılmasın.                              │
   └──────────────────────────────────────────────────────────────┘

   Bu hatalar Next'in akış denetimi: `notFound()`, `redirect()`,
   `forbidden()`, `unauthorized()` ve dinamik veri kullanımı.
   Hata sınırı bunları YAKALAMAMALI, yeniden fırlatmalı —
   yoksa Next ilgili ekranı (404, yönlendirme) hiç çizemiyor.
   ══════════════════════════════════════════════════════════════ */

/** Next 15 — `notFound()`, `forbidden()`, `unauthorized()` */
const HTTP_YEDEK = "NEXT_HTTP_ERROR_FALLBACK";

/** Sürümler arası tüm iç hata işaretleri */
const ONEKLER = [
  HTTP_YEDEK,            // Next 15: ";404" / ";403" / ";401" ekli
  "NEXT_NOT_FOUND",      // Next 13/14
  "NEXT_REDIRECT",       // redirect() — her sürümde
  "NEXT_FORBIDDEN",
  "NEXT_UNAUTHORIZED",
  "DYNAMIC_SERVER_USAGE",
  "BAILOUT_TO_CLIENT_SIDE_RENDERING",
] as const;

/**
 * Bu hata Next'in kendi akış denetimi mi?
 *
 * `true` dönerse hata sınırı onu yeniden fırlatmalı.
 */
export function nextIcHatasiMi(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;

  const d = (e as { digest?: unknown }).digest;
  if (typeof d === "string" && ONEKLER.some((o) => d.startsWith(o))) {
    return true;
  }

  /*
   * ⚠ MESAJ DA DENETLENİYOR.
   * Eski sürümlerde işaret `message` alanında taşınıyordu ve
   * bazı sarmalayıcılar (örn. üçüncü parti hata izleyiciler)
   * dijesti düşürüp mesajı koruyor.
   */
  const m = (e as { message?: unknown }).message;
  return typeof m === "string" && ONEKLER.some((o) => m.startsWith(o));
}

/** `notFound()` kaynaklı mı — 404 ekranı çizilmeli mi */
export function bulunamadiMi(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const d = (e as { digest?: unknown }).digest;
  if (typeof d !== "string") return false;
  return d === "NEXT_NOT_FOUND" || d === `${HTTP_YEDEK};404`;
}
