import type { Dictionary } from "@/i18n/get-dictionary";

/**
 * SUPABASE HATALARININ OKURUN DİLİNE ÇEVRİLMESİ
 *
 * Supabase hataları İngilizce döner ("Invalid login credentials").
 * Kullanıcıya ham İngilizce mesaj göstermek kabul edilemez.
 *
 * Eşleşme mesaj METNİNE göre yapılıyor çünkü Supabase kod
 * alanını her hatada doldurmuyor. Bilinmeyen bir hata gelirse
 * genel mesaj gösterilir; ham metin ASLA gösterilmez.
 *
 * ⚠ DESENLER ÇEVRİLMEZ. `match` alanındaki İngilizce dizgeler
 *   SUNUCUDAN GELEN metni eşleştiriyor; biri çevrilirse o hata
 *   bir daha hiç tanınmaz ve okur genel mesajı görür.
 *   Çevrilen tek şey `metin` seçicilerinin döndürdüğü değer.
 *
 * ┌─ NEDEN `Dictionary` PARAMETRESİ (yönergenin 1. yolu) ──────┐
 * │ Burada iki yol vardı:                                       │
 * │   1. Sözlüğü parametre olarak almak                         │
 * │   2. Metin yerine anahtar/kod döndürüp çeviriyi çağırana    │
 * │      bırakmak                                                │
 * │                                                              │
 * │ 1. yol seçildi çünkü bu işlevin TEK çağıranı                │
 * │ `components/auth/AuthForm.tsx` ve o dosya `dict` prop'unu   │
 * │ ZATEN alıyor (`dict.auth.weakPassword` kullanıyor). Yani    │
 * │ sözlük çağırma noktasında elimizin altında; prop ağacına    │
 * │ hiçbir şey eklenmiyor.                                       │
 * │                                                              │
 * │ 2. yol burada daha kırılgan olurdu: çağıran yere bir de     │
 * │ kod→metin eşleme tablosu koymak gerekirdi ve o tablo bu     │
 * │ dosyadaki desen listesiyle ayrı ayrı bakımlanır — biri      │
 * │ güncellenip diğeri atlandığında hata sessizce genel         │
 * │ mesaja düşer. Tek tablo, tek yer.                            │
 * └──────────────────────────────────────────────────────────────┘
 */
const MAP: { match: RegExp; metin: (d: Dictionary) => string }[] = [
  { match: /invalid login credentials/i,
    metin: (d) => d.auth.invalid },
  { match: /email not confirmed/i,
    metin: (d) => d.auth.errEmailNotConfirmed },
  { match: /user already registered|already been registered/i,
    metin: (d) => d.auth.errAlreadyRegistered },
  { match: /password should be at least/i,
    metin: (d) => d.auth.weakPassword },
  { match: /unable to validate email|invalid email/i,
    metin: (d) => d.auth.errEmailInvalid },
  /* 30k: Auth kancası (YAMA 301) — 15 dakikada 5 hatalı şifreden sonra kilit */
  { match: /çok fazla hatalı deneme|too many failed (login )?attempts/i,
    metin: (d) => d.auth.errTooManyTries },
  { match: /email rate limit|over_email_send_rate_limit/i,
    metin: (d) => d.auth.errTooManyTries },
  { match: /for security purposes|you can only request this after/i,
    metin: (d) => d.auth.errTooSoon },
  { match: /signups not allowed|signup is disabled/i,
    metin: (d) => d.auth.registrationClosed },
  { match: /token has expired|invalid token/i,
    metin: (d) => d.auth.errLinkExpired },
  { match: /network|fetch failed|failed to fetch/i,
    metin: (d) => d.auth.errNetwork },
  { match: /weak password/i,
    metin: (d) => d.auth.errWeakPassword },
  { match: /same password/i,
    metin: (d) => d.auth.errSamePassword },
  { match: /provider is not enabled/i,
    metin: (d) => d.auth.errProviderDisabled },
  /* yama 312: kanca retleri (panel ayarları ve e-posta engeli) — metin sunucudan Türkçe geliyor */
  { match: /e-posta adresiyle giriş engellendi|e-posta adresiyle kayıt yapılamaz|database error saving new user/i,
    metin: (d) => d.auth.errEmailBlocked },
  { match: /site girişi şu an kapalı/i,
    metin: (d) => d.etkilesim.loginClosed },
  { match: /(google|apple) ile giriş şu an kapalı|şifreyle giriş şu an kapalı/i,
    metin: (d) => d.auth.errProviderDisabled },
];

export function authError(err: unknown, dict: Dictionary): string {
  const raw =
    typeof err === "string" ? err
    : err instanceof Error ? err.message
    : typeof err === "object" && err && "message" in err
      ? String((err as { message: unknown }).message)
      : "";

  for (const { match, metin } of MAP) {
    if (match.test(raw)) return metin(dict);
  }
  // Bilinmeyen hata: ham İngilizce metni GÖSTERME
  return dict.auth.errGeneric;
}
