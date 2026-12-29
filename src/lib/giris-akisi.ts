/**
 * Giriş, kayıt ve şifre sıfırlama akışlarının saf yardımcıları.
 * Sayfa (/giris, /kayit) ile giriş penceresi aynı kuralları kullansın diye tek yerde.
 * Test: src/lib/test-giris-akisi.ts
 */

/** Yeni şifrenin en az uzunluğu — şifre sıfırlama uç noktası ve kimlik işçisiyle aynı (8–200). */
export const SIFRE_EN_AZ = 8;
export const SIFRE_EN_COK = 200;

export type EpostaSorunu = "bos" | "at" | "turkce" | "bosluk" | "bicim";

/**
 * E-posta biçim denetimi — her sorun kendi iletisiyle (okur neyi düzelteceğini bilsin).
 * Sunucu yine kendi denetimini yapar; bu yalnız erken ve anlaşılır uyarı.
 */
export function epostaSorunu(ham: string): EpostaSorunu | null {
  const e = ham.trim();
  if (!e) return "bos";
  if (!e.includes("@")) return "at";
  if (/[çğıöşüÇĞİÖŞÜ]/.test(e)) return "turkce";
  if (/\s/.test(e)) return "bosluk";
  if (e.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)) return "bicim";
  return null;
}

export type SifreSorunu = "kisa" | "uzun";

export function yeniSifreSorunu(s: string): SifreSorunu | null {
  if (s.length < SIFRE_EN_AZ) return "kisa";
  if (s.length > SIFRE_EN_COK) return "uzun";
  return null;
}

/**
 * Girişten/kayıttan sonra dönülecek yol: yalnız site içi göreli yol.
 * `/auth/callback` yönlendirmesindeki kuralların aynısı (açık yönlendirme ve başlık enjeksiyonu yok).
 * Geçersizse ya da kök ise null.
 */
export function guvenliSonraki(ham: string | null | undefined): string | null {
  const y = (ham ?? "").trim();
  if (!y.startsWith("/") || y.startsWith("//")) return null;
  if (y.includes("\\")) return null;
  for (let i = 0; i < y.length; i++) {
    const k = y.charCodeAt(i);
    if (k < 32 || k === 127) return null; // satır sonu ve denetim karakteri yok
  }
  if (y.length > 512) return null;
  if (y === "/") return null;
  return y;
}

/** Supabase kayıt yanıtı: aynı adresle hesap var mı (hata metni ya da kimliksiz kullanıcı). */
export function kayitliHesapMi(hata: string | null | undefined, kimlikSayisi?: number | null): boolean {
  if (hata && /already registered|already been registered|already exists/i.test(hata)) return true;
  /* "Confirm email" açıkken var olan adres hata vermez, kimliği olmayan kullanıcı döner */
  return !hata && kimlikSayisi === 0;
}

/** Adın baş harfi (marka yuvarlağı ve e-posta çipi için) — boşsa "?" */
export function basHarf(metin: string, dil: string): string {
  const h = metin.trim().charAt(0);
  return h ? h.toLocaleUpperCase(dil) : "?";
}
