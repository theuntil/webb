/**
 * Dil yapılandırması ve URL şeması.
 *
 * ┌─ DİLLER VERİTABANINDA (yama 314) ─────────────────────────────────────┐
 * │ Sitenin dilleri panelden yönetiliyor (Ayarlar › Dil): eklenir,         │
 * │ yapay zekâyla çevrilir, incelenir, yayınlanır. Kodda yalnız TÜRKÇE     │
 * │ var — içeriğin ve sözlüğün temel dili (tr.json). Öteki her dil          │
 * │ (İngilizce, Arapça, Fransızca, Farsça…) çalışırken `public_diller()`   │
 * │ ucundan gelen kayıtla tanınır; kod değişmeden eklenir.                  │
 * │                                                                          │
 * │ Varsayılan dil ön eksiz:   /haber/slug                                  │
 * │ Öteki diller ön ekli:      /en/news/slug  ·  /fa/news/slug              │
 * │                                                                          │
 * │ Yol parçaları dilin kaydından (panelde değiştirilebilir); kayıtta yoksa │
 * │ Türkçede TEMEL_YOLLAR, öteki dilde YEDEK_YOLLAR. Middleware görünen     │
 * │ parçayı kanonik segmente (news/category/city…) çevirip App Router'a     │
 * │ veriyor.                                                                 │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ┌─ KAYIT globalThis'TE ⚠️ ──────────────────────────────────────────────┐
 * │ Next aynı dosyayı farklı katmanlarda (middleware, sunucu bileşeni,     │
 * │ istemci bileşeninin sunucu çizimi, instrumentation) AYRI modül örneği   │
 * │ olarak yüklüyor. Modül değişkeni her örnekte ayrı kalırdı: biri         │
 * │ güncellenir, öteki eski listeyle bağlantı üretirdi. Süreç başına tek    │
 * │ kayıt: globalThis (tarayıcıda window). Sunucuda `dilKaydi()`            │
 * │ (kayit-sunucu.ts) doldurur; tarayıcıda kök yerleşimin gönderdiği liste  │
 * │ `SozlukSaglayici` içinde kaydediliyor.                                  │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

export type Locale = string;

/** İçeriğin ve sözlüğün temel dili: haberler Türkçe yazılır; sözlüğün kaynağı tr.json */
export const TEMEL_DIL: Locale = "tr";

/*
 * ⚠ Aşağıdaki iki nesne JSON olarak da okunuyor (kurulum üreticisi scripts/y314/uret.py:
 *   Türkçenin adres parçaları ve yeni dilin öntanımlısı veritabanına buradan yazılıyor).
 *   Çift tırnak, sondaki virgül yok, yorum yok.
 * Soldaki adlar App Router klasör adları: değiştirilmemeli.
 */
export const TEMEL_YOLLAR = {
  "seg": {
    "news": "haber", "category": "kategori", "city": "sehir", "search": "arama", "video": "video",
    "reels": "reels", "account": "hesabim", "login": "giris", "signup": "kayit",
    "complete-profile": "profil-tamamla", "page": "sayfa", "politikalar": "politikalar",
    "yazarlar": "yazarlar", "reset-password": "sifre-sifirla", "verify-email": "eposta-dogrula",
    "services": "hizmetler", "konu": "konu", "konum": "konum"
  },
  "hizmet": {
    "weather": "hava-durumu", "markets": "piyasalar", "prayer": "namaz-vakitleri", "scores": "skorlar",
    "pharmacy": "nobetci-eczane", "earthquake": "deprem", "onthisday": "tarihte-bugun"
  },
  "hesap": { "new": "yeni", "edit": "duzenle", "stats": "istatistik" }
} as const;

/** Kaydında adres parçası olmayan dilin öntanımlısı (veritabanında kb_dil_yol_yedek ile aynı) */
export const YEDEK_YOLLAR = {
  "seg": {
    "news": "news", "category": "category", "city": "city", "search": "search", "video": "video",
    "reels": "reels", "account": "account", "login": "login", "signup": "signup",
    "complete-profile": "complete-profile", "page": "page", "politikalar": "policies",
    "yazarlar": "authors", "reset-password": "reset-password", "verify-email": "verify-email",
    "services": "services", "konu": "topic", "konum": "location"
  },
  "hizmet": {
    "weather": "weather", "markets": "markets", "prayer": "prayer-times", "scores": "scores",
    "pharmacy": "pharmacy", "earthquake": "earthquake", "onthisday": "on-this-day"
  },
  "hesap": { "new": "new", "edit": "edit", "stats": "stats" }
} as const;

export type CanonicalSegment = keyof typeof TEMEL_YOLLAR.seg;
export type ServiceKey = keyof typeof TEMEL_YOLLAR.hizmet;
export type AccountSection = keyof typeof TEMEL_YOLLAR.hesap;

export const KANONIK_SEGMENTLER = Object.keys(TEMEL_YOLLAR.seg) as CanonicalSegment[];
export const HIZMETLER = Object.keys(TEMEL_YOLLAR.hizmet) as ServiceKey[];
export const HESAP_BOLUMLERI = Object.keys(TEMEL_YOLLAR.hesap) as AccountSection[];

export interface DilYollari {
  seg?: Partial<Record<CanonicalSegment, string>>;
  hizmet?: Partial<Record<ServiceKey, string>>;
  hesap?: Partial<Record<AccountSection, string>>;
}

/** `public_diller()` satırı (yalnız yayındaki diller) */
export interface DilBilgisi {
  kod: Locale;
  ad: string;
  yon: "ltr" | "rtl";
  etiket: string;
  bayrak: string | null;
  varsayilan: boolean;
  sira: number;
  yollar: DilYollari;
}

const TURKCE: DilBilgisi = {
  kod: TEMEL_DIL, ad: "Türkçe", yon: "ltr", etiket: "tr-TR", bayrak: "tr",
  varsayilan: true, sira: 0, yollar: {},
};

const KOD = /^[a-z]{2,3}$/;
const PARCA = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function etiketDogrula(etiket: unknown, kod: string): string {
  if (typeof etiket === "string" && etiket.length <= 35) {
    try {
      const [k] = Intl.getCanonicalLocales(etiket);
      if (k) return k;
    } catch { /* geçersiz BCP-47: dil koduna düşülür */ }
  }
  return kod;
}

function grupTemizle<K extends string>(ham: unknown, adlar: readonly K[]): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!ham || typeof ham !== "object") return out;
  const o = ham as Record<string, unknown>;
  for (const ad of adlar) {
    const v = o[ad];
    if (typeof v === "string" && v.length <= 40 && PARCA.test(v)) out[ad] = v;
  }
  return out;
}

/** Sunucudan gelen satırı doğrula; bozuksa null (bozuk kayıt siteyi kırmasın) */
export function dilBilgisiTemizle(ham: unknown): DilBilgisi | null {
  if (!ham || typeof ham !== "object") return null;
  const o = ham as Record<string, unknown>;
  const kod = typeof o.kod === "string" ? o.kod : "";
  if (!KOD.test(kod)) return null;
  const y = (o.yollar && typeof o.yollar === "object" ? o.yollar : {}) as Record<string, unknown>;
  return {
    kod,
    ad: typeof o.ad === "string" && o.ad.trim() ? o.ad.trim().slice(0, 60) : kod.toUpperCase(),
    yon: o.yon === "rtl" ? "rtl" : "ltr",
    etiket: etiketDogrula(o.etiket, kod),
    bayrak: typeof o.bayrak === "string" && /^[a-z]{2}$/.test(o.bayrak) ? o.bayrak : null,
    varsayilan: o.varsayilan === true,
    sira: typeof o.sira === "number" && Number.isFinite(o.sira) ? o.sira : 100,
    yollar: {
      seg: grupTemizle(y.seg, KANONIK_SEGMENTLER),
      hizmet: grupTemizle(y.hizmet, HIZMETLER),
      hesap: grupTemizle(y.hesap, HESAP_BOLUMLERI),
    },
  };
}

interface Kayit {
  liste: readonly DilBilgisi[];
  kodlar: readonly Locale[];
  varsayilan: Locale;
  harita: ReadonlyMap<Locale, DilBilgisi>;
  imza: string;
}

function kur(liste: readonly DilBilgisi[]): Kayit {
  const gorulen = new Set<string>();
  const temiz = [...liste]
    .filter((d) => (gorulen.has(d.kod) ? false : (gorulen.add(d.kod), true)))
    .sort((a, b) => Number(b.varsayilan) - Number(a.varsayilan) || a.sira - b.sira || a.kod.localeCompare(b.kod));
  const son = temiz.length ? temiz : [TURKCE];
  return {
    liste: son,
    kodlar: son.map((d) => d.kod),
    varsayilan: (son.find((d) => d.varsayilan) ?? son[0]).kod,
    harita: new Map(son.map((d) => [d.kod, d])),
    imza: JSON.stringify(son),
  };
}

const ANAHTAR = "__KB_DIL_KAYDI";
function depo(): Kayit {
  const g = globalThis as unknown as Record<string, Kayit | undefined>;
  return (g[ANAHTAR] ??= kur([TURKCE]));
}

/**
 * Dil kaydını değiştir (sunucuda dilKaydi(), tarayıcıda SozlukSaglayici çağırır).
 * Geçersiz ya da boş liste kaydı değiştirmez: son sağlam kayıt kalır.
 */
export function dilleriAyarla(ham: unknown): readonly DilBilgisi[] {
  const liste = Array.isArray(ham)
    ? ham.map(dilBilgisiTemizle).filter((d): d is DilBilgisi => d !== null)
    : [];
  if (liste.length === 0) return depo().liste;
  const yeni = kur(liste);
  if (yeni.imza !== depo().imza) {
    (globalThis as unknown as Record<string, Kayit>)[ANAHTAR] = yeni;
  }
  return depo().liste;
}

/** Yayındaki diller (varsayılan önce, sonra panelin sırası) */
export const dilListesi = (): readonly DilBilgisi[] => depo().liste;
export const dilKodlari = (): readonly Locale[] => depo().kodlar;
/** Ön eksiz dil (panelde "varsayılan") */
export const varsayilanDil = (): Locale => depo().varsayilan;
export const dilVar = (l: string | null | undefined): l is Locale => !!l && depo().harita.has(l);
export const dilBilgisi = (l: Locale): DilBilgisi | undefined => depo().harita.get(l);

/** Dilin kendi adıyla görünen adı ("Français") */
export const dilAdi = (l: Locale): string =>
  depo().harita.get(l)?.ad ?? (l === TEMEL_DIL ? TURKCE.ad : l.toUpperCase());

/** Dil seçicideki bayrak (flagcdn ülke kodu) */
export const dilBayragi = (l: Locale): string | null =>
  depo().harita.has(l) ? depo().harita.get(l)!.bayrak : l === TEMEL_DIL ? TURKCE.bayrak : null;

/** Tarih/sayı biçimlendirmesi için BCP-47 etiketi */
export const dilEtiketi = (l: Locale): string =>
  depo().harita.get(l)?.etiket ?? (l === TEMEL_DIL ? TURKCE.etiket : etiketDogrula(l, TEMEL_DIL));

/** Sayaçlarda Latin rakam (sağdan sola dillerde de "1.234") */
export const sayiEtiketi = (l: Locale): string => (isRtl(l) ? `${dilEtiketi(l)}-u-nu-latn` : dilEtiketi(l));

/** Sağdan sola akan dil; yerleşim `dir` bunu okur */
export const isRtl = (l: Locale): boolean => depo().harita.get(l)?.yon === "rtl";

/** Open Graph `og:locale` biçimi (tr_TR) */
export const ogDili = (l: Locale): string => dilEtiketi(l).replace(/-/g, "_");

/**
 * Haberlerin yazıldığı dilin sitedeki karşılığı (RSS, haber haritası): Türkçe
 * yayındaysa Türkçe, değilse varsayılan dil (okur o dilde açar, çeviri yoksa
 * Türkçe metni görür).
 */
export const icerikDili = (): Locale => (dilVar(TEMEL_DIL) ? TEMEL_DIL : varsayilanDil());

/** Varsayılan dilde ön ek yok */
export const dilOneki = (l: Locale): string => (l === varsayilanDil() ? "" : `/${l}`);

/* ── adres parçaları ─────────────────────────────────────────────────── */

type Grup = keyof DilYollari;
function parca<G extends Grup>(l: Locale, grup: G, ad: string): string {
  const kayit = depo().harita.get(l)?.yollar[grup] as Record<string, string> | undefined;
  const yedek = (l === TEMEL_DIL ? TEMEL_YOLLAR : YEDEK_YOLLAR)[grup] as Record<string, string>;
  return kayit?.[ad] ?? yedek[ad] ?? ad;
}

/** Dilde görünen yol parçası: ("tr", "news") → "haber" */
export const yolParcasi = (l: Locale, key: CanonicalSegment): string => parca(l, "seg", key);
/** Dilde görünen hizmet adresi: ("tr", "weather") → "hava-durumu" */
export const hizmetParcasi = (l: Locale, key: ServiceKey): string => parca(l, "hizmet", key);
/** Dilde görünen hesap alt sayfası: ("tr", "new") → "yeni" */
export const hesapParcasi = (l: Locale, key: AccountSection): string => parca(l, "hesap", key);

/** Bir grubun bütün dillerdeki yazımları (paylaşılmış bağlantı başka dilin yazımıyla gelebilir) */
function tumYazimlar<G extends Grup>(grup: G, ad: string): string[] {
  const out = new Set<string>([
    (TEMEL_YOLLAR[grup] as Record<string, string>)[ad],
    (YEDEK_YOLLAR[grup] as Record<string, string>)[ad],
  ]);
  for (const d of depo().liste) {
    const v = (d.yollar[grup] as Record<string, string> | undefined)?.[ad];
    if (v) out.add(v);
  }
  return [...out].filter(Boolean);
}

/**
 * HESAP ALT SAYFALARI
 * /hesabim/yeni · /hesabim/duzenle/{id}
 */
export function accountHref(locale: Locale, key: AccountSection, id?: string): string {
  const base = `${href(locale, "account")}/${hesapParcasi(locale, key)}`;
  return id ? `${base}/${id}` : base;
}

/** "yeni" → "new"; tanınmazsa null */
export function accountFromSlug(locale: Locale, slug: string): AccountSection | null {
  for (const key of HESAP_BOLUMLERI) if (hesapParcasi(locale, key) === slug) return key;
  for (const key of HESAP_BOLUMLERI) if (tumYazimlar("hesap", key).includes(slug)) return key;
  return null;
}

/**
 * Dile göre yazılmış hizmet adresi: /hava-durumu · /en/weather
 *
 * ┌─ ADRES KISALDI ⚠️ ────────────────────────────────────────┐
 * │ Önce `/tr/hizmetler/hava-durumu` idi. "hizmetler" ara     │
 * │ segmenti kullanıcıya hiçbir şey söylemiyor, adresi        │
 * │ uzatıyor ve paylaşıldığında hantal duruyordu.             │
 * │                                                              │
 * │ ⚠ ESKİ ADRESLER KIRILMIYOR. `/hizmetler/hava-durumu`      │
 * │ middleware'de 308 ile yenisine yönlendiriliyor.           │
 * └──────────────────────────────────────────────────────────┘
 * (yama 314: varsayılan dilde ön ek yok — eskiden `/tr/...` üretip
 *  middleware'in yönlendirmesini bekliyordu.)
 */
export function serviceHref(locale: Locale, key: ServiceKey): string {
  return `${dilOneki(locale)}/${hizmetParcasi(locale, key)}`;
}

/**
 * Bir yol parçası hizmet adresi mi?
 *
 * Middleware ve rota çözümü bunu kullanıyor; hizmet slug'ları
 * kökte olduğu için kategori/şehir adresleriyle karışmaması gerekiyor.
 */
export function isServiceSlug(slug: string): boolean {
  return HIZMETLER.some((key) => tumYazimlar("hizmet", key).includes(slug));
}

/** "hava-durumu" → "weather"; tanınmazsa null */
export function serviceFromSlug(locale: Locale, slug: string): ServiceKey | null {
  for (const key of HIZMETLER) if (hizmetParcasi(locale, key) === slug) return key;
  // Başka dilin yazımıyla gelen adresi de kabul et (paylaşılan bağlantı)
  for (const key of HIZMETLER) if (tumYazimlar("hizmet", key).includes(slug)) return key;
  return null;
}

/** "haber" → "news" (middleware bunu kullanır) */
export function canonicalFromLocalized(locale: Locale, seg: string): CanonicalSegment | null {
  for (const key of KANONIK_SEGMENTLER) if (yolParcasi(locale, key) === seg) return key;
  return null;
}

/**
 * Uygulama içinde link üretmenin TEK yolu.
 * Elle string birleştirme yapma; dil ön ekini burası hallediyor.
 *
 * ⚠ KATEGORİ VE ŞEHİR ÖNEKSİZ: `/egitim`, `/bursa`. Gelen adresin kategori mi
 *   şehir mi olduğuna middleware bellekteki haritadan bakıyor.
 */
const ONEKSIZ: readonly string[] = ["category", "city"];

export function href(locale: Locale, seg: CanonicalSegment | "home", slug?: string): string {
  const prefix = dilOneki(locale);
  if (seg === "home") return prefix || "/";
  if (slug && ONEKSIZ.includes(seg)) return `${prefix}/${slug}`;
  const s = yolParcasi(locale, seg);
  return slug ? `${prefix}/${s}/${slug}` : `${prefix}/${s}`;
}

/**
 * Haberin adresi — kategori altında: `/asayis/deprem`.
 * ⚠ Kategori yoksa `/haber/slug` (middleware onu da tanıyor).
 */
export function haberYolu(locale: Locale, slug: string, kategoriSlug?: string | null): string {
  const prefix = dilOneki(locale);
  if (kategoriSlug) return `${prefix}/${kategoriSlug}/${slug}`;
  return `${prefix}/${yolParcasi(locale, "news")}/${slug}`;
}

/** Aynı sayfanın başka dildeki karşılığı (dil seçici için) */
export function switchLocalePath(target: Locale, seg: CanonicalSegment | "home", slug?: string): string {
  return href(target, seg, slug);
}

/**
 * Dinamik segment `string` gelir. Yayındaki dilse kendisi, değilse varsayılan
 * dil döner (404'ü sayfanın kendi içeriği verir; dil yüzünden 404 atmak
 * yanlış olurdu — kök yerleşim bilinmeyen dili ayrıca 404'e çeviriyor).
 */
export function assertLocale(value: string): Locale {
  return dilVar(value) ? value : varsayilanDil();
}

/**
 * Yazar ve yayıncı sayfalarının adresi.
 * ⚠ `yazar` ve `yayinci` her dilde aynı; ön ek kuralı aynı (varsayılanda yok).
 */
export function profilYolu(locale: Locale, tur: "yazar" | "yayinci", slug: string): string {
  return `${dilOneki(locale)}/${tur}/${slug}`;
}
