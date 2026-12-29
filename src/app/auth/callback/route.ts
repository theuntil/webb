import { NextResponse, type NextRequest } from "next/server";
import { createAuthedClient } from "@/lib/supabase/server";
import { ayarliSiteAdresi } from "@/lib/yapilandirma/ayar";

/**
 * E-posta doğrulama / magic link dönüşü.
 * Supabase kodu çerez oturumuna çevirir, sonra kullanıcıyı
 * geldiği yere geri gönderir.
 */
/**
 * `next` parametresi SİTE İÇİNDE mi?
 *
 * ┌─ AÇIK YÖNLENDİRME ⚠️ ───────────────────────────────────────┐
 * │ `new URL(next, taban)` MUTLAK adresi olduğu gibi döndürüyor.│
 * │ Node ile ölçüldü:                                            │
 * │   "https://evil.com" → https://evil.com/                    │
 * │   "//evil.com"       → https://evil.com/                    │
 * │   "/\evil.com"       → https://evil.com/                    │
 * │                                                               │
 * │ Yani kendi alan adımızdaki bir bağlantı okuru saldırganın   │
 * │ sitesine atıyordu — üstelik OTURUM KURULDUKTAN SONRA, yani  │
 * │ okur "giriş yaptım" hissiyle karşı tarafa düşüyor. Kimlik   │
 * │ avında en etkili devir biçimi budur.                         │
 * │                                                               │
 * │ ⚠ ÜÇ KALIP DA ENGELLENİYOR: şema, çift eğik çizgi ve ters  │
 * │   eğik çizgi. Yalnızca "/" ile başlayan düz yol geçiyor.    │
 * └───────────────────────────────────────────────────────────────┘
 */
function guvenliYol(ham: string | null): string {
  const y = (ham ?? "").trim();
  if (!y.startsWith("/")) return "/";
  if (y.startsWith("//")) return "/";
  if (y.includes("\\")) return "/";
  /* Satır sonu/kontrol karakteri başlık enjeksiyonuna yol açabilir */
  if (/[\r\n\t\0]/.test(y)) return "/";
  return y;
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const next = guvenliYol(req.nextUrl.searchParams.get("next"));

  if (code) {
    const sb = await createAuthedClient();
    const { data, error } = await sb.auth.exchangeCodeForSession(code);

    if (!error) {
      /*
       * ┌─ EKSİK PROFİL TAMAMLATILIYOR ⚠️ ───────────────────────────┐
       * │ Google/Apple ile kayıt olan kullanıcının kullanıcı adı ve │
       * │ şehri olmuyor; tetikleyici yalnızca `display_name`        │
       * │ dolduruyor.                                                  │
       * │                                                              │
       * │ Önce ana sayfaya düşüyordu ve okur eksik bilgiyle         │
       * │ dolaşıyordu. Artık `onboarded_at` boşsa tamamlama         │
       * │ sayfasına gidiyor.                                           │
       * │                                                              │
       * │ ⚠ HATA DURUMUNDA ENGELLEMİYOR.                              │
       * │ Profil okunamazsa kullanıcı yine içeri alınıyor; giriş    │
       * │ yapamamaktansa eksik profille devam etmek iyi.            │
       * └──────────────────────────────────────────────────────────────┘
       */
      const hedef = await yonlendirmeHedefi(sb, data?.user?.id, next);
      return NextResponse.redirect(new URL(hedef, tabanAdres(req)));
    }
  }
  return NextResponse.redirect(new URL("/?auth=error", tabanAdres(req)));
}


/**
 * Giriş sonrası nereye gidileceği.
 *
 * ⚠ TEK KOLON OKUNUYOR.
 * Tüm profili çekmek gereksiz; karar yalnızca `onboarded_at`
 * alanına bakıyor.
 */
async function yonlendirmeHedefi(
  sb: Awaited<ReturnType<typeof createAuthedClient>>,
  userId: string | undefined,
  next: string,
): Promise<string> {
  if (!userId) return next;

  try {
    const { data } = await sb
      .from("profiles")
      .select("onboarded_at, username")
      .eq("id", userId)
      .maybeSingle();

    /* Profil yoksa da tamamlama sayfası açılmalı */
    if (!data || !data.onboarded_at || !data.username) {
      /* Kullanıcı bir habere gitmek istiyorduysa sonra oraya dönsün */
      const sonra = next && next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
      return `/complete-profile${sonra}`;
    }
  } catch {
    /* Okunamadı — akışı kesmiyoruz */
  }

  return next;
}

/**
 * Yönlendirme için gerçek site adresi.
 *
 * ┌─ `req.url` KONTEYNERDE İÇ ADRESİ VERİYOR ⚠️ ───────────────┐
 * │ Standalone sunucu `HOSTNAME=0.0.0.0` ile dinliyor; Next.js │
 * │ `req.url` değerini oradan türetiyor ve sonuç              │
 * │ `http://0.0.0.0:3000/...` oluyor. Kullanıcı giriş yaptıktan│
 * │ sonra o adrese yönlendiriliyor ve sayfa açılmıyor.        │
 * │                                                              │
 * │ Vercel'de sorun çıkmıyordu: orada gerçek alan adı geliyor.│
 * │                                                              │
 * │ ⚠ ÖNCE AYARLI ADRES, SONRA BAŞLIK.                          │
 * │ Ortam değişkeni kesin doğru. Yoksa Traefik'in eklediği     │
 * │ `x-forwarded-host` kullanılıyor; o da yoksa `req.url`.     │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ BAŞLIK ARTIK DOĞRULANIYOR 🔒 ─────────────────────────────┐
 * │ ÖLÇÜLEN AÇIK: yalnızca `SITE_URL` okunuyordu ama ortamda   │
 * │ tanımlı olan ad `NEXT_PUBLIC_SITE_URL`. Yani üretimde       │
 * │ KOŞUL HER ZAMAN DÜŞÜYORDU ve taban adres doğrulanmamış     │
 * │ `x-forwarded-host` başlığından geliyordu.                   │
 * │                                                              │
 * │ Sonuç: saldırgan okura kendi sitemizin bağlantısını yolluyor│
 * │ ve `X-Forwarded-Host: evil.com` ekleyen bir ara katman      │
 * │ (ya da başlığı olduğu gibi geçiren bir uç) oturumu KURULMUŞ │
 * │ okuru evil.com'a bırakıyor. Üstteki `guvenliYol()` burada   │
 * │ yardım etmiyor: o yalnızca YOLU süzüyor, KÖKENİ değil.     │
 * │                                                              │
 * │ Artık başlıktaki alan adı ayarlı adrese (ve geliştirmede    │
 * │ localhost'a) uymuyorsa YOK SAYILIYOR.                       │
 * │ ⚠ Buraya doğrulamasız bir başlık okuması geri KONMAMALI.   │
 * └──────────────────────────────────────────────────────────────┘
 */
function tabanAdres(req: Request): string {
  /* 30m: panel (ayar paketi) › eski SITE_URL; öntanımlı yok */
  const taban = ayarliSiteAdresi() ?? "";

  const ham = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  /* Virgüllü zincirde ilk değer istemciden gelebilir; son hop alınır */
  const host = ham ? ham.split(",").pop()!.trim().toLowerCase() : "";

  /* Ayarlı adres varsa başlığa hiç bakılmıyor — tek doğru kaynak o */
  if (taban) return taban;

  /* Ayar yoksa YALNIZCA yerel geliştirme adresleri geçiyor */
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) {
    return `http://${host}`;
  }

  /*
   * Ne ayar ne de tanıdık bir alan adı var: başlığa güvenmek
   * yerine isteğin kendi adresi kullanılıyor. Yanlış olabilir
   * (konteyner içi 0.0.0.0) ama saldırganın seçtiği yer değil.
   */
  return req.url;
}
