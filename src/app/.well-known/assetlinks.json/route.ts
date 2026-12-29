import { NextResponse } from "next/server";
import { androidIzleri } from "@/lib/yapilandirma/ayar";

/* ══════════════════════════════════════════════════════════════
   ANDROID BAĞLANTI DOĞRULAMASI

   ┌─ iOS'UN KARŞILIĞI ⚠️ ───────────────────────────────────────┐
   │ iOS `apple-app-site-association` dosyasıyla doğruluyor;    │
   │ Android ise bunu istiyor. Dosya olmadan `autoVerify`       │
   │ başarısız oluyor ve haber bağlantıları uygulamada değil,   │
   │ tarayıcıda açılıyor.                                        │
   └──────────────────────────────────────────────────────────────┘

   ⚠ PARMAK İZİ ORTAM DEĞİŞKENİNDEN.
   İmza sertifikasının SHA-256 özeti gizli değil ama projeye
   özgü. Play Store'da "App signing" sayfasından alınıp
   `ANDROID_CERT_SHA256` olarak tanımlanıyor.

   ⚠ TANIMSIZSA BOŞ LİSTE DÖNÜYOR.
   Uydurma bir değer yazmak doğrulamayı sessizce bozardı.
   ══════════════════════════════════════════════════════════════ */

const PAKET = "com.rovand.kuzeybati";

/*
 * ┌─ DERLEME ANINDA BOŞ LİSTE GÖMÜLÜYORDU ⚠️ (yama 276 · O9) ─────┐
 * │ Rota `force-static` idi: dosya `next build` sırasında bir kez │
 * │ üretiliyor, o anda `ANDROID_CERT_SHA256` olmadığı için `[]`   │
 * │ gömülüyordu. Değişken sonradan sunucuya girilse de dosya boş  │
 * │ kalıyor ve Android App Links hiç doğrulanmıyordu.              │
 * │ Artık her istekte ortamdan okunuyor (yanıt 1 saat önbellekte).│
 * │                                                                  │
 * │ ⚠ BİRDEN ÇOK PARMAK İZİ: Play App Signing anahtarı ile yükleme │
 * │   anahtarı farklı; ikisi de virgülle yazılabilir. Biçimi        │
 * │   tutmayan değer atılıyor (uydurma değer doğrulamayı bozar).   │
 * └──────────────────────────────────────────────────────────────────┘
 */
export const dynamic = "force-dynamic";

const PARMAK_IZI = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export function GET() {
  /* 30m: parmak izleri panelden (Ayarlar › Altyapı); eski ANDROID_CERT_SHA256 yalnız geçiş */
  const izler = androidIzleri().filter((x) => PARMAK_IZI.test(x));

  const govde = izler.length
    ? [{
      relation: [
        "delegate_permission/common.handle_all_urls",
        "delegate_permission/common.get_login_creds",
      ],
      target: {
        namespace: "android_app",
        package_name: PAKET,
        sha256_cert_fingerprints: izler,
      },
    }]
    : [];

  return NextResponse.json(govde, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
