import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { href, assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { bayrakDosyasi, getByKonumVitrinli, getKonum, getKonumCocuklari, getMostRead, type KonumDugumu } from "@/lib/queries";
import KonumDizini, { type DizinKita } from "@/components/konum/KonumDizini";
import { getSiteSettings } from "@/lib/settings";
import ForYou from "@/components/home/ForYou";
import MostReadRail from "@/components/home/MostReadRail";
import Newsletter from "@/components/site/Newsletter";
import WeatherCard from "@/components/article/WeatherCard";
import TakipDugmesi from "@/components/bildirim/TakipDugmesi";
import { takipIlkDurum } from "@/lib/takip-sunucu";
import { dilEsleri } from "@/lib/dil-esleri";

/*
 * KONUM SAYFALARI (yama 317)
 *   /konum                         → Türkiye'nin illeri + kıtalara göre ülkeler
 *   /konum/turkiye/antalya         → Antalya ve bütün ilçelerinin haberleri
 *   /konum/turkiye/antalya/finike  → yalnız Finike (ve altındaki mahalleler)
 * Haberler `public_articles.konum_idleri` dizisinden (ata konumlar dahil, tek sorgu).
 * 30r (tek yapı): şehir sayfası BURASI — eski /bursa adresleri buraya yönlenir. İl ve eşlenmiş
 * ülke sayfasında şehir takibi; il sayfasında hava durumu (il merkezinin koordinatı).
 */
export const revalidate = 300;

type Params = Promise<{ locale: string; yol?: string[] }>;

const yolMetni = (yol?: string[]) => (yol ?? []).map((p) => decodeURIComponent(p).toLowerCase()).join("/");

function bayrakEmoji(kod: string): string {
  return /^[A-Z]{2}$/.test(kod) ? String.fromCodePoint(...[...kod].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "";
}

/** Ülke, para ve dil adları okurun dilinde (Unicode CLDR, tarayıcı/Node Intl); il ve ilçe adları özel ad: olduğu gibi */
function yerelAd(locale: string, tur: "region" | "currency" | "language", kod: string, yedek: string): string {
  if (locale === "tr") return yedek;
  try { return new Intl.DisplayNames([locale], { type: tur }).of(kod) ?? yedek; } catch { return yedek; }
}
const konumAdi = (locale: string, k: { tur: string; ulke: string; ad: string }) =>
  (k.tur === "ulke" ? yerelAd(locale, "region", k.ulke, k.ad) : k.ad);

function Rozet({ k }: { k: Pick<KonumDugumu, "tur" | "ulke" | "bayrak"> }) {
  if (k.tur === "ulke") {
    return k.bayrak
      ? <span aria-hidden style={{ width: 22, height: 22, borderRadius: 999, flex: "none", display: "inline-block",
          background: `url(/assets/flags/${k.ulke.toLowerCase()}.svg) center/cover` }} />
      : <span aria-hidden>{bayrakEmoji(k.ulke)}</span>;
  }
  /* 41: il plakası (01, 06…) gösterilmiyor — sayfalarda rakam ve fazla ayrıntı istenmiyor */
  return null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: rawLocale, yol } = await params;
  const locale = assertLocale(rawLocale);
  const y = yolMetni(yol);
  const dict = await getDictionary(locale);
  if (!y) return { title: dict.konum.baslik, alternates: dilEsleri(locale, (l) => href(l, "konum")) };
  const k = await getKonum(y);
  if (!k) notFound();
  const ust = k.atalar.filter((a) => a.tur !== "ulke" || k.ulke !== "TR").map((a) => konumAdi(locale, { ...a, ulke: k.ulke })).reverse()[0];
  const ad = konumAdi(locale, k);
  return {
    title: dict.konum.haberleri.replace("{ad}", ust ? `${ad}, ${ust}` : ad),
    alternates: dilEsleri(locale, (l) => href(l, "konum", y)),
  };
}

export default async function KonumSayfasi({ params }: { params: Params }) {
  const { locale: rawLocale, yol } = await params;
  const locale = assertLocale(rawLocale);
  const y = yolMetni(yol);
  const dict = await getDictionary(locale);

  /* ── dizin: Türkiye'nin illeri, kıtalara göre ülkeler ──
     51: okurun gönderdiği tasarım (KonumDizini): arama, il kutuları, kıtalara göre bayraklı ülke kutuları */
  if (!y) {
    const ulkeler = await getKonumCocuklari(null);
    const tr = ulkeler.find((u) => u.ulke === "TR");
    const iller = tr ? await getKonumCocuklari(tr.id) : [];
    const KITA: Record<string, string> = { EU: dict.konum.kitaEU, AS: dict.konum.kitaAS, AF: dict.konum.kitaAF, NA: dict.konum.kitaNA,
                                           SA: dict.konum.kitaSA, OC: dict.konum.kitaOC, AN: dict.konum.kitaAN };
    const kitalar: DizinKita[] = ["EU", "AS", "AF", "NA", "SA", "OC", "AN"].map((kod) => ({
      kod, ad: KITA[kod] ?? kod,
      ulkeler: ulkeler.filter((u) => u.ulke !== "TR" && (u.kita ?? "") === kod)
        .map((u) => ({ ad: konumAdi(locale, u), href: href(locale, "konum", u.yol), kod: u.ulke,
                       bayrak: bayrakDosyasi(u.yol, u.ulke) }))
        .sort((a, b) => a.ad.localeCompare(b.ad, locale)),
    })).filter((g) => g.ulkeler.length > 0);
    return (
      <KonumDizini
        iller={iller.map((c) => ({ ad: c.ad, href: href(locale, "konum", c.yol), plaka: c.plaka }))
          .sort((a, b) => a.ad.localeCompare(b.ad, "tr"))}
        kitalar={kitalar}
        trBayrak={bayrakDosyasi("tr")}
        anaSayfaHref={href(locale, "home")}
        metin={{
          anaSayfa: dict.common.home, baslik: dict.konum.baslik, ara: dict.konum.ara, temizle: dict.konum.aramaTemizle,
          turkiye: dict.konum.turkiye, dunya: dict.konum.dunya, ozet: dict.konum.aramaOzet,
          ilYok: dict.konum.ilYok, ulkeYok: dict.konum.ulkeYok,
        }}
      />
    );
  }
  /* ── konum sayfası ──
     41: sade — başlık, takip, haberler (il sayfasında hava durumu). Gezinti zinciri (Tüm konumlar › Türkiye),
     plaka/bölge/başkent gibi bilgi satırları ve ilçe listesi kaldırıldı. */
  const k = await getKonum(y);
  if (!k) notFound();
  const [items, settings, mostRead, takipIlk] = await Promise.all([
    /* 74: il sayfasında o ilin vitrini listenin başında (akışın devamı aynı birleşik listeden: /api/feed) */
    getByKonumVitrinli(k.id, 24, locale),
    getSiteSettings(),
    getMostRead(5, locale),
    /* 50: şehir takibi sayfayla birlikte — düğme ilk çizimde doğru */
    k.sehir_id ? takipIlkDurum("sehir", k.sehir_id) : Promise.resolve(null),
  ]);
  const hava = settings.weather_enabled && k.tur === "il" && k.enlem != null && k.boylam != null;

  return (
    <div className="kb-konum-sayfa">
      <header className="kb-konum-bas">
        {k.tur === "ulke" ? <Rozet k={k} /> : null}
        <h1>{konumAdi(locale, k)}</h1>
        {/* şehir takibi: haberleri (ilçeleri dahil) "Takip ettiklerim" akışına girer (push yok) */}
        {k.sehir_id ? (
          <span style={{ marginInlineStart: "auto" }}>
            <TakipDugmesi tur="sehir" hedefId={k.sehir_id} locale={locale} dict={dict} ilk={takipIlk} />
          </span>
        ) : null}
      </header>
      {/*
        43: haberler ana sayfadaki "Sana özel" akışıyla AYNI bileşen — liste/kart görünüm
        seçimi burada da (okur isteği); kaydırınca bu konumdan devam ediyor.
        ⚠ mobilde hava durumu haberlerin ÜSTÜNDE (yan sütun `kb-sehir-hava`; eski şehir sayfasıyla aynı)
      */}
      {items.length === 0 ? (
        <div className="kb-sehir-duzen" style={{ display: "flex", flexWrap: "wrap", gap: "var(--g)", alignItems: "flex-start" }}>
          <div className="kb-sehir-ana" style={{ flex: "3 1 var(--main)", minWidth: 0 }}>
            <p className="muted">{dict.konum.bos}</p>
          </div>
          {hava ? (
            <div className="kb-sehir-hava" style={{ flex: "1 1 var(--side)", minWidth: 0 }}>
              <WeatherCard city={k.ad} lat={k.enlem} lon={k.boylam} dict={dict} />
            </div>
          ) : null}
        </div>
      ) : (
        <>
          {/* telefonda hava durumu haberlerin üstünde ve kısaltılmış (kb-sehir-hava); masaüstünde yan sütunda */}
          {hava ? (
            <div data-only="mobile" className="kb-sehir-hava" style={{ marginBottom: 14 }}>
              <WeatherCard city={k.ad} lat={k.enlem} lon={k.boylam} dict={dict} />
            </div>
          ) : null}
          {/*
            Yan sütun kategori sayfasıyla aynı (en çok okunanlar + bülten): yan sütunsuz akış
            masaüstünde sola yaslanıp sağı boş bırakıyordu (simetri).
          */}
          <ForYou
            key={k.id}
            articles={items}
            locale={locale}
            dict={dict}
            title={dict.home.sonHaberler}
            kaynak={{ konum: k.id }}
            sidebar={
              <>
                {hava ? (
                  <div data-only="desktop">
                    <WeatherCard city={k.ad} lat={k.enlem} lon={k.boylam} dict={dict} />
                  </div>
                ) : null}
                <MostReadRail articles={mostRead} locale={locale} dict={dict} hideOnMobile={false} />
                <Newsletter locale={locale} dict={dict} source="konum" />
              </>
            }
          />
        </>
      )}
    </div>
  );
}
