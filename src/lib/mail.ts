import "server-only";
import { birKez } from "@/lib/gunluk";
import { postaAyari } from "@/lib/yapilandirma/ayar";

/**
 * MAİL SERVİSİ İSTEMCİSİ
 *
 * Servis doğrudan gönderiyor; kullanıcı ekranda bekliyorsa
 * yanıtı da bekliyoruz. Başarısızlık kullanıcıya bildirilir —
 * "gönderildi" deyip göndermemek daha kötü.
 */
/*
 * 30m: adres ve anahtar panelden. Site yönetime bağlandığında kendi
 * anahtarını (kbw1…) kullanıyor ve iç ağdaki kimlik servisine gidiyor;
 * eski MAIL_API_URL/MAIL_API_KEY yalnız bağlanmamış (geçiş) kurulumda.
 * Değerler her çağrıda okunuyor: panelden kesilince hemen düşer.
 */
export function mailConfigured(): boolean {
  return postaAyari() !== null;
}

/*
 * ┌─ OKURUN IP'Sİ MAİL SERVİSİNE İLETİLİYOR (yama 276 · K2) ⚠️ ─┐
 * │ İstekleri mail servisine okur değil BU SUNUCU atıyor; servis │
 * │ herkesi aynı adresten görüyordu. Şifre sıfırlamanın "IP      │
 * │ başına günde 5" kuralı bütün site için tek kova oluyor,      │
 * │ günde 5 istekten sonra kimseye kod gitmiyordu (ölçüldü).     │
 * │                                                                 │
 * │ Okurun adresi `X-KB-Istemci-IP` ile gidiyor. Mail servisi bu │
 * │ başlığa YALNIZ API anahtarı doğruysa güveniyor; adres burada │
 * │ `istekKimligi()` ile vekil zincirinin güvenilir ucundan      │
 * │ alınıyor (okurun yazdığı X-Forwarded-For değil).              │
 * └─────────────────────────────────────────────────────────────────┘
 */
async function post(
  path: string, body: unknown, timeoutMs = 12000, istemciIp?: string | null,
) {
  /*
   * ⚠ EKSİK YAPILANDIRMA SESSİZ KALMIYOR.
   * `MAIL_API_URL` ya da `MAIL_API_KEY` yoksa istekler
   * sessizce başarısız oluyordu; kullanıcı "kod hatalı"
   * sanıyordu.
   */
  const ayar = postaAyari();
  if (!ayar) {
    /* Bağlantı yoksa bu her çağrıda aynı — bir kez yeter */
    birKez("mail:ayar-yok",
      "[MAİL] Site yönetime bağlı değil (panelden bağlantı kodu alın); kimlik servisine istek gönderilemiyor", "error");
    return { ok: false, status: 503, body: { error: "mail_not_configured" } };
  }
  try {
    const res = await fetch(`${ayar.url}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": ayar.anahtar,
        ...(istemciIp ? { "X-KB-Istemci-IP": istemciIp } : {}),
      },
      body: JSON.stringify(body),
      // SMTP el sıkışması birkaç saniye sürebilir
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    /**
     * `res.ok` YETMEZ.
     *
     * Servis mail kapalıyken ya da şablon işlenemediğinde de
     * 2xx dönebiliyordu; yalnızca HTTP koduna bakmak "gönderildi"
     * yalanına yol açıyordu. Gövdedeki `status` alanı da
     * kontrol ediliyor.
     */
    /**
     * `/api/send` için `status === "sent"` şart; diğer uçlar
     * (şifre sıfırlama) kendi biçimlerinde `status: "ok"` döner.
     */
    const ok = res.ok && (json.status === "sent" || json.status === "ok");
    return { ok, status: res.status, body: json };
  } catch (err) {
    const timeout = err instanceof Error && err.name === "TimeoutError";
    return {
      ok: false,
      status: timeout ? 504 : 502,
      body: { error: timeout ? "timeout" : "unreachable" },
    };
  }
}

export type Template =
  | "verify_email" | "welcome" | "newsletter_confirm" | "article_status";

export function sendMail(input: {
  template: Template;
  to: string;
  toName?: string | null;
  payload?: Record<string, unknown>;
  locale?: string;
  istemciIp?: string | null;
}) {
  return post("/api/send", {
    template: input.template,
    to: input.to,
    to_name: input.toName ?? null,
    payload: input.payload ?? {},
    locale: input.locale ?? "tr",
  }, 12000, input.istemciIp);
}

/** Şifre sıfırlama kodu iste — kodu site HİÇ görmez */
export function requestPasswordReset(email: string, istemciIp?: string | null) {
  return post("/api/password-reset/request", { email }, 12000, istemciIp);
}

/**
 * Kayıt sonrası hesabı onayla.
 *
 * Supabase "Confirm email" açıksa oturum vermiyor; bizim kendi
 * doğrulama sistemimiz olduğu için hesabı onaylayıp kullanıcıyı
 * hemen içeri alıyoruz.
 */
export function autoConfirm(email: string, istemciIp?: string | null) {
  return post("/api/auth/autoconfirm", { email }, 8000, istemciIp);
}

/** Adres sistemde kayıtlı mı — kayıtsızsa sıfırlama başlamaz */
export async function isEmailRegistered(
  email: string, istemciIp?: string | null,
): Promise<boolean | null> {
  const r = await post("/api/password-reset/check-email", { email }, 8000, istemciIp);
  if (!r.ok) return null;              // kontrol edilemedi
  return r.body?.registered === true;
}

/** Kodu doğrula → tek kullanımlık bilet döner */
export function verifyResetCode(email: string, code: string, istemciIp?: string | null) {
  return post("/api/password-reset/verify", { email, code }, 12000, istemciIp);
}

/** Biletle şifreyi değiştir */
export function confirmPasswordReset(
  email: string, ticket: string, password: string, istemciIp?: string | null,
) {
  return post("/api/password-reset/confirm", { email, ticket, password }, 12000, istemciIp);
}

/* 35: e-posta koduyla (şifresiz) giriş kaldırıldı (requestLoginCode / verifyLoginCode ve /api/giris-kodu) */
