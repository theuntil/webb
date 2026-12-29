import type { Metadata } from "next";
import Link from "next/link";
import { href, assertLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getCategories, getKategoriAdlari, kategoriAdi } from "@/lib/queries";
import { dilEsleri } from "@/lib/dil-esleri";
import type { CategoryRow } from "@/lib/types";

/*
 * 51 · KATEGORİLER (/kategori) — bütün etkin kategoriler, konum dizininin tasarım dilinde:
 *   gezinti yolu, büyük başlık, kutular (kategori renginde çizgi, üstüne gelince yeşil zemin ve ok).
 *   Konu kategorileri önce; "Ulusal / Yerel / Bölgesel / Uluslararası" gibi kapsam kategorileri ayrı grupta.
 *   Sıra paneldeki sıra (Kategoriler › sürükle). Ad okurun dilinde (panelde çevrilen kategori adı).
 */
export const revalidate = 300;
type Params = Promise<{ locale: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const locale = assertLocale((await params).locale);
  const dict = await getDictionary(locale);
  return { title: dict.kategoriler.baslik, alternates: dilEsleri(locale, (l) => href(l, "category")) };
}

export default async function KategoriDizini({ params }: { params: Params }) {
  const locale = assertLocale((await params).locale);
  const [dict, kategoriler, adlar] = await Promise.all([getDictionary(locale), getCategories(), getKategoriAdlari()]);
  const konular = kategoriler.filter((c) => c.kind !== "scope");
  const kapsam = kategoriler.filter((c) => c.kind === "scope");
  const kutu = (c: CategoryRow) => (
    <Link key={c.id} href={href(locale, "category", c.slug)} className="kb-kx-kutu kb-kat-kutu">
      <span className="kb-kat-cizgi" aria-hidden="true" style={{ background: c.color }} />
      <span className="kb-kx-ad">{kategoriAdi(adlar, c.slug, locale, c.name)}</span>
      <svg className="kb-kx-ok" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </Link>
  );
  return (
    <div className="kb-kx">
      <nav className="kb-kx-yol" aria-label={dict.kategoriler.baslik}>
        <Link href={href(locale, "home")}>{dict.common.home}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{dict.kategoriler.baslik}</span>
      </nav>
      <section className="kb-kx-bolum kb-kat-bolum" aria-labelledby="kb-kat-h">
        <h1 id="kb-kat-h" className="kb-kx-h2">{dict.kategoriler.baslik}</h1>
        {kategoriler.length === 0 ? (
          <div className="kb-kx-bos"><p>{dict.kategoriler.bos}</p></div>
        ) : (
          <div className="kb-kx-izgara kb-kat-izgara">{konular.map(kutu)}</div>
        )}
        {kapsam.length ? (
          <div className="kb-kx-grup">
            <div className="kb-kx-grup-bas"><h2 className="kb-kat-h3">{dict.kategoriler.kapsam}</h2><span>{kapsam.length}</span></div>
            <div className="kb-kx-izgara kb-kat-izgara">{kapsam.map(kutu)}</div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
