import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { href, assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getByKonum, getKonum, getKonumCocuklari, type KonumDugumu } from "@/lib/queries";
import { getSiteSettings } from "@/lib/settings";
import SonsuzGrid from "@/components/home/SonsuzGrid";
import WeatherCard from "@/components/article/WeatherCard";
import TakipDugmesi from "@/components/bildirim/TakipDugmesi";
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

function Rozet({ k }: { k: Pick<KonumDugumu, "tur" | "ulke" | "plaka" | "bayrak"> }) {
  if (k.tur === "ulke") {
    return k.bayrak
      ? <span aria-hidden style={{ width: 22, height: 22, borderRadius: 999, flex: "none", display: "inline-block",
          background: `url(/assets/flags/${k.ulke.toLowerCase()}.svg) center/cover` }} />
      : <span aria-hidden>{bayrakEmoji(k.ulke)}</span>;
  }
  if (k.tur === "il" && k.plaka) {
    return <span className="muted" style={{ fontSize: 11, fontWeight: 800 }}>{String(k.plaka).padStart(2, "0")}</span>;
  }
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

  /* ── dizin: Türkiye'nin illeri, kıtalara göre ülkeler ── */
  if (!y) {
    const ulkeler = await getKonumCocuklari(null);
    const tr = ulkeler.find((u) => u.ulke === "TR");
    const iller = tr ? await getKonumCocuklari(tr.id) : [];
    const kitalar = new Map<string, KonumDugumu[]>();
    for (const u of ulkeler) if (u.ulke !== "TR") kitalar.set(u.kita ?? "—", [...(kitalar.get(u.kita ?? "—") ?? []), u]);
    const KITA: Record<string, string> = { EU: dict.konum.kitaEU, AS: dict.konum.kitaAS, AF: dict.konum.kitaAF, NA: dict.konum.kitaNA,
                                           SA: dict.konum.kitaSA, OC: dict.konum.kitaOC, AN: dict.konum.kitaAN };
    return (
      <div style={{ padding: "var(--g) var(--gut) 40px" }}>
        <h1 style={{ fontSize: "var(--h1)", fontWeight: 800, margin: "10px 0 24px" }}>{dict.konum.baslik}</h1>
        {iller.length ? (
          <section style={{ marginBottom: 30 }}>
            <h2 className="eyebrow muted" style={{ marginBottom: 10 }}>{dict.konum.turkiye}</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {iller.map((c) => (
                <Link key={c.id} href={href(locale, "konum", c.yol)} className="btn" style={{ padding: "7px 13px", fontSize: 13.5 }}>
                  <Rozet k={c} />{c.ad}
                </Link>
              ))}
            </div>
          </section>
        ) : null}
        <h2 className="eyebrow muted" style={{ marginBottom: 14 }}>{dict.konum.dunya}</h2>
        {["EU", "AS", "AF", "NA", "SA", "OC", "AN"].filter((k) => kitalar.has(k)).map((k) => (
          <section key={k} style={{ marginBottom: 22 }}>
            <h3 style={{ fontSize: 14, fontWeight: 800, marginBottom: 8 }}>{KITA[k]}</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {kitalar.get(k)!.map((u) => ({ ...u, ad: konumAdi(locale, u) }))
                .sort((a, b) => a.ad.localeCompare(b.ad, locale)).map((u) => (
                <Link key={u.id} href={href(locale, "konum", u.yol)} className="btn" style={{ padding: "6px 12px", fontSize: 13 }}>
                  <Rozet k={u} />{u.ad}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  /* ── konum sayfası ── */
  const k = await getKonum(y);
  if (!k) notFound();
  const [alt, items, settings] = await Promise.all([
    k.alt_sayisi > 0 ? getKonumCocuklari(k.id) : Promise.resolve([] as KonumDugumu[]),
    getByKonum(k.id, 24, locale),
    getSiteSettings(),
  ]);
  const hava = settings.weather_enabled && k.tur === "il" && k.enlem != null && k.boylam != null;
  const u = k.ulke_bilgisi;
  const bilgiler: [string, string][] = k.tur === "ulke"
    ? [[dict.konum.baskent, u.baskent ?? ""],
       [dict.konum.kita, u.kita_kod ? ({ EU: dict.konum.kitaEU, AS: dict.konum.kitaAS, AF: dict.konum.kitaAF, NA: dict.konum.kitaNA,
                                         SA: dict.konum.kitaSA, OC: dict.konum.kitaOC, AN: dict.konum.kitaAN } as Record<string, string>)[u.kita_kod] ?? "" : ""],
       [dict.konum.para, u.para ? `${yerelAd(locale, "currency", u.para.kod, u.para.ad)} (${u.para.kod})` : ""],
       [dict.konum.telefon, u.telefon.join(", ")],
       [dict.konum.diller, u.diller.map((d) => yerelAd(locale, "language", d.kod, d.ad)).join(", ")]]
    : k.tur === "il"
      ? [[dict.konum.plaka, k.plaka ? String(k.plaka).padStart(2, "0") : ""], [dict.konum.bolge, k.bolge ?? ""]]
      : [];
  const altBaslik = k.tur === "ulke" && k.ulke === "TR" ? dict.konum.iller : k.tur === "il" ? dict.konum.ilceler : dict.konum.altKonumlar;

  return (
    <div style={{ padding: "var(--g) var(--gut) 40px" }}>
      <nav aria-label={dict.konum.baslik} className="muted" style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 13, marginTop: 10 }}>
        <Link href={href(locale, "konum")}>{dict.konum.tumKonumlar}</Link>
        {k.atalar.map((a) => (
          <span key={a.id} style={{ display: "inline-flex", gap: 6 }}>
            <span aria-hidden>›</span><Link href={href(locale, "konum", a.yol)}>{konumAdi(locale, { ...a, ulke: k.ulke })}</Link>
          </span>
        ))}
      </nav>
      <header style={{ display: "flex", alignItems: "center", gap: 12, margin: "8px 0 18px", flexWrap: "wrap" }}>
        <Rozet k={k} />
        <h1 style={{ fontSize: "var(--h1)", fontWeight: 800 }}>{konumAdi(locale, k)}</h1>
        {/* şehir takibi: haberleri (ilçeleri dahil) "Takip ettiklerim" akışına girer (push yok) */}
        {k.sehir_id ? (
          <span style={{ marginInlineStart: "auto" }}>
            <TakipDugmesi tur="sehir" hedefId={k.sehir_id} locale={locale} dict={dict} />
          </span>
        ) : null}
      </header>
      {bilgiler.some(([, v]) => v) ? (
        <dl style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", margin: "0 0 18px", fontSize: 13.5 }}>
          {bilgiler.filter(([, v]) => v).map(([a, v]) => (
            <div key={a} style={{ display: "flex", gap: 6 }}><dt className="muted">{a}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{v}</dd></div>
          ))}
        </dl>
      ) : null}
      {alt.length ? (
        <section style={{ marginBottom: 24 }}>
          <h2 className="eyebrow muted" style={{ marginBottom: 10 }}>{altBaslik}</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            {alt.map((c) => (
              <Link key={c.id} href={href(locale, "konum", c.yol)} className="btn" style={{ padding: "6px 12px", fontSize: 13 }}>
                <Rozet k={c} />{konumAdi(locale, c)}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {/* ⚠ mobilde hava durumu haberlerin ÜSTÜNDE (kb-sehir-* sınıfları; eski şehir sayfasıyla aynı) */}
      <div className="kb-sehir-duzen" style={{ display: "flex", flexWrap: "wrap", gap: "var(--g)", alignItems: "flex-start" }}>
        <div className="kb-sehir-ana" style={{ flex: "3 1 var(--main)", minWidth: 0 }}>
          {items.length === 0
            ? <p className="muted">{dict.konum.bos}</p>
            : <SonsuzGrid ilk={items} locale={locale} dict={dict} konum={k.id} />}
        </div>
        {hava ? (
          <div className="kb-sehir-hava" style={{ flex: "1 1 var(--side)", minWidth: 0 }}>
            <WeatherCard city={k.ad} lat={k.enlem} lon={k.boylam} dict={dict} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
