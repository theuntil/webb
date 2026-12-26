import { NextResponse, NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { publicConfig } from "@/lib/config";
import {
  dilVar, varsayilanDil, canonicalFromLocalized, KANONIK_SEGMENTLER, href, isServiceSlug,
  type Locale, type CanonicalSegment,
} from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";
import {
  OTURUM_CEREZ, OTURUM_SURE, CIHAZ_CEREZ, CIHAZ_SURE, cihazKimligiMi, botMu,
} from "@/lib/izleme";
import { kip } from "@/lib/yapilandirma/sunucu";
import { siteCsp, kurulumCsp, nonceUret, cspBaslikAdi } from "@/lib/csp";
import { cspKipi } from "@/lib/yapilandirma/ayar";

/**
 * 30m · KURULUM KAPISI VE ÇALIŞMA ANINDA CSP
 *
 * Site yönetim paneline bağlı değilse (ve eski ortam değişkenleri de
 * yoksa) her sayfa kurulum ekranına (`/kurulum`) yeniden yazılır, API
 * uçları 503 döner; açık kalan yalnız kurulum ekranı, kurulum uçları ve
 * sağlık ucu. Ayarlar panelden çalışma anında geldiği için içerik
 * güvenlik politikası da burada (her sayfa isteğinde) kuruluyor.
 *
 * ⚠ ÇALIŞMA ORTAMI node (edge DEĞİL): ayar paketi süreç belleğinde ve
 *   diskte (`/app/veri`); edge yalıtımı ikisini de göremez.
 */
const KURULUMDA_ACIK = /^\/(kurulum|api\/kurulum\/[a-z]+|api\/saglik)\/?$/;

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const k = kip();

  if (k === "kurulum") {
    if (KURULUMDA_ACIK.test(pathname) || pathname.startsWith("/_next/")) {
      const r = NextResponse.next();
      if (pathname.startsWith("/kurulum")) kurulumBasliklari(r);
      return r;
    }
    if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) {
      return NextResponse.json({ error: "kurulum" }, { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
    }
    /*
     * robots.txt, site haritası, manifest, .well-known: ayarsız üretilmiş
     * hâlleri sunulmaz; tarayıcılar ve arama motorları 503 görüp sonra
     * yeniden dener (kurulum ekranının HTML'ini dosya sanmasınlar).
     */
    if (PUBLIC_FILE.test(pathname) || pathname.startsWith("/.well-known/") || pathname === "/manifest.webmanifest") {
      return new NextResponse("kurulum", { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
    }
    const hedef = req.nextUrl.clone();
    hedef.pathname = "/kurulum";
    hedef.search = "";
    return kurulumBasliklari(NextResponse.rewrite(hedef));
  }

  /* bağlıyken kurulum ekranı yok; eski ortamla çalışırken açık (bağlanmak için) */
  if (pathname === "/kurulum" || pathname === "/kurulum/") {
    if (k === "bagli") return NextResponse.redirect(new URL("/", req.url), 307);
    return kurulumBasliklari(NextResponse.next());
  }

  /*
   * 32 (G-01): istek başına nonce. İstek başlıklarına yazılıyor: Next kendi betiklerine nonce'u
   * content-security-policy başlığından, düzen satır içi betiklere x-nonce'tan koyar (yonlendir'in
   * yeniden yazımları başlıkları bu istekten kopyalar).
   */
  const nonce = nonceUret();
  const { supabaseUrl, cdnBase } = publicConfig();
  const cspKip = cspKipi();
  /* 33: düz HTTP ile açılan sitede "upgrade-insecure-requests" sitenin kendi dosyalarını bozardı */
  const https = req.nextUrl.protocol === "https:" || (req.headers.get("x-forwarded-proto") ?? "").split(",")[0]?.trim() === "https";
  const politika = siteCsp(supabaseUrl, cdnBase, { nonce, kip: cspKip, rapor: "/api/csp-rapor", https });
  const ekli = new Headers(req.headers);
  ekli.set("x-nonce", nonce);
  ekli.set("content-security-policy", politika);
  const res = await yonlendir(new NextRequest(req, { headers: ekli }));
  /* yalnız sayfa yanıtlarına (yönlendirme ve API değil) */
  if (res.status < 300 && !pathname.startsWith("/api/") && !PUBLIC_FILE.test(pathname)) {
    res.headers.set(cspBaslikAdi(cspKip), politika);
    res.headers.set("Reporting-Endpoints", 'csp="/api/csp-rapor"');
  }
  return res;
}

function kurulumBasliklari(r: NextResponse): NextResponse {
  r.headers.set("Cache-Control", "no-store");
  r.headers.set("X-Robots-Tag", "noindex, nofollow");
  r.headers.set("Content-Security-Policy-Report-Only", kurulumCsp());
  return r;
}

/**
 * İki iş yapar:
 *
 *  1. DİL + YOL ÇÖZÜMLEME
 *     Görünen adres           →  App Router'ın gördüğü adres
 *     /haber/deprem           →  /tr/news/deprem
 *     /en/news/quake          →  /en/news/quake
 *     /ar/khabar/xyz          →  /ar/news/xyz
 *     Kullanıcı Türkçe segment görür, kod tek bir kanonik ad kullanır.
 *
 *  2. OTURUM TAZELEME
 *     Supabase erişim jetonu kısa ömürlü. Burada tazelenmezse
 *     kullanıcı yorum yazarken "giriş yapmalısın" hatası alır.
 */

/**
 * Statik dosya mı?
 *
 * Uzantısı olan HER yol statik sayılır. Eskiden burada elle
 * yazılmış bir uzantı listesi vardı ve `.ttf` içinde yoktu:
 * `/fonts/YahooSans-Regular.ttf` dil yönlendirmesine giriyor,
 * `/tr/fonts/...` olarak yeniden yazılıyor ve 404 dönüyordu —
 * yazı tipinin bir türlü yüklenmemesinin sebebi buydu.
 *
 * Haber slug'ları `^[a-z0-9]+(-[a-z0-9]+)*$` biçiminde; nokta
 * içeremezler. Bu yüzden "noktalıysa dosyadır" kuralı güvenli.
 */
const PUBLIC_FILE = /\.[a-z0-9]{2,5}$/i;

/*
 * yama 314: yayındaki diller kayıttan (yonlendir() başında `dilKaydi()` yüklüyor).
 *
 * ⚠ VARSAYILAN DİL ÖNEKİ DE AYIKLANIYOR.
 *   `/tr/yayinci/iha` gibi adresler geldiğinde `tr` bir yol parçası sanılıyordu
 *   ve adres `/tr/tr/yayinci/iha` olarak yeniden yazılıp 404 dönüyordu.
 *   Varsayılan dil önekli adres yanlış değil, sadece kanonik değil — aşağıda
 *   kalıcı yönlendirmeyle öneksiz hâline çevriliyor.
 */
function detectLocale(path: string): { locale: Locale; rest: string } {
  const seg = path.split("/")[1] ?? "";
  if (dilVar(seg)) {
    return { locale: seg, rest: "/" + path.split("/").slice(2).join("/") };
  }
  return { locale: varsayilanDil(), rest: path };
}


/* ══════════════════════════════════════════════════════════════
   ZİYARET KAYDI — ARTIK BURADA DEĞİL

   ┌─ MIDDLEWARE YUMUŞAK GEZİNMEYİ GÖREMİYOR ⚠️ ───────────────┐
   │ Kayıt bir süre burada yazıldı. Ölçünce şu çıktı:          │
   │                                                              │
   │   Okur 4 sayfa gezdi  →  1 satır yazıldı                   │
   │                                                              │
   │ Sebebi: Next.js'te bir linke tıklamak YUMUŞAK GEZİNME.    │
   │ Tarayıcı HTML istemiyor, yalnızca RSC verisi çekiyor ve   │
   │ o istek `sayilmaz()` tarafından bilerek eleniyor — aksi    │
   │ halde fareyle üstüne gelinen her bağlantının prefetch'i   │
   │ ziyaret sayılırdı.                                          │
   │                                                              │
   │ Yani middleware yalnızca TAM SAYFA yüklemelerini görüyor. │
   │ Gerçek bir sitede gezinmenin çoğu yumuşak olduğu için     │
   │ sayılar ciddi biçimde EKSİK çıkıyordu.                     │
   │                                                              │
   │ Üstelik buradaki `void fetch(...)` kırılgandı: Edge        │
   │ çalışma ortamı yanıt gönderilince işlemi sonlandırabiliyor │
   │ ve bekletilmeyen istek yarıda kalabiliyor.                 │
   │                                                              │
   │ Kayıt artık TEK yerde: `/api/izle`. Orası hem tam         │
   │ yüklemeyi hem yumuşak gezinmeyi görüyor, gerçek ekran     │
   │ genişliğini biliyor ve bot kapısı kendiliğinden kuruluyor │
   │ — çünkü oraya ancak JavaScript çalıştıran bir tarayıcı    │
   │ ulaşabiliyor.                                                │
   │                                                              │
   │ Middleware'e kalan tek iş OTURUM ÇEREZİ. Çerez burada     │
   │ kuruluyor çünkü `httpOnly` olmalı ve her istekte          │
   │ tazelenmeli; `/api/izle` onu yalnızca okuyor.             │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/**
 * Bu istek için oturum çerezi kurulmalı mı?
 *
 * Varlık, API ve prefetch istekleri için gereksiz; yalnızca
 * gerçek sayfa açılışlarında kuruluyor.
 */
function sayfaIstegiMi(req: NextRequest, pathname: string): boolean {
  if (/\.[a-z0-9]{2,5}$/i.test(pathname)) return false;
  if (/^\/(api|_next|panel)/.test(pathname)) return false;

  /*
   * ⚠ EN GÜVENİLİR İŞARET: `Accept` başlığı.
   * Gerçek bir sayfa açılışı DAİMA `text/html` istiyor; veri
   * istekleri ve prefetch `*\/*` ya da `text/x-component`
   * gönderiyor.
   */
  const kabul = req.headers.get("accept") ?? "";
  if (!kabul.includes("text/html")) return false;

  const dest = req.headers.get("sec-fetch-dest");
  if (dest && dest !== "document") return false;

  /*
   * Bot'a çerez kurmaya gerek yok — zaten `/api/izle`
   * çağıramayacağı için hiçbir şey sayılmayacak.
   */
  return !botMu(req.headers.get("user-agent") ?? "");
}

/**
 * Oturum çerezini kurar ya da tazeler.
 *
 * ⚠ `httpOnly` KALIYOR.
 * `/api/izle` kimliği gövdeden değil bu çerezden okuyor;
 * tarayıcı JS'inin görmesine gerek yok. Görseydi taklit
 * edilebilirdi.
 */
function oturumCerezi(req: NextRequest, res: NextResponse, pathname: string): void {
  if (!sayfaIstegiMi(req, pathname)) return;

  const vid = req.cookies.get(OTURUM_CEREZ)?.value ?? crypto.randomUUID();

  /*
   * Her sayfa açılışında yeniden yazılıyor: okur gezindikçe
   * 30 dakikalık pencere ileri kayıyor ve oturum ortasında
   * kopmuyor.
   */
  res.cookies.set(OTURUM_CEREZ, vid, {
    maxAge: OTURUM_SURE, httpOnly: true, sameSite: "lax", path: "/",
    /* ⚠ HSTS var ama ilk ziyaret düz HTTP olabiliyor */
    secure: process.env.NODE_ENV === "production",
  });

  /* 66: kalıcı cihaz kimliği (panel › Erişim); yoksa ya da bozuksa yenisi, varsa ömrü tazelenir */
  const eski = req.cookies.get(CIHAZ_CEREZ)?.value;
  const cid = cihazKimligiMi(eski) ? eski : crypto.randomUUID();
  res.cookies.set(CIHAZ_CEREZ, cid, {
    maxAge: CIHAZ_SURE, httpOnly: true, sameSite: "lax", path: "/",
    secure: process.env.NODE_ENV === "production",
  });
}



/* ══════════════════════════════════════════════════════════════
   TEMİZ ADRES ÇÖZÜMLEME

   /egitim          → kategori
   /bursa           → şehir
   /hakkimizda      → sayfa
   /egitim/deprem   → haber (kategori altında)

   ┌─ HARİTA BELLEKTE TUTULUYOR ⚠️ ────────────────────────────┐
   │ Her istekte "bu bir kategori mi" diye veritabanına sormak  │
   │ sayfa yanıtına gecikme ekler. Harita bir kez çekilip 5     │
   │ dakika bellekte tutuluyor — birkaç yüz kısa metin, birkaç  │
   │ KB.                                                          │
   │                                                              │
   │ Süre dolunca ARKA PLANDA yenileniyor; istek beklemiyor.    │
   │ Yeni bir kategori en geç 5 dakikada tanınır hâle geliyor.  │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

interface YolHaritasi {
  kategori: Set<string>;
  sehir: Set<string>;
  sayfa: Set<string>;
}

let _harita: YolHaritasi | null = null;
let _haritaZaman = 0;
let _yenileniyor = false;
const HARITA_OMUR = 5 * 60_000;

async function haritayiCek(): Promise<YolHaritasi | null> {
  const { supabaseUrl, supabaseAnonKey } = publicConfig();
  if (!supabaseUrl || !supabaseAnonKey) return null;
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/rpc/yol_haritasi`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
      body: "{}",
    });
    if (!r.ok) return null;
    const j = (await r.json()) as {
      kategori?: string[]; sehir?: string[]; sayfa?: string[];
    };
    return {
      kategori: new Set(j.kategori ?? []),
      sehir: new Set(j.sehir ?? []),
      sayfa: new Set(j.sayfa ?? []),
    };
  } catch {
    return null;
  }
}

/*
 * 53: içeriği ayarlardan gelen kurumsal sayfalar — sayfa katmanı (`page/[slug]` › AYARDAN) bunları satırsız da
 * çiziyor; yol haritası yalnız yayındaki satırları verdiği için `/app` (kurulumda gizli açılan satır) 404'tü.
 */
const SABIT_SAYFALAR: ReadonlySet<string> = new Set(["hakkimizda", "kunye", "iletisim", "reklam", "app"]);

async function harita(): Promise<YolHaritasi | null> {
  const simdi = Date.now();

  /* Taze harita varsa doğrudan */
  if (_harita && simdi - _haritaZaman < HARITA_OMUR) return _harita;

  /*
   * Harita eskiyse ama ELDE VARSA: eskisini döndür, yenilemeyi
   * arka plana at. Okur beklemesin.
   */
  if (_harita) {
    if (!_yenileniyor) {
      _yenileniyor = true;
      void haritayiCek().then((y) => {
        if (y) { _harita = y; _haritaZaman = Date.now(); }
        _yenileniyor = false;
      });
    }
    return _harita;
  }

  /* İlk istek: beklemek zorunda */
  const y = await haritayiCek();
  if (y) { _harita = y; _haritaZaman = simdi; }
  return y;
}

async function yonlendir(req: NextRequest): Promise<NextResponse> {
  const { pathname, search } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/fonts") ||
    /*
     * QR yonlendirmesi dil onegi almamali.
     * Basilmis kodlar `/q/<kod>` tasiyor; middleware buna
     * `/tr/` eklerse kod calismaz hale gelirdi.
     */
    pathname.startsWith("/q/") ||
    /*
     * 30m: eşleyici artık bunları da geçiriyor (kurulum kapısı için);
     * dil çözümlemesine girmemeliler. `manifest.webmanifest` uzantısı
     * 5 harften uzun: PUBLIC_FILE onu tanımıyor.
     */
    pathname.startsWith("/.well-known/") ||
    pathname === "/manifest.webmanifest" ||
    /^\/(icon|apple-icon|opengraph-image)/.test(pathname) ||
    PUBLIC_FILE.test(pathname)
  ) {
    /* 32 (G-01): /q/… gibi HTML üretebilen yollar da isteğin nonce'unu görmeli (404 sayfası betik taşır) */
    return NextResponse.next({ request: { headers: req.headers } });
  }

  await dilKaydi();
  const { locale, rest } = detectLocale(pathname);
  const defaultLocale = varsayilanDil();

  /*
   * `/tr/...` → `/...` kalıcı yönlendirme (varsayılan dil önekli adres).
   * Aynı içeriğin iki adresten açılması arama motorları için
   * yinelenen içerik sayılıyor.
   */
  if (pathname === `/${defaultLocale}` || pathname.startsWith(`/${defaultLocale}/`)) {
    const hedef = req.nextUrl.clone();
    hedef.pathname = rest === "/" ? "/" : rest;
    hedef.search = search;
    return NextResponse.redirect(hedef, 308);
  }

  const parts = rest.split("/").filter(Boolean);

  /*
   * ESKİ HİZMET ADRESLERİ → YENİ KÖK ADRESLER
   *
   * ┌─ ADRES KISALDI, ESKİLER KIRILMADI ⚠️ ─────────────────────┐
   * │ `/hizmetler/hava-durumu` → `/hava-durumu`                  │
   * │                                                              │
   * │ Eski adresler arama motorlarında kayıtlı ve paylaşılmış    │
   * │ bağlantılarda duruyor. Rotayı taşıyıp yönlendirme          │
   * │ kurmasaydık hepsi 404 verir, biriken SEO değeri kaybolurdu.│
   * │                                                              │
   * │ 308 kullanılıyor (301 değil): 301 bazı tarayıcılarda POST  │
   * │ isteğini GET'e çeviriyor, 308 yöntemi koruyor. İkisi de    │
   * │ arama motorları için "kalıcı taşındı" anlamına geliyor.    │
   * │                                                              │
   * │ ⚠ Yalnızca ALT SAYFALAR yönlendiriliyor. `/hizmetler`      │
   * │ listesi kendi sayfası olarak duruyor.                       │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (parts.length >= 2) {
    const ilk = canonicalFromLocalized(locale, parts[0]) ?? parts[0];
    if (ilk === "services" && isServiceSlug(parts[1])) {
      const redirect = req.nextUrl.clone();
      redirect.pathname = `/${locale}/${parts.slice(1).join("/")}`;
      redirect.search = search;
      return NextResponse.redirect(redirect, 308);
    }
  }

  let canonicalPath = `/${locale}`;
  if (parts.length > 0) {
    const canon = canonicalFromLocalized(locale, parts[0]);
    if (canon) {
      canonicalPath += `/${canon}` + (parts.length > 1 ? "/" + parts.slice(1).join("/") : "");
    } else if (KANONIK_SEGMENTLER.includes(parts[0] as CanonicalSegment)) {
      /**
       * Kanonik ad doğrudan yazılmış: /city, /news ...
       *
       * Bunu sessizce kabul edersek aynı içerik hem /sehir hem
       * /city adresinden açılır — arama motoru için yinelenen
       * içerik. Kalıcı yönlendirmeyle tek adrese indiriyoruz.
       */
      const key = parts[0] as CanonicalSegment;
      const target = href(locale, key, parts.slice(1).join("/") || undefined);
      const redirect = req.nextUrl.clone();
      redirect.pathname = target;
      return NextResponse.redirect(redirect, 308);
    } else {
      /*
       * ⚠ TEMİZ ADRES ÇÖZÜMLEME.
       *
       * Buraya düşen adres bilinen bir segment değil. Kategori,
       * şehir ya da sayfa olabilir:
       *   /egitim         → kategori
       *   /bursa          → şehir
       *   /hakkimizda     → sayfa
       *   /egitim/deprem  → o kategorideki haber
       *
       * Harita bellekte; veritabanına her istekte gidilmiyor.
       */
      const ilk = parts[0]!;

      /*
       * ⚠ HİZMET SAYFALARI ARTIK KÖKTE.
       *
       * `/hava-durumu`, `/nobetci-eczane` gibi adresler
       * `app/[locale]/(hizmet)/[service]` rotasına düşüyor.
       * Rota grubu `(hizmet)` adrese yansımıyor.
       *
       * Bu kontrol kategori/şehir çözümlemesinden ÖNCE
       * yapılmalı: bir şehir ya da kategori yanlışlıkla
       * "trafik" adını taşıyorsa hizmet sayfası kazanmalı,
       * yoksa hizmete hiç erişilemez.
       */
      /*
       * yama 312: RSS — `/rss` site geneli, `/<kategori>/rss` kategori
       * akışı (panel › kategori › "RSS akışı"). Rota `app/rss.xml`;
       * kategori yoksa ya da akışı kapalıysa rota 404 veriyor.
       */
      if ((parts.length === 1 && ilk === "rss") || (parts.length === 2 && parts[1] === "rss")) {
        const urlR = req.nextUrl.clone();
        urlR.pathname = "/rss.xml";
        urlR.search = parts.length === 2 ? `?kategori=${encodeURIComponent(ilk)}` : "";
        return NextResponse.rewrite(urlR, { request: { headers: req.headers } });
      }

      if (parts.length === 1 && isServiceSlug(ilk)) {
        canonicalPath += `/${ilk}`;
        const urlS = req.nextUrl.clone();
        urlS.pathname = canonicalPath;
        urlS.search = search;
        const rhS = new Headers(req.headers);
        rhS.set("x-locale", locale);
        rhS.set("x-pathname", pathname);
        rhS.set("x-kb-bare", "0");
        rhS.set("x-kb-panel", "0");
        return NextResponse.rewrite(urlS, { request: { headers: rhS } });
      }

      /*
       * ⚠ YAZAR VE YAYINCI SAYFALARI.
       *
       * Bu adresler `segments` listesinde yok — dile göre
       * değişmiyorlar, her dilde aynı. Middleware onları
       * "tanınmayan segment" sayıp olduğu gibi geçiriyordu ve
       * `/tr/yazar/ahmet` diye bir dosya yolu olmadığı için
       * 404 dönüyordu.
       *
       * Dosya yolları: app/[locale]/yazar/[username] ve
       * app/[locale]/yayinci/[slug] — doğrudan eşleşiyor.
       */
      if ((ilk === "yazar" || ilk === "yayinci") && parts.length === 2) {
        canonicalPath += `/${parts.join("/")}`;
        const url0 = req.nextUrl.clone();
        url0.pathname = canonicalPath;
        url0.search = search;
        const rh = new Headers(req.headers);
        rh.set("x-locale", locale);
        rh.set("x-pathname", pathname);
        rh.set("x-kb-bare", "0");
        rh.set("x-kb-panel", "0");
        const r0 = NextResponse.rewrite(url0, { request: { headers: rh } });
        r0.headers.set("x-locale", locale);
        r0.headers.set("x-pathname", pathname);
        oturumCerezi(req, r0, pathname);
        return r0;
      }

      const h = await harita();

      if (h && parts.length === 1) {
        if (h.kategori.has(ilk))      canonicalPath += `/category/${ilk}`;
        else if (h.sehir.has(ilk))    canonicalPath += `/city/${ilk}`;
        /* 53: kurumsal sayfalar (içerik ayarlardan) satırı yoksa ya da gizliyse de açılır — /app 404 veriyordu */
        else if (h.sayfa.has(ilk) || SABIT_SAYFALAR.has(ilk)) canonicalPath += `/page/${ilk}`;
        else canonicalPath += `/${parts.join("/")}`;
      } else if (!h && parts.length === 1 && SABIT_SAYFALAR.has(ilk)) {
        /* harita okunamadıysa da (veritabanı geçici yanıtsız) kurumsal sayfalar açılır */
        canonicalPath += `/page/${ilk}`;
      } else if (
        h && parts.length === 2
        && (h.kategori.has(ilk) || h.sehir.has(ilk))
      ) {
        /*
         * ┌─ HABER HER KATEGORİ VE ŞEHİR ÖNEKİNDEN AÇILIR ⚠️ ────┐
         * │ İkinci parça haberin adresi. Önekin haberin GERÇEK   │
         * │ kategorisi olup olmadığı burada denetlenmiyor:       │
         * │                                                        │
         * │   /spor/mac-sonucu     → açılır (gerçek kategori)   │
         * │   /cevre/mac-sonucu    → açılır (başka kategori)    │
         * │   /karabuk/mac-sonucu  → açılır (şehir öneki)       │
         * │                                                        │
         * │ Önce yalnızca kategori kabul ediliyordu; şehir       │
         * │ önekiyle paylaşılan bağlantılar 404 veriyordu.       │
         * │                                                        │
         * │ ⚠ YİNELENEN İÇERİK SORUNU YOK. Haber sayfası         │
         * │ `alternates.canonical` ile haberin GERÇEK kategori   │
         * │ adresini bildiriyor; arama motoru hangi adresten     │
         * │ gelirse gelsin tek adresi dizinliyor. Okur kırık     │
         * │ bağlantı görmüyor, SEO bozulmuyor.                    │
         * │                                                        │
         * │ Haber gerçekten yoksa sayfa katmanı 404 veriyor —    │
         * │ bu kural var olmayan içeriği var göstermiyor.        │
         * └────────────────────────────────────────────────────────┘
         */
        canonicalPath += `/news/${parts[1]}`;
      } else {
        // Gerçekten tanınmayan: geçir, 404'ü sayfa katmanı versin.
        canonicalPath += `/${parts.join("/")}`;
      }
    }
  }

  const url = req.nextUrl.clone();
  url.pathname = canonicalPath;
  url.search = search;

  /**
   * SADE SAYFALAR
   *
   * Giriş, kayıt, şifre sıfırlama, profil tamamlama ve hesap
   * sayfalarında header/footer gösterilmez — bunlar uygulama
   * ekranları, site sayfası değil.
   *
   * Bilgi bir istek başlığıyla taşınıyor; layout sunucuda okuyor.
   * İstemcide `usePathname` ile yapılsaydı ilk boyamada header
   * görünüp sonra kaybolurdu.
   */
  /**
   * TAM SADE: header de footer de yok (giriş ekranları).
   * YARI SADE: header var, footer yok (hesap paneli) — kullanıcı
   * panelde de siteye dönebilmeli.
   */
  const bareSegments = ["login", "signup", "reset-password",
                        "complete-profile", "verify-email",
                        /*
                         * ⚠ REELS DE TAM SADE.
                         *
                         * Tam ekran video akışı; başlık, alt bilgi ve
                         * mobil sekme çubuğu ekranı bölüyordu. Çıkış
                         * için sol üstte kendi "Ana sayfa" düğmesi var.
                         */
                        "reels",
                        /*
                         * ⚠ UYGULAMA SAYFASI DA TAM SADE.
                         *
                         * Burada KANONİK yol yazılı: okur `/app`
                         * yazıyor, yukarıdaki yeniden yazma bunu
                         * `/tr/page/app` yapıyor ve bu satır o yolu
                         * görüyor. `"app"` yazılsaydı hiç eşleşmezdi.
                         *
                         * ⚠ `sayfa-turu.ts` İÇİNDE İKİ BİÇİM BİRDEN
                         *   duruyor (istemci genel adresi görüyor);
                         *   biri değişirse diğeri de değişecek.
                         */
                        "page/app",
                        /*
                         * ┌─ BÜLTEN SAYFALARI DA TAM SADE ⚠️ ──────────┐
                         * │ Maildeki bağlantıdan gelen okur tek bir   │
                         * │ iş için geliyor: aboneliğini bırakmak ya  │
                         * │ da tercihini değiştirmek. Başlık, alt     │
                         * │ bilgi, reklam şeritleri ve mobil sekme    │
                         * │ çubuğu o işi gömüyor ve ekranı kaydırma   │
                         * │ gerektiriyordu.                             │
                         * │                                              │
                         * │ ⚠ BU ÜÇ YOL ÇEVRİLMİYOR (bkz.             │
                         * │   `lib/bulten-yol.ts`): maildeki bağlantı  │
                         * │   her dilde aynı biçimde yazılıyor.        │
                         * └────────────────────────────────────────────────┘
                         */
                        "bulten-tercih", "bulten-cikis", "bulten-onay"];
  const panelSegments = ["account"];
  const isBare = bareSegments.some(
    (seg) => url.pathname === `/${locale}/${seg}` ||
             url.pathname.startsWith(`/${locale}/${seg}/`),
  );

  const isPanel = panelSegments.some(
    (seg) => url.pathname === `/${locale}/${seg}` ||
             url.pathname.startsWith(`/${locale}/${seg}/`),
  );

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-kb-bare", isBare ? "1" : "0");
  requestHeaders.set("x-kb-panel", isPanel ? "1" : "0");

  const res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  res.headers.set("x-locale", locale);
  res.headers.set("x-pathname", pathname);

  /* --- Oturum tazeleme ------------------------------------
   *
   * ┌─ HER İSTEKTE AĞ ÇAĞRISI ⚠️ ────────────────────────────────┐
   * │ `auth.getUser()` Supabase sunucusuna gidiyor ve middleware│
   * │ o yanıtı BEKLİYORDU. Yani her sayfa açılışı, kendi        │
   * │ verisini çekmeden önce bir tur ağ gecikmesi yiyordu.       │
   * │                                                              │
   * │ Oturum çerezi yoksa (ziyaretçilerin çoğu) bu çağrının     │
   * │ hiçbir karşılığı yok: tazelenecek bir şey yok.             │
   * │                                                              │
   * │ ⚠ ÇEREZ VARSA DA HER SEFERİNDE GEREKMİYOR.                 │
   * │ Jeton bir saat geçerli; her istekte tazelemek gereksiz.    │
   * │ Yalnızca son kontrolün üstünden beş dakika geçtiyse        │
   * │ yapılıyor — süre çereze yazılıyor.                          │
   * └──────────────────────────────────────────────────────────────┘
   */
  const { supabaseUrl, supabaseAnonKey: supabaseKey } = publicConfig();

  /* Supabase oturum çerezleri `sb-` ile başlıyor */
  const oturumVar = req.cookies.getAll().some((c) => c.name.startsWith("sb-"));

  const SON_KONTROL = "kb-oturum-kontrol";
  const simdi = Date.now();
  /*
   * ┌─ ÇEREZ DEĞERİ DOĞRULANIYOR ⚠️ ─────────────────────────────┐
   * │ `kb-oturum-kontrol` tarayıcı JS'ine açıktı ve değeri hiç  │
   * │ denetlenmiyordu. `document.cookie` ile İLERİ bir zaman    │
   * │ damgası yazılırsa `simdi - sonKontrol` negatif kalıyor ve │
   * │ middleware oturumu BİR DAHA tazelemiyor: kullanıcı sayfada│
   * │ giriş yapmış görünürken her yazma isteği 401 alıyor.      │
   * │                                                              │
   * │ Çerez artık `httpOnly` (aşağıda) ve değeri hem sayı hem   │
   * │ GEÇMİŞ olmak zorunda; bozuk değer "hiç kontrol edilmedi"  │
   * │ sayılıyor.                                                   │
   * └──────────────────────────────────────────────────────────────┘
   */
  const ham = Number(req.cookies.get(SON_KONTROL)?.value ?? 0);
  const sonKontrol = Number.isFinite(ham) && ham > 0 && ham <= simdi ? ham : 0;
  const tazeGerek = simdi - sonKontrol > 5 * 60 * 1000;

  if (supabaseUrl && supabaseKey && oturumVar && tazeGerek) {
    const sb = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) =>
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
      },
    });
    await sb.auth.getUser();

    res.cookies.set(SON_KONTROL, String(simdi), {
      path: "/",
      maxAge: 60 * 60,
      sameSite: "lax",
      /* ⚠ Tarayıcı JS'i bu değeri yazamasın — bkz. yukarıdaki not */
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  }

  /*
   * Oturum çerezi — ziyaret kaydı `/api/izle` tarafında.
   * Middleware yumuşak gezinmeyi göremediği için kayıt
   * oradan yazılıyor (bkz. yukarıdaki açıklama).
   */
  oturumCerezi(req, res, pathname);

  return res;
}

export const config = {
  // Statik varlıklar middleware'e hiç uğramasın.
  /*
   * ┌─ API VE VARLIKLAR DIŞARIDA ⚠️ ─────────────────────────────┐
   * │ Desen yalnızca `_next/static`, `_next/image`, `fonts` ve  │
   * │ `favicon` hariç her şeyi yakalıyordu: `/api/*` çağrıları, │
   * │ `robots.txt`, `sitemap.xml`, ikonlar, manifest…            │
   * │                                                              │
   * │ Bir sayfa 15-20 istek yapıyor; her biri middleware'den    │
   * │ geçip dil çözümlemesi ve çerez işlemesi yapıyordu.        │
   * │ Yükleme gözle görülür biçimde uzuyordu.                     │
   * │                                                              │
   * │ ⚠ `/api` ÖZELLİKLE ÖNEMLİ.                                  │
   * │ Kendi uçlarımız dil yönlendirmesine tabi değil; yakalanıp │
   * │ `/tr/api/...` adresine yönlendirilme riski vardı.          │
   * └──────────────────────────────────────────────────────────────┘
   */
  /*
   * ⚠ TEK SATIR, BİRLEŞTİRME YOK.
   * Next.js bu alanı derleme sırasında statik olarak okuyor;
   * dize birleştirme ("a" + "b") tanınmıyor ve derleme
   * kırılıyor.
   */
  /*
   * 30m: `/api`, `.well-known`, robots/sitemap/manifest de geçiyor —
   * kurulum kipinde onlar da kapalı olmalı. Bağlıyken bu yollar
   * `yonlendir()`ün ilk satırında dil çözümlemesine girmeden dönüyor
   * (çerez ve harita işi yok); maliyet bir bellek okuması.
   */
  matcher: ["/((?!_next/static|_next/image|fonts|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?|ttf|css|js|map)$).*)"],
  /*
   * 50: Next 16 — dosya `middleware.ts` → `proxy.ts`. Proxy HER ZAMAN Node'da
   * çalışıyor (ayar paketi süreç belleğinde ve diskte olduğu için zaten öyleydi);
   * `runtime` alanı artık yazılamıyor, yazılırsa derleme duruyor.
   */
};
