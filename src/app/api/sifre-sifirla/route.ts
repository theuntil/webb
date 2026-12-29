import { NextResponse, type NextRequest } from "next/server";
import {
  requestPasswordReset, verifyResetCode, confirmPasswordReset,
  isEmailRegistered, mailConfigured,
} from "@/lib/mail";
import { hizSiniri, istekKimligi, asiriIstekYaniti } from "@/lib/rate-limit";
import { jsonGovde } from "@/lib/govde";

export const dynamic = "force-dynamic";

/**
 * ŞİFRE SIFIRLAMA
 *
 * İki adım tek uçta: `step: "request"` kod ister,
 * `step: "confirm"` kodu doğrulayıp şifreyi değiştirir.
 *
 * Şifre değiştirme mail servisinde yapılır çünkü Supabase Admin
 * API'si `service_role` gerektiriyor ve o anahtar yalnızca orada.
 * Siteye koymak, site sızdığında tüm veritabanını açardı.
 *
 * KENDİ HIZ SINIRIMIZ: mail servisinin sınırı IP başına; bu uç
 * herkese açık olduğu için burada da sınırlıyoruz.
 */
const WINDOW = 60_000;
/*
 * ⚠ İKİ AYRI TAVAN, ADIMA GÖRE.
 *   Mail gönderen adım dakikada 3'ü geçmemeli. Kod doğrulama ve
 *   şifre yazma mail göndermiyor; orada dar tavan yalnızca dürüst
 *   kullanıcıyı kilitliyordu.
 */
const MAX_MAIL = 3;
const MAX_DOGRULAMA = 20;
const hits = new Map<string, { n: number; reset: number }>();

function limited(ip: string, adim: string): boolean {
  const tavan = adim === "request" ? MAX_MAIL : MAX_DOGRULAMA;
  /* Anahtar adımı da içeriyor: iki sayaç birbirini yemiyor */
  const anahtar = `${adim === "request" ? "m" : "d"}:${ip}`;
  const now = Date.now();
  const r = hits.get(anahtar);
  if (!r || now > r.reset) {
    hits.set(anahtar, { n: 1, reset: now + WINDOW });
    if (hits.size > 5000) for (const [k, v] of hits) if (now > v.reset) hits.delete(k);
    return false;
  }
  r.n += 1;
  return r.n > tavan;
}

export async function POST(req: NextRequest) {
  /*
   * ⚠ ZİNCİRİN SONU — bkz. `src/lib/rate-limit.ts` içindeki
   * `istekKimligi` notu. İlk değeri okumak, isteği gönderenin
   * yazdığı dizgeyi anahtar yapmak demekti: başlığı her
   * istekte değiştiren biri sınırı tamamen atlıyordu.
   */
  const ip = istekKimligi(req) ?? "unknown";

  /*
   * ┌─ TEK KOTA ÜÇ ADIMI BİRDEN HARCIYORDU ⚠️ ──────────────────┐
   * │ Sınır tüm yola uygulanıyordu: 10 dakikada 3 istek. Ama bu │
   * │ uç ÜÇ ADIM taşıyor:                                          │
   * │                                                               │
   * │   request → kodu mail at                                     │
   * │   verify  → 6 haneli kodu doğrula                            │
   * │   confirm → yeni şifreyi yaz                                 │
   * │                                                               │
   * │ Yani TEK BİR temiz sıfırlama tam 3 çağrı yapıyor ve kotayı  │
   * │ bitiriyordu. Kullanıcı bir hane yanlış yazsa, kodu tekrar   │
   * │ istese ya da düğmeye iki kez bassa 429 alıyordu. Ölçüldü:   │
   * │                                                               │
   * │   çağrı 1→geçti 2→geçti 3→geçti 4→429 5→429                 │
   * │                                                               │
   * │ Belirti tam da kullanıcının anlattığıydı: "doğru kodu       │
   * │ giriyorum kabul etmiyor", sonra "bir şeyler ters gitti".    │
   * └───────────────────────────────────────────────────────────────┘
   *
   * ⚠ ARTIK ADIM BAŞINA AYRI KOTA.
   *   · `request` MAİL GÖNDERİYOR → sıkı kalmalı (10 dk'da 3).
   *   · `verify` / `confirm` mail göndermiyor; cömert olabilir.
   *     Kodun kendi deneme sınırı zaten mail servisinde duruyor
   *     (oradan gelen 429 aynen iletiliyor), yani kaba kuvvet
   *     koruması kaybolmuyor — kaybolan tek şey dürüst
   *     kullanıcının kilitlenmesiydi.
   */
  const adim = req.headers.get("x-kb-adim") ?? "";

  if (!mailConfigured()) {
    return NextResponse.json({ error: "mail_not_configured" }, { status: 503 });
  }

  const govde = await jsonGovde<{ step?: string; email?: string; code?: string;
    ticket?: string; password?: string }>(req).catch(() => null);

  const hangi = String(govde?.step ?? adim ?? "");

  if (hangi === "request") {
    const bekle = hizSiniri("sifre-iste", istekKimligi(req), 3, 600000);
    if (bekle !== null) return asiriIstekYaniti(bekle);
  } else {
    /* Doğrulama ve şifre yazma: 10 dakikada 20 — yanlış tuşa yer var */
    const bekle = hizSiniri("sifre-dogrula", istekKimligi(req), 20, 600000);
    if (bekle !== null) return asiriIstekYaniti(bekle);

    /*
     * İKİNCİ SINIR: HEDEF ADRES BAŞINA.
     * IP sınırı tek başına yetmiyor — saldırgan vekil arkasından
     * ya da IPv6 havuzundan adres değiştirip 6 haneli kodu
     * denemeye devam edebiliyordu. Sayaç hedef adrese bağlanınca
     * kaç IP kullanırsa kullansın 10 dakikada 20'yi geçemiyor.
     * (`/api/eposta-dogrula` aynı kovayı kullanıyor.)
     */
    const hedef = typeof govde?.email === "string" ? govde.email.trim().toLowerCase() : "";
    if (hedef) {
      const b2 = hizSiniri("sifre-dogrula-eposta", `e:${hedef}`, 20, 600000);
      if (b2 !== null) return asiriIstekYaniti(b2);
    }
  }

  if (limited(ip, hangi)) {
    return NextResponse.json({ error: "rate_limited" }, {
      status: 429, headers: { "Retry-After": "60" },
    });
  }

  /*
   * ⚠ GÖVDE YUKARIDA OKUNDU — BİR DAHA OKUNAMAZ.
   *   İstek gövdesi tek kullanımlık bir akış; ikinci `req.json()`
   *   boş dönerdi. Adım kararı için zaten okunmuştu, aynısı
   *   kullanılıyor.
   */
  const body = govde;
  if (!body?.email) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  if (body.step === "request") {
    /**
     * KAYITSIZ ADRESLE DEVAM EDİLMEZ.
     *
     * Kullanıcı yanlış adres yazdığında sessizce ilerleyip
     * gelmeyen bir kodu beklemesi kötü bir deneyimdi.
     *
     * Bunun bedeli: adresin kayıtlı olup olmadığı öğrenilebilir.
     * Mail servisi bu sorguyu IP başına dakikada 5 ile
     * sınırlıyor ve yasaklı IP'den hiç yanıtlamıyor; sınırsız
     * tarama mümkün değil.
     */
    const registered = await isEmailRegistered(body.email, istekKimligi(req));
    if (registered === false) {
      return NextResponse.json({ error: "not_registered" }, { status: 404 });
    }

    const sonuc = await requestPasswordReset(body.email, istekKimligi(req));
    /*
     * yama 276: Mail servisi isteği ALMADIYSA (anahtar uyuşmuyor,
     * servis kapalı, hız sınırı) okura "kod gönderildi" denmiyordu
     * ama kod hiç üretilmiyordu; okur gelmeyecek kodu bekliyordu.
     * Ölçüldü: anahtar yanlışken 7 istek 200 "ok" döndü, 0 kod.
     * Kayıtlı/kayıtsız ayrımı burada sızmıyor — servisin kendisi
     * ikisine de 200 veriyor; yalnız iletim hatası ayrılıyor.
     */
    if (!sonuc.ok) {
      if (sonuc.status === 429) {
        return NextResponse.json({ error: "rate_limited" }, {
          status: 429, headers: { "Retry-After": "60" },
        });
      }
      if (sonuc.status === 400) {
        return NextResponse.json({ error: "invalid" }, { status: 400 });
      }
      console.error("[ŞİFRE] kod isteği mail servisine iletilemedi", {
        durum: sonuc.status, hata: sonuc.body?.error ?? null,
      });
      return NextResponse.json({ error: "send_failed" }, { status: 503 });
    }
    return NextResponse.json({ status: "ok" });
  }

  /**
   * KOD DOĞRULAMA — ayrı adım.
   *
   * Kod burada kontrol edilir; yanlışsa kullanıcı şifre ekranına
   * GEÇEMEZ. Doğruysa tek kullanımlık bilet döner.
   */
  if (body.step === "verify") {
    if (!body.code) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const res = await verifyResetCode(body.email, body.code, istekKimligi(req));

    if (!res.ok) {
      /*
       * ⚠ MAİL SERVİSİNİN YANITI GÜNLÜĞE DÜŞÜYOR.
       * İstemciye yalnızca kısa kod dönüyor ama teşhis için
       * hangi katmanın reddettiğini bilmek gerekiyor:
       * servis mi, veritabanı mı, yoksa hız sınırı mı.
       */
      console.warn("[ŞİFRE] doğrulama reddedildi", {
        durum: res.status,
        hata: res.body?.error ?? null,
        /* Kodun kendisi ASLA yazılmıyor */
        kodUzunlugu: body.code.trim().length,
      });

      return NextResponse.json(
        { error: String(res.body?.error ?? "invalid_code") },
        { status: res.status === 429 ? 429 : 400 },
      );
    }
    return NextResponse.json({ status: "ok", ticket: res.body?.ticket });
  }

  if (body.step === "confirm") {
    if (!body.ticket || !body.password) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    if (body.password.length < 8) {
      return NextResponse.json({ error: "weak_password" }, { status: 400 });
    }

    const res = await confirmPasswordReset(
      body.email, body.ticket, body.password, istekKimligi(req));
    if (!res.ok) {
      const err = String(res.body?.error ?? "failed");
      return NextResponse.json({ error: err }, { status: err === "invalid_ticket" ? 400 : res.status });
    }
    return NextResponse.json({ status: "ok" });
  }

  return NextResponse.json({ error: "invalid_step" }, { status: 400 });
}
