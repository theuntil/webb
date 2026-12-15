import { NextResponse } from "next/server";
import { dilKodlari, varsayilanDil, yolParcasi, type CanonicalSegment } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";

/* ══════════════════════════════════════════════════════════════
   APPLE APP SITE ASSOCIATION

   ┌─ UYGULAMA YÜKLÜYSE BAĞLANTI ORADA AÇILIYOR ⚠️ ─────────────┐
   │ iOS bu dosyayı okuyup "bu alan adı şu uygulamaya ait"     │
   │ diyor. Uygulama yüklüyse haber bağlantıları Safari yerine │
   │ doğrudan uygulamada açılıyor.                               │
   │                                                              │
   │ ⚠ `Content-Type` `application/json` OLMALI.                 │
   │ Apple başka bir tür görürse dosyayı yok sayıyor ve hiçbir │
   │ hata vermiyor — teşhisi en zor kısmı bu.                   │
   │                                                              │
   │ ⚠ YÖNLENDİRME OLMAMALI.                                     │
   │ Apple 301/302 izlemiyor. `www` ve köksüz sürüm ayrı ayrı  │
   │ sunulmalı; Cloudflare yönlendirmesi bu yolu es geçmeli.    │
   └──────────────────────────────────────────────────────────────┘

   ┌─ YERLİ iOS UYGULAMASI: BÜTÜN İÇERİK YOLLARI ⚠️ ─────────────┐
   │ Önceki dosya yalnızca `/haber/*` istiyordu (React Native     │
   │ sürümü yalnızca onu karşılıyordu). Sitenin haber adresi ise  │
   │ çoğunlukla KATEGORİ ALTINDA: `/asayis/slug`, `/en/news/…`.   │
   │ Paylaşılan bağlantıların çoğu uygulamaya hiç gelmiyordu.     │
   │                                                                │
   │ SwiftUI uygulaması sitenin rotalarını birebir çözüyor         │
   │ (`SiteBaglantisi.swift`): haber, kategori, servisler, Reels,  │
   │ arama. Karşılığı olmayan sayfayı (şehir, yazar) uygulama içi  │
   │ Safari'de açıyor. Bu yüzden "her şey, şunlar hariç":           │
   │   • hesap, giriş, kayıt, e-posta doğrulama, şifre sıfırlama — │
   │     postadaki bağlantılar sitenin akışında kalmalı,            │
   │   • kurumsal sayfa ve politikalar, yazar/yayıncı sayfaları,   │
   │   • QR yönlendirmesi, API, oturum, dosyalar.                    │
   │ Hariç listesi `segments`ten ÜRETİLİYOR: yeni bir dil ya da     │
   │ yerel ad eklenince elle güncellemek gerekmiyor.               │
   │                                                                │
   │ ⚠ React Native'in iOS sürümü yayındaysa bu dosyayı yerli      │
   │   uygulamanın App Store sürümüyle AYNI GÜN yayınla: eski       │
   │   uygulama `/asayis/slug` gibi yolları karşılamıyor.           │
   └────────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/* Takım kimliği + paket kimlikleri (yayın ve geliştirme derlemesi) */
const TAKIM = "QM67F4QTUK";
const UYGULAMALAR = [
  `${TAKIM}.com.rovand.kuzeybati`,
  `${TAKIM}.com.rovand.kuzeybati.dev`,
];

/** Sitenin akışında kalan bölümler — her dildeki yerel adlarıyla hariç tutuluyor. */
const SITEDE_KALAN: CanonicalSegment[] = [
  "account", "login", "signup", "complete-profile",
  "reset-password", "verify-email",
  "page", "politikalar", "yazarlar",
];

/** `segments`te olmayan önekli rotalar (middleware.ts) */
const SITEDE_KALAN_ONEKLER = ["yazar", "yayinci"];

/** Dilden bağımsız, kökteki yollar */
const KOKTE_HARIC = [
  "/api/*", "/auth/*", "/q/*", "/_next/*", "/fonts/*", "/icon/*", "/voice/*",
  /* Uzantılı her şey dosya: sitemap.xml, robots.txt, sw.js, görseller… */
  "/*.*",
];

function haricYollar(): string[] {
  const yollar = new Set<string>(KOKTE_HARIC);
  for (const dil of dilKodlari()) {
    /* varsayılan dil öneksiz; `/tr/…` de middleware'den geçiyor */
    const onekler = dil === varsayilanDil() ? ["", `/${dil}`] : [`/${dil}`];
    for (const onek of onekler) {
      const adlar = new Set<string>(SITEDE_KALAN_ONEKLER);
      for (const bolum of SITEDE_KALAN) {
        adlar.add(yolParcasi(dil, bolum));
        adlar.add(bolum); // kanonik ad da yazılabiliyor (yönlendirilir)
      }
      for (const ad of adlar) {
        yollar.add(`${onek}/${ad}`);
        yollar.add(`${onek}/${ad}/*`);
      }
    }
  }
  return [...yollar];
}

/* yama 314: diller panelden — derlemede sabitlenmez; beş dakikada bir yeniden üretilir */
export const revalidate = 300;

export async function GET() {
  await dilKaydi();
  return NextResponse.json(
    {
      applinks: {
        /*
         * ⚠ `apps` BOŞ DİZİ OLMALI.
         * Eski biçimin kalıntısı; Apple hâlâ varlığını bekliyor.
         */
        apps: [],
        details: [
          {
            appIDs: UYGULAMALAR,
            /* Sıra önemli: ilk eşleşen kazanır — önce hariçler, sonda "geri kalan her şey". */
            components: [
              ...haricYollar().map((yol) => ({ "/": yol, exclude: true })),
              { "/": "*" },
            ],
          },
        ],
      },
      /* Sitede kayıtlı şifreler uygulamanın giriş ekranında önerilsin */
      webcredentials: { apps: UYGULAMALAR },
    },
    {
      headers: {
        "Content-Type": "application/json",
        /* Apple günde bir kez okuyor; uzun önbellek sorun değil */
        "Cache-Control": "public, max-age=3600",
      },
    },
  );
}
