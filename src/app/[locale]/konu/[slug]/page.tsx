import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { href, type Locale, assertLocale, dilEtiketi } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getKonu, getKonuHaberleri } from "@/lib/queries";
import { getSiteSettings } from "@/lib/settings";
import { publicConfig } from "@/lib/config";
import { guvenliJsonLd } from "@/lib/format";
import KonuBasi from "@/components/konu/KonuBasi";
import TakipDugmesi from "@/components/bildirim/TakipDugmesi";
import { takipIlkDurum } from "@/lib/takip-sunucu";
import ForYou from "@/components/home/ForYou";
import KonuGaleri from "@/components/konu/KonuGaleri";
import { dilEsleri } from "@/lib/dil-esleri";

/* ══════════════════════════════════════════════════════════════
   KONU SAYFASI

   Bir olayın ya da kişinin bütün haberlerini tek adreste toplar:
   künye · görsel arşiv · ilgili kişiler · haber listesi.

   ┌─ SAYFALAMA BAĞLANTIYLA, SONSUZ KAYDIRMAYLA DEĞİL ⚠️ ──────┐
   │ `ForYou` sonsuz akış yapabiliyor ama o akış `/api/feed`'den│
   │ TÜM SİTEDEN haber çekiyor: dosyanın altına başka konuların │
   │ haberleri diziliyor ve hepsi bu dosyaya aitmiş gibi        │
   │ görünüyordu (yazar/yayıncı sayfalarında ölçülen hata).     │
   │                                                              │
   │ Burada `sonsuzAkis={false}` ve sayfalama düz BAĞLANTI:     │
   │ `?s=2`. Arama motoru arkadaki sayfaları tarayabiliyor ve   │
   │ okur geri tuşuyla yerini kaybetmiyor.                       │
   └──────────────────────────────────────────────────────────────┘

   ┌─ KİŞİ DOSYASI AYNI SAYFA ⚠️ ──────────────────────────────┐
   │ Kişi için ayrı bir rota (`/kisi/{slug}`) düşünüldü ve     │
   │ bırakıldı: okur açısından ikisi de "şu konudaki her şey". │
   │ Fark yalnızca başlıkta — portre, unvan ve yaşam tarihleri.│
   │ İki rota, iki sorgu, iki şablon bakımı demekti.            │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/* 75: 300 → 60 sn. Panelde silinen arşiv dosyası depodan hemen siliniyor; sayfa önbellekte beş dakika eski listeyi
   gösterirse o dosyalar 404 veriyordu. Haber sayfalarıyla aynı tazelik. */
export const revalidate = 60;

const SAYFA_BOY = 24;

type Params = Promise<{ locale: string; slug: string }>;
type Arama = Promise<{ s?: string }>;

function cdnUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  if (/^https?:\/\//.test(key)) return key;
  const base = publicConfig().cdnBase.replace(/\/+$/, "");
  return base ? `${base}/${key}` : null;
}

/** `?s=3` → 3; bozuk ya da eksikse 1 */
function sayfaNo(ham: string | undefined): number {
  const n = Number(ham);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = assertLocale(raw);
  const veri = await getKonu(slug, 1, 0);
  /* Gerçek 404 (botlarda üst bilgi akıştan önce çözülüyor) */
  if (!veri) notFound();
  const k = veri.konu;
  return {
    title: k.seo_title || k.ad,
    description: k.seo_description || k.aciklama || undefined,
    alternates: dilEsleri(locale, (l) => href(l, "konu", slug)),
    openGraph: {
      title: k.seo_title || k.ad,
      description: k.seo_description || k.aciklama || undefined,
      images: k.kapak_key ? [cdnUrl(k.kapak_key)!] : undefined,
      type: "website",
    },
  };
}

export default async function KonuSayfasi({
  params, searchParams,
}: { params: Params; searchParams: Arama }) {
  const { locale: raw, slug } = await params;
  const { s } = await searchParams;
  const locale = assertLocale(raw) as Locale;
  const sayfa = sayfaNo(s);

  const [dict, ayar, veri] = await Promise.all([
    getDictionary(locale),
    getSiteSettings(),
    getKonu(slug, SAYFA_BOY, (sayfa - 1) * SAYFA_BOY),
  ]);
  if (!veri) notFound();

  const k = veri.konu;
  /* 50: takip durumu sayfayla birlikte — düğme ilk çizimde doğru */
  const [haberler, takipIlk] = await Promise.all([
    getKonuHaberleri(veri.haberler.map((h) => h.id), locale),
    takipIlkDurum("konu", k.id),
  ]);

  const kisiDosyasi = k.tur === "kisi";
  const ana = k.kisiler.find((x) => x.rol === "ana") ?? null;
  /* 74: konunun kendi avatarı (kişinin portresi ya da olayın simgesi); yoksa ana kişinin fotoğrafı */
  const avatarKey = k.avatar_key ?? (kisiDosyasi ? ana?.foto_key ?? null : null);
  const ilgili = k.kisiler.filter((x) => x.rol !== "ana");

  const sonSayfa = Math.max(1, Math.ceil(veri.toplam / SAYFA_BOY));
  const yil = (t: string | null) =>
    t ? new Date(t).toLocaleDateString(dilEtiketi(locale), { year: "numeric" }) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: k.ad,
    description: k.seo_description || k.aciklama || undefined,
    dateModified: k.guncellendi,
    inLanguage: locale,
    publisher: { "@type": "Organization", name: ayar.site_name },
    /*
     * ⚠ KİŞİ DOSYASINDA `about` BİR KİŞİ.
     *   Arama motoru dosyanın kim hakkında olduğunu buradan
     *   anlıyor; `CollectionPage` tek başına "bir liste"
     *   diyor, kimin listesi olduğunu söylemiyor.
     */
    about: kisiDosyasi && ana
      ? {
          "@type": "Person",
          name: ana.ad,
          jobTitle: ana.unvan ?? undefined,
          birthDate: ana.dogum ?? undefined,
          deathDate: ana.vefat ?? undefined,
        }
      : { "@type": "Thing", name: k.ad },
  };

  return (
    <div style={{ padding: "18px var(--gut) 40px" }}>
      <script type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: guvenliJsonLd(jsonLd) }} />

      {/* 76: konunun kendi başlığı — rozet ve haber sayısı yok; kapak/avatar yalnız varsa */}
      <KonuBasi
        ad={k.ad}
        altAd={kisiDosyasi && ana ? (ana.unvan ?? ana.ad) : null}
        aciklama={k.aciklama}
        avatar={cdnUrl(avatarKey)}
        kapak={cdnUrl(k.kapak_key)}
        kisi={kisiDosyasi}
        devam={dict.common.readMore}
        daha={dict.konu.readLess}
        /* 30e: konu takibi — haberleri "Takip ettiklerim" akışında */
        eylem={<TakipDugmesi tur="konu" hedefId={k.id} locale={locale} dict={dict} ilk={takipIlk} />}
      />

      {/* ── Yaşam tarihleri — yalnızca kişi dosyasında ── */}
      {kisiDosyasi && ana && (ana.dogum || ana.vefat) && (
        <div
          style={{
            display: "flex", gap: 18, flexWrap: "wrap",
            margin: "-10px 4px 24px", fontSize: 13.5, color: "var(--mu)",
          }}
        >
          {ana.dogum && <span>{dict.konu.born}: {yil(ana.dogum)}</span>}
          {ana.vefat && <span>{dict.konu.died}: {yil(ana.vefat)}</span>}
        </div>
      )}

      {/* ── Medya arşivi (görsel, video, ses; tam ekran galeri) ── */}
      <KonuGaleri medya={k.medya} belgeler={k.belgeler ?? []} />

      {/* ── İlgili kişiler ── */}
      {ilgili.length > 0 && (
        <section style={{ marginBottom: 30 }}>
          <h2
            style={{
              fontSize: "clamp(17px, 2.4vw, 21px)", fontWeight: 800,
              margin: "0 0 12px",
            }}
          >
            {dict.konu.related}
          </h2>
          <ul
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 10, listStyle: "none", margin: 0, padding: 0,
            }}
          >
            {ilgili.map((p) => (
              <li
                key={p.slug}
                style={{
                  display: "flex", alignItems: "center", gap: 11,
                  padding: 11, borderRadius: 18, background: "var(--s2)",
                }}
              >
                <span
                  style={{
                    width: 44, height: 44, borderRadius: "50%", flexShrink: 0,
                    overflow: "hidden", background: "var(--s3)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 16, fontWeight: 800, color: "var(--mu)",
                  }}
                >
                  {cdnUrl(p.foto_key)
                    ? <img src={cdnUrl(p.foto_key)!} alt="" loading="lazy"
                           style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    : p.ad.charAt(0).toLocaleUpperCase(dilEtiketi(locale))}
                </span>
                <span style={{ minWidth: 0 }}>
                  {/* Latin ad, Arapça sayfada ters dönmesin (bkz. ProfilBasi) */}
                  <strong style={{ display: "block", fontSize: 14, fontWeight: 700 }}>
                    <bdi>{p.ad}</bdi>
                  </strong>
                  {p.unvan && (
                    <span style={{ display: "block", fontSize: 12, color: "var(--mu)" }}>
                      <bdi>{p.unvan}</bdi>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Haberler ── */}
      {haberler.length === 0 ? (
        <p style={{ color: "var(--mu)", padding: "28px 4px", fontSize: 15 }}>
          {dict.konu.empty}
        </p>
      ) : (
        <ForYou
          articles={haberler}
          locale={locale}
          dict={dict}
          sonsuzAkis={false}
          ikiKolon
          title={dict.konu.articles}
        />
      )}

      {/* ── Sayfalama ── */}
      {sonSayfa > 1 && (
        <nav
          style={{
            display: "flex", gap: 10, justifyContent: "center",
            alignItems: "center", marginTop: 26, flexWrap: "wrap",
          }}
        >
          {sayfa > 1 && (
            <Link
              href={
                sayfa - 1 === 1
                  ? href(locale, "konu", slug)
                  : `${href(locale, "konu", slug)}?s=${sayfa - 1}`
              }
              style={{
                padding: "9px 18px", borderRadius: 999,
                background: "var(--s2)", fontSize: 13.5, fontWeight: 700,
              }}
            >
              ‹
            </Link>
          )}
          <span style={{ fontSize: 13.5, color: "var(--mu)" }}>
            {sayfa} / {sonSayfa}
          </span>
          {sayfa < sonSayfa && (
            <Link
              href={`${href(locale, "konu", slug)}?s=${sayfa + 1}`}
              style={{
                padding: "9px 18px", borderRadius: 999,
                background: "var(--s2)", fontSize: 13.5, fontWeight: 700,
              }}
            >
              {dict.konu.moreArticles}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
