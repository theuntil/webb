/**
 * Hesap ayarlarının saf yardımcıları (43): veritabanı hatalarını okura
 * gösterilecek anahtara çevirir (ham İngilizce/ASCII ileti gösterilmez),
 * kullanıcı adı kuralı ve 30 günlük kilit, çerez bandının kimlik denetimi.
 * Test: src/lib/test-hesap-ayar.ts
 */

type DbHata = { code?: string | null; message?: string | null } | null | undefined;

export type ProfilHatasi = "ad" | "sehir" | "oturum" | "genel";

/** update_my_profile / complete_profile hataları */
export function profilHatasi(e: DbHata): ProfilHatasi {
  const m = String(e?.message ?? "");
  if (e?.code === "42501" || /giris gerekli|giriş gerekli/i.test(m)) return "oturum";
  if (/sehir|şehir|city/i.test(m)) return "sehir";
  if (/ad bos|ad boş|ad zorunlu|first/i.test(m)) return "ad";
  return "genel";
}

export type KullaniciAdiHatasi = "kural" | "ayrilmis" | "alinmis" | "kilitli" | "oturum" | "genel";

/** change_username hataları */
export function kullaniciAdiHatasi(e: DbHata): KullaniciAdiHatasi {
  const m = String(e?.message ?? "");
  if (e?.code === "42501" || /giris gerekli|giriş gerekli/i.test(m)) return "oturum";
  if (e?.code === "23505" || /alinmis|alınmış/i.test(m)) return "alinmis";
  if (/30 gun|30 gün/i.test(m)) return "kilitli";
  if (/kullanilamaz|kullanılamaz/i.test(m)) return "ayrilmis";
  if (/karakter|kucuk harf|küçük harf/i.test(m)) return "kural";
  return "genel";
}

/** Veritabanındaki kuralın aynısı: 3–24 karakter, küçük harf/rakam, tire yalnız arada */
export function kullaniciAdiGecerli(v: string): boolean {
  const s = v.trim().toLowerCase();
  return s.length >= 3 && s.length <= 24 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);
}

const OTUZ_GUN = 30 * 864e5;

/** Son 30 günde değiştirildiyse kilitli (veritabanı da reddeder) */
export function kullaniciAdiKilitli(degisti: string | null | undefined, simdi: number): boolean {
  if (!degisti) return false;
  const t = new Date(degisti).getTime();
  return Number.isFinite(t) && simdi - t < OTUZ_GUN;
}

/** Çerez bandı yalnız biçimi geçerli GA / Meta Pixel kimliği varsa çıkar (CerezBandi ile aynı kural) */
export function cerezKimlikleri(gaId: string | null | undefined, pikselId: string | null | undefined): { ga: string | null; piksel: string | null } {
  return {
    ga: gaId && /^G-[A-Z0-9]{4,20}$/.test(gaId) ? gaId : null,
    piksel: pikselId && /^[0-9]{6,20}$/.test(pikselId) ? pikselId : null,
  };
}

/* Türkçe ve sık aksanlı harflerin kullanıcı adındaki karşılığı */
const HARF: Record<string, string> = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

/**
 * Kayıtta önerilen kullanıcı adı (44): ad ve soyaddan, veritabanı kuralına
 * uygun (3–24, küçük harf/rakam, tire yalnız arada). "Ayşe Yılmaz" → "ayse-yilmaz".
 * Çok kısaysa (ör. tek harfli ad) sonuna "okur" eklenir; hiç harf yoksa boş döner.
 */
export function kullaniciAdiOner(ad: string, soyad: string): string {
  const ham = `${ad} ${soyad}`.trim();
  if (!ham) return "";
  let s = [...ham].map((c) => HARF[c] ?? HARF[c.toLocaleLowerCase("tr")] ?? c).join("")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!s) return "";
  if (s.length > 24) s = s.slice(0, 24).replace(/-+$/, "");
  if (s.length < 3) s = `${s}-okur`;
  return kullaniciAdiGecerli(s) ? s : "";
}
