import { NextResponse, type NextRequest } from "next/server";
import {
  mailConfigured, requestPasswordReset, verifyResetCode,
} from "@/lib/mail";
import { hizSiniri, istekKimligi, asiriIstekYaniti } from "@/lib/rate-limit";
import { jsonGovde } from "@/lib/govde";

export const dynamic = "force-dynamic";

/* ══════════════════════════════════════════════════════════════
   E-POSTA DOĞRULAMA — MOBİL İÇİN

   ┌─ MEVCUT `/api/dogrulama` FARKLI BİR ŞEY YAPIYOR ⚠️ ────────┐
   │ O uç oturum açmış kullanıcının adresini doğruluyor.        │
   │ Mobil ise oturum AÇMADAN önce adres denetimi ve kod        │
   │ istiyor. İkisi tek uçta birleştirilseydi yetki kuralı      │
   │ karışırdı.                                                   │
   └──────────────────────────────────────────────────────────────┘

   ⚠ ANAHTAR BURADA KALIYOR.
   Mail servisi `x-api-key` istiyor. Mobil doğrudan gitseydi
   anahtar APK içine gömülürdü.
   ══════════════════════════════════════════════════════════════ */

export async function POST(req: NextRequest) {
  if (!mailConfigured()) {
    return NextResponse.json({ error: "disabled" }, { status: 503 });
  }

  /*
   * ┌─ SINIR ARTIK ORTAK YARDIMCIDAN ⚠️ ─────────────────────────┐
   * │ Buradaki yerel sayaç `X-Forwarded-For` başlığının İLK      │
   * │ değerini anahtar alıyordu; o değeri isteği gönderen yazar. │
   * │ Yani başlığı her istekte değiştirerek sınır atlanıyordu.   │
   * │                                                              │
   * │ İkinci ölçülen sorun: bu uç `verify` adımını dakikada 6    │
   * │ ile sınırlıyordu — 10 dakikada ~60 deneme. Aynı işi yapan  │
   * │ `/api/sifre-sifirla` ise 10 dakikada 20'de duruyor. Yani   │
   * │ 6 haneli kodu kırmak isteyen SIKI kapıyı değil BU kapıyı   │
   * │ kullanıyordu: 3 kat daha fazla deneme.                      │
   * │                                                              │
   * │ Artık iki uç AYNI kovayı ve AYNI limitleri paylaşıyor;     │
   * │ `verify` ayrıca HEDEF ADRESE göre de sayılıyor, böylece    │
   * │ IP değiştirmek denemeyi çoğaltmıyor.                        │
   * └──────────────────────────────────────────────────────────────┘
   */
  const kimlik = istekKimligi(req);

  const govde = await jsonGovde<{ step?: string; email?: string; code?: string }>(req).catch(() => null);

  const eposta = govde?.email?.trim().toLowerCase() ?? "";

  /*
   * ⚠ BİÇİM SUNUCUDA DA DENETLENİYOR.
   * İstemci denetimi atlanabiliyor; geçersiz adres mail
   * servisine hiç gitmemeli.
   */
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  /*
   * Adım bazlı sınır — `/api/sifre-sifirla` ile AYNI kova ve
   * aynı limitler. "request" pahalı (mail gider): 10 dakikada 3.
   * "verify" kod denemesi: 10 dakikada 20, ayrıca adres başına.
   */
  const adimAdi = govde?.step === "request" ? "sifre-iste" : "sifre-dogrula";
  const adimLimit = govde?.step === "request" ? 3 : 20;
  const bekle = hizSiniri(adimAdi, kimlik, adimLimit, 600_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);

  if (govde?.step === "verify") {
    /* IP değiştirmek denemeyi çoğaltmasın: adres başına da say */
    const b2 = hizSiniri("sifre-dogrula-eposta", `e:${eposta}`, 20, 600_000);
    if (b2 !== null) return asiriIstekYaniti(b2);
  }

  try {
    /*
     * ┌─ `check-email` ADIMI KALDIRILDI 🔒 ────────────────────────┐
     * │ Bu adım oturum GEREKTİRMEDEN `{registered:true|false}`     │
     * │ döndürüyordu: hazır bir hesap varlığı sorgusu. Hemen       │
     * │ altındaki `request` adımı tam tersini yapıyor — kayıtlı     │
     * │ olsun olmasın AYNI yanıtı veriyor — yani aynı dosyada iki  │
     * │ çelişen kural vardı ve sıkı olanı etkisizdi.               │
     * │                                                              │
     * │ ÖLÇÜM: adımın ARKASINDA HİÇBİR ÖZELLİK YOK. Tek çağıran    │
     * │ `kuzeybati-mobil/src/lib/servisler.ts` içindeki            │
     * │ `epostaKayitliMi` idi ve o işlev uygulamanın hiçbir         │
     * │ ekranından çağrılmıyordu (grep: 0 kullanım).               │
     * │ Bu yüzden kaldırmak bir davranış kaybetmiyor.              │
     * │                                                              │
     * │ ⚠ Kayıt formuna "bu adres kullanılıyor" gerekirse, yanıtı  │
     * │   kaydolma isteğinin KENDİSİNDEN al; burada açık bir       │
     * │   sorgu ucu tutma.                                          │
     * └──────────────────────────────────────────────────────────────┘
     */
    if (govde?.step === "check-email") {
      return NextResponse.json({ error: "invalid_step" }, { status: 400 });
    }

    if (govde?.step === "request") {
      const sonuc = await requestPasswordReset(eposta, kimlik);
      /*
       * ⚠ HER ZAMAN AYNI YANIT.
       * Adres kayıtlı değilse de "gönderildi" dönüyor. Aksi
       * hâlde adres listesi taranarak hangi e-postaların
       * kayıtlı olduğu öğrenilebilirdi.
       *
       * yama 276: Bu kural KAYIT durumu için. Mail servisine hiç
       * ulaşılamadıysa (anahtar, kesinti, hız sınırı) "gönderildi"
       * demek yalan; servis kayıtlı/kayıtsız ikisine de 200 verdiği
       * için iletim hatasını bildirmek hiçbir şey sızdırmıyor.
       */
      if (!sonuc.ok) {
        if (sonuc.status === 429) {
          return NextResponse.json({ error: "rate_limited" }, {
            status: 429, headers: { "Retry-After": "60" },
          });
        }
        if (sonuc.status === 400) {
          return NextResponse.json({ error: "invalid_email" }, { status: 400 });
        }
        console.error("[ŞİFRE] kod isteği mail servisine iletilemedi", {
          durum: sonuc.status, hata: sonuc.body?.error ?? null,
        });
        return NextResponse.json({ error: "send_failed" }, { status: 503 });
      }
      return NextResponse.json({ ok: true });
    }

    if (govde?.step === "verify") {
      if (!govde.code) {
        return NextResponse.json({ error: "invalid_code" }, { status: 400 });
      }

      /*
       * ┌─ `if (!bilet)` ASLA DOĞRU OLMUYORDU ⚠️ ──────────────────┐
       * │ `verifyResetCode` her durumda bir NESNE döndürüyor:      │
       * │   { ok, status, body }                                    │
       * │ Nesne hiçbir zaman falsy değil; yanlış kodda bile bu    │
       * │ uç 200 ve gövdede `{ticket:{ok:false,...}}` dönüyordu.  │
       * │                                                            │
       * │ ⚠ KOD KAPISI ETKİSİZDİ. Bu ucu kullanan istemci 200'ü  │
       * │   "kod doğru" sayarsa doğrulama adımı tamamen atlanır.  │
       * │   Ayrıca mail servisinin iç yanıtı istemciye sızıyordu. │
       * └────────────────────────────────────────────────────────────┘
       */
      const sonuc = await verifyResetCode(eposta, govde.code.trim(), kimlik);
      const bilet = sonuc?.ok ? (sonuc.body as { ticket?: string } | null)?.ticket : null;
      if (!bilet) {
        return NextResponse.json({ error: "invalid_code" }, { status: 400 });
      }

      return NextResponse.json({ ticket: bilet });
    }

    return NextResponse.json({ error: "invalid_step" }, { status: 400 });
  } catch {
    /* Ayrıntı dışarı verilmiyor: hangi adımda takıldığını ele verir */
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
