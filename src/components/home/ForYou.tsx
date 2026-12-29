"use client";
import { Fragment, useEffect, useRef, useState, useCallback } from "react";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";
import { href, type Locale, haberYolu} from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Article, ImzaGorseli } from "@/lib/types";
import ImzaRozeti from "@/components/site/ImzaRozeti";
import { pickImage, assetUrl } from "@/lib/media";
import { articleMinutes } from "@/lib/format";
import ViewToggle, { type FeedView } from "./ViewToggle";
import Icon from "@/components/ui/Icon";
import CocukKapak from "@/components/site/CocukKapak";
import { katRenkDegiskenleri } from "@/lib/renk";
import Link from "next/link";
import { GoreliZaman } from "@/components/site/ZamanSaglayici";

/**
 * SANA ÖZEL AKIŞI
 *
 * İki görünüm, sağdaki anahtarla değişir:
 *   kart  — kaynak künyesi + büyük görsel + özet (varsayılan)
 *   liste — solda küçük görsel, sağda başlık (daha yoğun)
 *
 * Seçim `localStorage`'a yazılır; okur her ziyarette aynı
 * görünümle karşılaşır.
 */


/** Karta çizilen alanlar — API de bu biçimi döndürür. */
export interface FeedItem {
  /** Haber adresi kategori altında kurulur; yoksa eski biçim */
  category_slug?: string | null;
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  byline: string | null;
  son_dakika: boolean;
  /* Çocuk modunda kapak basmak için */
  cocuk_guvenli: boolean | null;
  published_at: string;
  category_name: string | null;
  category_color: string | null;
  city_name: string | null;
  city_slug: string | null;
  source_name: string | null;
  source_logo: string | null;
  /** 43: künye görseli (ajans/kurum logosu ya da yazar fotoğrafı) — veri katmanında çözülmüş */
  imza: ImzaGorseli | null;
  minutes: number;
  comment_count: number;
  thumb: string | null;
  card: string | null;
  color: string | null;
  ai: string | null;
}

/** Sunucudan gelen tam Article'ı kart biçimine indir. */
function toItem(a: Article): FeedItem {
  return {
    id: a.id, slug: a.slug, title: a.title, summary: a.summary,
    byline: a.byline, son_dakika: a.son_dakika, published_at: a.published_at,
    cocuk_guvenli: a.cocuk_guvenli ?? null,
    category_name: a.category_name, category_color: a.category_color,
    city_name: a.city_name, city_slug: a.city_slug,
    source_name: a.source_name, source_logo: assetUrl(a.source_logo), imza: a.imza ?? null,
    minutes: articleMinutes(a), comment_count: a.stats?.comment_count ?? 0,
    thumb: pickImage(a.cover, "thumb", a.cover_url), card: pickImage(a.cover, "card", a.cover_url),
    color: a.cover?.dominant_color ?? null, ai: a.ai?.ozet ?? null,
  };
}

/*
 * ══════════════════════════════════════════════════════════════
 *  MOBİLDE WIDGET ARASI
 *
 *  ┌─ WIDGET'LAR EN ALTTA KALIYORDU ⚠️ ─────────────────────────┐
 *  │ Masaüstünde yan sütun haberlerin yanında duruyor. Mobilde │
 *  │ o sütun akışın ALTINA düşüyor: okur onlarca haberi geçmeden│
 *  │ piyasa, namaz ya da deprem bilgisini hiç görmüyordu.       │
 *  │                                                              │
 *  │ Artık her dört haberde bir araya giriyorlar.               │
 *  │                                                              │
 *  │ ⚠ SIRAYLA VE TEKRARSIZ. Widget sayısı bitince yenisi       │
 *  │ eklenmiyor; aynı widget iki kez çıkmıyor.                   │
 *  └──────────────────────────────────────────────────────────────┘
 * ══════════════════════════════════════════════════════════════
 */
const ARA_SIKLIK = 4;

function araVer(
  aralar: React.ReactNode[] | undefined,
  index: number,
): React.ReactNode {
  if (!aralar?.length) return null;

  /* 4. öğeden sonra ilk widget (index 3, 7, 11 …) */
  if ((index + 1) % ARA_SIKLIK !== 0) return null;

  const sira = Math.floor((index + 1) / ARA_SIKLIK) - 1;
  const w = aralar[sira];
  if (!w) return null;

  return <div className="kb-akis-ara">{w}</div>;
}

export default function ForYou({
  articles, locale, dict, mobilAralar, title, sidebar,
  sonsuzAkis = true, ikiKolon = false, kaynak,
}: {
  articles: Article[];
  /*
   * Mobilde haberlerin ARASINA serpiştirilecek widget'lar.
   *
   * ⚠ MASAÜSTÜNDE BASILMIYOR.
   * Orada yan sütun var; aynı widget iki kez görünürdü.
   */
  mobilAralar?: React.ReactNode[];
  locale: Locale;
  dict: Dictionary;
  title: string;
  /*
   * ⚠ SONSUZ AKIŞ ANA SAYFAYA ÖZEL.
   *
   * Kaydırınca `/api/feed`'den TÜM SİTEDEN haber çekiliyor.
   * Ana sayfada doğru davranış ama yazar/yayıncı sayfasında
   * felaket: bir yazarın tek haberi varken altına başkalarının
   * haberleri diziliyor ve hepsi o yazara aitmiş gibi
   * görünüyordu.
   *
   * O sayfalarda `false` geçiliyor — yalnızca sunucudan gelen
   * liste gösteriliyor.
   */
  sonsuzAkis?: boolean;
  /*
   * ⚠ AÇIK SEÇENEK — `sidebar`DAN TÜRETİLMİYOR.
   *
   * Önce "yan sütun yoksa iki kolon" varsayılıyordu. Ama ana
   * sayfa da `sidebar` geçmiyor (yan sütununu kendi
   * yerleşiminde ayrı çiziyor); sonuçta ana sayfadaki "size
   * özel" akışı istenmediği hâlde iki kolona düştü.
   *
   * Artık yalnızca açıkça isteyen sayfa (yazar, yayıncı)
   * alıyor.
   */
  ikiKolon?: boolean;
  /*
   * Sonsuz akışın hangi listeden devam edeceği.
   * Verilmezse ana sayfa akışı kullanılıyor.
   */
  /*
   * ⚠ ESKİ `kategori` / `sehir` ÖZELLİKLERİ BİLEREK YOK.
   *   Bir zamanlar duruyordu ama istek adresine HİÇ eklenmiyordu:
   *   süzülmüş bir akışta aşağı kaydırmak ana sayfa haberlerini
   *   getirirdi. 43'ten beri süzgeç tek yerden, aşağıdaki
   *   `kaynak` ile veriliyor ve gerçekten istek adresine yazılıyor.
   */
  /**
   * Yan sütun (bülten, lig tablosu, piyasalar…).
   *
   * Sunucu bileşeni olarak dışarıdan geçiliyor. Böylece başlık
   * satırı SAYFANIN TAMAMINI kaplayabiliyor ve görünüm anahtarı
   * en sağa, bültenin üstüne hizalanıyor. Anahtar akış sütununun
   * içinde kalsaydı sayfanın ortasında duruyordu.
   */
  sidebar?: React.ReactNode;
  /*
   * 43: KATEGORİ VE KONUM SAYFALARI DA BU AKIŞI KULLANIYOR (okur: "kategori,
   *     şehir sayfalarında ana sayfadaki 'Sana özel'deki kart görünümü seçimi
   *     olsun"). Süzgeç istek adresine GERÇEKTEN ekleniyor (`/api/feed`
   *     `category` / `konum`); yukarıdaki eski ölü özelliklerin tersine.
   */
  kaynak?: { kategori?: string; konum?: string };
}) {
  const [view, setView] = useState<FeedView>("small");
  const [items, setItems] = useState<FeedItem[]>(() => articles.map(toItem));
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  /* 44: son sayfa gelince alttaki iskelet bir anda kalkmasın — kısa süre kapanarak gider */
  const [bitiyor, setBitiyor] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  /* ilk çizimdeki haber sayısı: sonradan gelenler yumuşakça belirir */
  const [ilkSayi] = useState(() => articles.length);
  /*
   * 44: yükleme kilidi ve güncel sayı ref'te. `loadMore` her yüklemede
   * yeniden kuruluyordu (bağımlılıkta `loading`, `items.length`); nöbetçi
   * gözlemcisi de onunla birlikte söküp kuruluyor, okur sayfa sonundayken
   * yükleme peş peşe tetikleniyordu.
   */
  const yukleniyorRef = useRef(false);
  const durumRef = useRef({ sayi: items.length, devam: hasMore });
  useEffect(() => { durumRef.current = { sayi: items.length, devam: hasMore }; });

  /**
   * KAYDIRDIKÇA YÜKLE
   *
   * Sayfa sonuna yaklaşınca 10 haber daha çekilir, en fazla 50.
   * `IntersectionObserver` kaydırma olayından iyidir: her pikselde
   * tetiklenmez, yalnızca nöbetçi eleman görününce çalışır.
   *
   * ┌─ 44: AŞAĞI KAYDIRIRKEN SAYFA ZIPLIYORDU ⚠️ ──────────────────┐
   * │ İskelet yalnız yüklenirken ekleniyor, bitince kalkıyordu:     │
   * │ okur sayfa sonundayken tarayıcının kaydırma çapası            │
   * │ (scroll anchoring) ekrandaki iskelete tutunuyor, yeni haberler│
   * │ iskeletin ÜSTÜNE eklenince sayfayı o kadar aşağı itiyor,     │
   * │ iskelet kalkınca geri çekiyordu — yukarı aşağı titreme.       │
   * │ Şimdi: devamı varken iskelet hep en altta (yüksekliği sabit),│
   * │ çapa olamaz (`overflow-anchor: none`), yeni haberler          │
   * │ üstüne eklenip yumuşakça beliriyor.                            │
   * └──────────────────────────────────────────────────────────────┘
   */
  const loadMore = useCallback(async () => {
    /* Sonsuz akış kapalıysa hiç istek atılmıyor */
    if (!sonsuzAkis || yukleniyorRef.current || !durumRef.current.devam) return;
    yukleniyorRef.current = true;
    setLoading(true);
    try {
      const suzgec = kaynak?.kategori ? `&category=${encodeURIComponent(kaynak.kategori)}`
        : kaynak?.konum ? `&konum=${encodeURIComponent(kaynak.konum)}` : "";
      const res = await fetch(
        `/api/feed?locale=${locale}&offset=${durumRef.current.sayi}${suzgec}`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error("feed");
      const data = (await res.json()) as { items: FeedItem[]; hasMore: boolean };
      setItems((prev) => {
        // Aynı haber iki kez eklenmesin (yarış durumu)
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...data.items.filter((x) => !seen.has(x.id))];
      });
      if (!data.hasMore) {
        setBitiyor(true);
        window.setTimeout(() => setBitiyor(false), 300);
      }
      setHasMore(data.hasMore);
    } catch {
      // Ağ hatasında sessizce dur; okur kaydırmaya devam edebilir
      setHasMore(false);
    } finally {
      yukleniyorRef.current = false;
      setLoading(false);
    }
  }, [sonsuzAkis, locale, kaynak?.kategori, kaynak?.konum]);

  /*
   * Gözlemci haber sayısı değişince yeniden bağlanıyor: okur hâlâ sayfa
   * sonundaysa (yeni haberler ekranı doldurmadıysa) ilk bildirim bir
   * sonraki sayfayı çeker; doldurduysa okur kaydırana dek beklenir.
   */
  useEffect(() => {
    const el = sentinel.current;
    if (!sonsuzAkis || !el || !hasMore) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) void loadMore(); },
      { rootMargin: "800px 0px" }, // ekrana girmeden önce başlat
    );
    io.observe(el);
    return () => io.disconnect();
  }, [sonsuzAkis, loadMore, hasMore, items.length]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("kb-feed-view");
      if (saved === "small" || saved === "large") setView(saved);
    } catch {
      /* gizli sekmede localStorage kapalı olabilir */
    }
  }, []);

  function pick(v: FeedView) {
    setView(v);
    try { localStorage.setItem("kb-feed-view", v); } catch { /* yok say */ }
  }

  if (!items.length) return null;

  /*
   * 44: devamı varken iskelet hep listenin sonunda ve sabit boyda; nöbetçi
   * onun tepesinde. Kaydırma çapası olamaz (globals.css › .kb-akis-yukle).
   */
  const yukleyici = sonsuzAkis && (hasMore || bitiyor) ? (
    <div className="kb-akis-yukle" aria-busy={loading || undefined} data-bitti={!hasMore ? "" : undefined}>
      <div>
        {hasMore ? <div ref={sentinel} aria-hidden style={{ height: 1 }} /> : null}
        {view === "large" ? <CardSkeleton /> : <ListSkeleton adet={1} />}
      </div>
    </div>
  ) : null;

  return (
    <section>
      {/* ---- başlık + görünüm anahtarı: TAM GENİŞLİK ---- */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <h2 style={{ fontSize: 20, lineHeight: "24px", fontWeight: 700, overflowWrap: "anywhere" }}>
          {title}
        </h2>

        {/*
          ⚠ "Akış görünümü" YAZISI KALDIRILDI.
          Yanındaki iki ikonlu anahtar zaten ne yaptığını
          gösteriyor; etiket masaüstünde yer kaplıyordu.
        */}
        {/*
          ⚠ GÖRÜNÜM ANAHTARI HER YERDE.
          Bir ara profil sayfalarında gizlenmişti; ama akış
          ana sayfadakiyle BİREBİR aynı olmalı — okur orada
          liste görünümünü seçtiyse burada da seçebilmeli.
          Tercih `localStorage`'da, iki sayfa arasında taşınıyor.
        */}
        <span style={{ marginInlineStart: "auto" }}>
          <ViewToggle
            value={view}
            onChange={pick}
            labels={{ small: dict.home.viewList, large: dict.home.viewCard }}
          />
        </span>
      </div>

      {/* ---- akış ---- */}
      <div
        style={{
          display: "flex", flexWrap: "wrap", gap: "var(--g)",
          alignItems: "flex-start",
        }}
      >
        {/*
          ⚠ YAN SÜTUN YOKSA GENİŞLİK SINIRI DA YOK.

          `--feedMax` ana sayfada bültenin/piyasaların oturduğu
          sağ sütuna yer ayırıyor. Yazar ve yayıncı sayfasında
          yan sütun geçilmiyor; sınır kalınca kartlar ekranın
          yarısını kaplayıp diğer yarısı bomboş kalıyordu.
        */}
        <div
          data-home-wrap
          style={{
            /*
             * Genişlik sınırı yalnızca iki kolonlu sayfalarda
             * kalkıyor. Ana sayfada `--feedMax` korunuyor —
             * orada akış tek kolon ve okunabilir genişlikte.
             */
            flex: ikiKolon ? "1 1 100%" : "2 1 var(--main)",
            minWidth: 0,
            maxWidth: ikiKolon ? "100%" : "var(--feedMax)",
          }}
        >
      {view === "large" ? (
        /*
          ⚠ YAN SÜTUN YOKSA İKİ KOLON.

          Kart tasarımı ana sayfadakiyle AYNI (`CardRow`). Ama
          yan sütun olmayan sayfalarda (yazar, yayıncı) tek
          kolonda basılınca kart tüm genişliğe geriliyor ve
          orantısı bozuluyordu.

          Aynı kart, geniş ekranda iki kolona diziliyor: tasarım
          değişmiyor, boş alan kalmıyor.
        */
        <div
          className={ikiKolon ? "kb-akis-izgara" : undefined}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          {items.map((a, i) => (
            <Fragment key={a.id}>
              <CardRow a={a} locale={locale} dict={dict} yeni={i >= ilkSayi} />
              {araVer(mobilAralar, i)}
            </Fragment>
          ))}
          {yukleyici}
        </div>
      ) : (
        <div className="kb-akis kb-modul">
          {items.map((a, i) => (
            <Fragment key={a.id}>
              <ListRow
                a={a}
                locale={locale}
                dict={dict}
                last={i === items.length - 1}
                yeni={i >= ilkSayi}
              />
              {araVer(mobilAralar, i)}
            </Fragment>
          ))}
          {yukleyici}
        </div>
      )}


      {!hasMore && items.length > 12 && (
        <p
          style={{
            textAlign: "center", color: "var(--mu)", fontSize: 13.5,
            fontWeight: 600, padding: "24px 0 4px",
          }}
        >
          {dict.home.endOfFeed}
        </p>
      )}
        </div>

        {sidebar && (
          <aside
            style={{
              flex: "1 1 var(--side)", minWidth: 0,
              display: "flex", flexDirection: "column", gap: 12,
            }}
          >
            {sidebar}
          </aside>
        )}
      </div>

    </section>
  );
}

/* ============================================================
   KART GÖRÜNÜMÜ
   ============================================================ */
function CardRow({
  a, locale, dict, yeni,
}: {
  a: FeedItem;
  locale: Locale;
  dict: Dictionary;
  /** 44: sonradan yüklenen haber yumuşakça belirir */
  yeni?: boolean;
}) {
  const img = a.card;
  const link = haberYolu(locale, a.slug, a.category_slug);

  return (
    <article
      className={yeni ? "kb-akis-yeni" : undefined}
      style={{
        background: "var(--s1)", border: "1px solid var(--bd-kart)",
        borderRadius: 22, padding: 18,
      }}
    >
      {/* künye satırı */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <ImzaRozeti imza={a.imza} ad={a.byline ?? a.source_name ?? "K"} boyut={38} />

        <span style={{ minWidth: 0, flex: 1 }}>
          <span
            style={{
              position: "relative", display: "block", fontSize: 15.5, fontWeight: 700,
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}
          >
            {a.byline ?? a.source_name}
          </span>
          {a.source_name && a.source_name !== a.byline && (
            <span
              style={{
                position: "relative", display: "block", fontSize: 13.5, color: "var(--mu)", marginTop: 1,
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}
            >
              {a.byline}
            </span>
          )}
        </span>

        {a.city_slug && (
          <Link
            href={href(locale, "city", a.city_slug)}
            style={{
              flexShrink: 0, padding: "7px 16px", borderRadius: 999,
              background: "var(--s2)", fontSize: 13.5, fontWeight: 600,
              color: "var(--tx)",
            }}
          >
            {a.city_name}
          </Link>
        )}
      </div>

      <Link href={link} style={{ display: "block", color: "var(--tx)" }}>
        <span
          style={{
            position: "relative", display: "block", width: "100%",
            aspectRatio: "16 / 9", borderRadius: 16, overflow: "hidden",
            background: a.color ?? "var(--s2)",
          }}
        >
          {img ? (
            <img
              src={img}
              sizes="(max-width: 860px) 100vw, 620px"
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : (
            /*
              ⚠ VARSAYILAN GÖRSEL BURADA DA GEREKLİ.
              Panelden ayarlanan görsel yalnızca üç ana sayfa
              bileşeninde çiziliyordu; akış kartlarında,
              profil listelerinde ve haber sayfasında görselsiz
              haber boş bir renk kutusu olarak kalıyordu.
            */
            <VarsayilanGorsel />
          )}
          {/* Çocuk modunda uygunsuz haberin kapağı buzlanıyor */}
          <CocukKapak guvenli={a.cocuk_guvenli} />
          {(a.category_name || a.son_dakika) && (
            <span
              style={{
                position: "absolute", insetInlineStart: 14, bottom: 14,
                background: a.son_dakika ? "var(--son-dakika-dolgu)" : "rgba(20,20,20,.72)",
                backdropFilter: "blur(10px)", color: a.son_dakika ? "var(--son-dakika-fg)" : "#fff",
                fontSize: 14, fontWeight: 600, padding: "7px 16px", borderRadius: 999,
              }}
            >
              {a.son_dakika ? dict.home.breaking : a.category_name}
            </span>
          )}
        </span>

        <h3
          style={{
            fontSize: 21, fontWeight: 800, lineHeight: 1.24,
            letterSpacing: "-.02em", marginTop: 16, textWrap: "pretty",
            overflowWrap: "anywhere",
          }}
        >
          {a.title}
        </h3>

        {a.summary && (
          <p
            style={{
              fontSize: 15.5, lineHeight: 1.5, color: "var(--mu)", marginTop: 8,
              // TEK SATIR: kart yüksekliği sabit kalsın, akış düzenli aksın
              display: "-webkit-box", WebkitLineClamp: 1, WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {a.summary}
          </p>
        )}

        {/* AI özeti — varsa özetin altında */}
        {a.ai && (
          <div
            style={{
              marginTop: 12, borderRadius: 18, padding: "13px 15px",
              background: "var(--ai-bg)", border: "1px solid var(--ai-bd)",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Icon name="sparkles" size={16} color="var(--ai-fg)" />
              <span style={{ fontSize: 14, fontWeight: 700 }}>
                {dict.article.keyTakeaways}
              </span>
            </span>
            <span
              style={{
                display: "block", marginTop: 8, fontSize: 13.5, lineHeight: 1.5,
                color: "var(--mu)",
              }}
            >
              <span aria-hidden style={{ marginInlineEnd: 7 }}>•</span>
              <span
                style={{
                  position: "relative", display: "-webkit-box", WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical", overflow: "hidden",
                }}
              >
                {a.ai}
              </span>
              <span
                style={{
                  display: "block", marginTop: 6, textAlign: "end",
                  color: "var(--ai-fg)", fontWeight: 600, fontSize: 13.5,
                }}
              >
                {dict.article.seeMore}
              </span>
            </span>
          </div>
        )}

        <div
          style={{
            display: "flex", alignItems: "center", gap: 14, marginTop: 14,
            fontSize: 13.5, color: "var(--mu)", fontWeight: 500,
          }}
        >
          {a.comment_count > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Icon name="comment" size={15} />
              {a.comment_count}
            </span>
          )}
          {/* Okuma süresi yerine yayın zamanı — tazelik daha bilgilendirici */}
          {/*
            ⚠ `suppressHydrationWarning` ŞART.

            Bu bir istemci bileşeni. Sunucu HTML'i üretirken
            "5 dakika önce" yazıyor; tarayıcı hidrasyon anında
            aynı hesabı yapınca saniyeler geçmiş oluyor ve
            "6 dakika önce" çıkabiliyor.

            React bu uyuşmazlıkta sunucu HTML'ini ÇÖPE ATIP tüm
            ağacı istemcide yeniden çiziyor. Ekranda "yüklendi,
            sonra baştan yükleniyor" gibi görünüyordu.

            Bu bayrak yalnızca metin farkını görmezden geliyor;
            sunucunun bastığı değer korunuyor.
          */}
          {/*
            ┌─ YAYIN ZAMANI İKİ KEZ BASILIYORDU ⚠️ ──────────────────┐
            │ Burada bir `<span>` ve bir `<time>` vardı; İKİSİ de    │
            │ aynı `relativeTime(...)` değerini yazıyordu. Kartın    │
            │ alt satırı şöyle görünüyordu:                           │
            │                                                          │
            │     💬 3      1 gün önce            1 gün önce          │
            │                                                          │
            │ Ana sayfa, kategori, yazar, yayıncı ve konu sayfası —  │
            │ tek kart bileşeni olduğu için hepsinde aynı tekrar.    │
            │                                                          │
            │ `<time>` korundu: `dateTime` ile makine okunur ve      │
            │ `marginInlineStart:auto` onu satırın sonuna yaslıyor.  │
            │ Yorum sayısı solda, zaman sağda.                        │
            │                                                          │
            │ ⚠ İKİNCİ BİR ZAMAN SATIRI EKLEMEYİN.                  │
            └──────────────────────────────────────────────────────────┘
          */}
          <time
            dateTime={a.published_at}
            style={{ marginInlineStart: "auto" }}
            /*
             * ⚠ `suppressHydrationWarning` ŞART (yukarıdaki not).
             *   Sunucu "5 dakika önce" basıp tarayıcı "6 dakika
             *   önce" hesaplayınca React ağacı KÖKTEN yeniden
             *   çiziyor.
             */
            suppressHydrationWarning
          >
            <GoreliZaman iso={a.published_at} locale={locale} />
          </time>
        </div>
      </Link>
    </article>
  );
}

/* ============================================================
   LİSTE GÖRÜNÜMÜ
   ============================================================ */
function ListRow({
  a, locale, dict, yeni,
}: {
  a: FeedItem;
  locale: Locale;
  dict: Dictionary;
  last: boolean;
  /** 44: sonradan yüklenen haber yumuşakça belirir */
  yeni?: boolean;
}) {
  const img = a.card ?? a.thumb;
  const kat = a.son_dakika ? dict.home.breaking : a.category_name ?? a.city_name;

  /* 36: tasarım kimliği — görsel solda (130px → 3fr → 260px), kategori renkli, başlık 3 satır; kartın tamamı tıklanır */
  return (
    <article className={yeni ? "kb-akis-kart kb-akis-yeni" : "kb-akis-kart"}>
      <span className="kb-a-gorsel" style={{ background: a.color ?? undefined }}>
        {img ? (
          <img src={img} alt="" loading="lazy" decoding="async" />
        ) : (
          <VarsayilanGorsel />
        )}
        <CocukKapak guvenli={a.cocuk_guvenli} />
      </span>

      <span style={{ minWidth: 0, display: "block" }}>
        {kat ? (
          <span className={!a.son_dakika && katRenkDegiskenleri(a.category_color) ? "kb-a-kat kb-kat-renk" : "kb-a-kat"}
            style={a.son_dakika ? { color: "var(--son-dakika)" } : katRenkDegiskenleri(a.category_color)}>
            {kat}
          </span>
        ) : null}
        <Link href={haberYolu(locale, a.slug, a.category_slug)} className="kb-a-baslik">
          {a.title}
        </Link>
        <span className="kb-a-kaynak">
          <ImzaRozeti imza={a.imza} ad={a.byline ?? a.source_name ?? ""} boyut={20} harfYok />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "60%" }}>
            {a.byline ?? a.source_name}
          </span>
          <span className="kb-a-ayrac" aria-hidden>/</span>
          {/* Şu ana bağlı: hidrasyonda saniye kayması olabiliyor */}
          <span style={{ flexShrink: 0 }} suppressHydrationWarning>
            <GoreliZaman iso={a.published_at} locale={locale} />
          </span>
          {a.comment_count > 0 && (
            <>
              <span className="kb-a-ayrac" aria-hidden>/</span>
              <span style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Icon name="comment" size={14} strokeWidth={1.8} />{a.comment_count}
              </span>
            </>
          )}
        </span>
        {a.summary ? <span className="kb-a-ozet">{a.summary}</span> : null}
      </span>
    </article>
  );
}


/* ============================================================
   İSKELETLER

   Yükleme sırasında gösterilen yer tutucular. Ölçüleri gerçek
   kartla AYNI: yeni haberler gelince sayfa zıplamaz, okur
   kaydırdığı yeri kaybetmez.
   ============================================================ */
const shimmer: React.CSSProperties = {
  background: "var(--s2)",
  borderRadius: 12,
  animation: "shimmer 1.4s ease-in-out infinite",
};

function CardSkeleton() {
  return (
    <article
      aria-hidden
      style={{
        background: "var(--s1)", border: "1px solid var(--bd-kart)",
        borderRadius: 22, padding: 18,
      }}
    >
      {/* künye satırı */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <span style={{ ...shimmer, width: 38, height: 38, borderRadius: 999, flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ ...shimmer, display: "block", height: 13, width: "38%" }} />
          <span style={{ ...shimmer, display: "block", height: 11, width: "24%", marginTop: 6 }} />
        </span>
      </div>

      {/* görsel */}
      <span style={{ ...shimmer, display: "block", width: "100%", aspectRatio: "16 / 9", borderRadius: 16 }} />

      {/* başlık iki satır */}
      <span style={{ ...shimmer, display: "block", height: 20, width: "94%", marginTop: 16 }} />
      <span style={{ ...shimmer, display: "block", height: 20, width: "62%", marginTop: 8 }} />

      {/* özet tek satır */}
      <span style={{ ...shimmer, display: "block", height: 14, width: "80%", marginTop: 12 }} />

      {/* AI kutusu */}
      <span
        style={{
          display: "block", height: 74, marginTop: 12, borderRadius: 18,
          background: "var(--ai-bg)", border: "1px solid var(--ai-bd)",
          animation: "shimmer 1.4s ease-in-out infinite",
        }}
      />

      {/* alt satır */}
      <span style={{ ...shimmer, display: "block", height: 13, width: "34%", marginTop: 16 }} />
    </article>
  );
}

function ListSkeleton({ adet = 3 }: { adet?: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: adet }, (_, i) => i).map((i) => (
        <div
          key={i}
          style={{
            display: "flex", gap: 16, alignItems: "flex-start",
            padding: "16px 0",
            borderBottom: i === adet - 1 ? undefined : "1px solid var(--bd)",
          }}
        >
          <span
            style={{
              ...shimmer, width: "var(--fy-thumb)", flexShrink: 0,
              aspectRatio: "4 / 3", borderRadius: 12,
            }}
          />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ ...shimmer, display: "block", height: 12, width: "22%" }} />
            <span style={{ ...shimmer, display: "block", height: 18, width: "92%", marginTop: 8 }} />
            <span style={{ ...shimmer, display: "block", height: 18, width: "58%", marginTop: 6 }} />
            <span style={{ ...shimmer, display: "block", height: 12, width: "40%", marginTop: 11 }} />
          </span>
        </div>
      ))}
    </div>
  );
}
