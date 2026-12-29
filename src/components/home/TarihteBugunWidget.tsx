import { tarihteBugun, stripHtml, enIyiSayfa } from "@/lib/wiki/onthisday";
import { dayMonthNow, gunAyEtiketi, vikiDili, WIKI_LANG } from "@/lib/wiki/config";
import { getSiteSettings } from "@/lib/settings";
import { hizmetAyarOku, vikiListeleri } from "@/lib/hizmet-ayar";
import { type Locale, serviceHref } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Link from "next/link";

/* ══════════════════════════════════════════════════════════════
   TARİHTE BUGÜN — MİNİ WIDGET

   Ana sayfada piyasaların altında, haber sayfasında sabah
   bülteninin altında. Üç olay gösteriyor, gerisi hizmet
   sayfasında.

   ⚠ VERİ YOKSA HİÇ BASILMIYOR.
   Boş bir kutu sayfada delik bırakır ve site bozuk görünür.
   ══════════════════════════════════════════════════════════════ */

export default async function TarihteBugunWidget({
  locale, dict,
}: {
  locale: Locale;
  dict: Dictionary;
}) {
  const { month, day, isoDate } = dayMonthNow();
  /* 36: kayıt sayısı ve içerik panelden (Servisler › Tarihte bugün) */
  const ayar = hizmetAyarOku((await getSiteSettings().catch(() => null))?.hizmet_ayar).onthisday;

  /*
   * 54 · YALNIZ RESMÎ (SEÇİLMİŞ) OLAYLAR, YOKSA ÖTEKİLER.
   * Vikipedi'nin editörlerce seçtiği yıl dönümleri (`selected` — Ana Sayfa'daki seçilmiş
   * yıl dönümleri) önce. O gün için hiç yoksa paneldeki listeler (olaylar, doğumlar, ölümler)
   * eskisi gibi. Panelde "olaylar" kapalıysa seçilmiş liste zaten istenmiyor.
   * Besleme tek adres — ikinci okuma aynı önbellekten geliyor, yeni istek yok.
   * (Hizmet sayfası bütün listeleri göstermeye devam ediyor.)
   */
  const listeler = vikiListeleri(ayar.turler);
  const oku = (l: readonly string[]) => tarihteBugun({
    month, day,
    lang: vikiDili(locale),
    limit: ayar.adet,
    listeler: l,
  }).catch(() => ({ olaylar: [], lang: WIKI_LANG, bozuk: true }));

  const secilmis = listeler.includes("selected") ? (await oku(["selected"])).olaylar : [];
  const olaylar = secilmis.length ? secilmis : (await oku(listeler)).olaylar;

  if (!olaylar.length) return null;

  const etiket = gunAyEtiketi(isoDate, locale === "tr" ? "tr-TR" : vikiDili(locale));
  const baslik = dict.srv.onthisday;
  const tumu = serviceHref(locale, "onthisday");

  return (
    <section
      style={{
        border: "1px solid var(--bd-kart)", borderRadius: "var(--kutu-r)",
        background: "var(--s1)", padding: "var(--kutu-ic)", overflow: "hidden",
      }}
    >
      <div style={{
        display: "flex", alignItems: "baseline",
        justifyContent: "space-between", gap: 10, marginBottom: 14,
      }}>
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow muted">{baslik}</div>
          <div style={{
            fontSize: 19, fontWeight: 800, letterSpacing: "-.02em",
            marginTop: 2,
          }}>
            {etiket}
          </div>
        </div>

        <Link href={tumu} style={{
          fontSize: 12.5, fontWeight: 700, color: "var(--ac-yazi)",
          textDecoration: "none", flexShrink: 0, whiteSpace: "nowrap",
        }}>
          {dict.common.all}
        </Link>
      </div>

      <ol style={{
        listStyle: "none", margin: 0, padding: 0,
        display: "grid", gap: 12,
      }}>
        {olaylar.map((o, i) => {
          const sayfa = enIyiSayfa(o.pages);
          const gorsel = sayfa?.thumbnail?.source;

          return (
            <li
              key={`${o.year ?? "x"}-${i}`}
              style={{ display: "flex", gap: 12, alignItems: "flex-start" }}
            >
              {/*
                Yıl rozeti: görsel olsa da olmasa da aynı yerde
                duruyor — liste hizalı kalıyor.
              */}
              <span style={{
                flexShrink: 0, width: 46, height: 46, borderRadius: 16,
                display: "grid", placeItems: "center", overflow: "hidden",
                background: "var(--s2)", position: "relative",
              }}>
                {gorsel ? (
                  <img
                    src={gorsel} alt="" loading="lazy" decoding="async"
                    style={{
                      width: "100%", height: "100%",
                      objectFit: "cover", display: "block",
                    }}
                  />
                ) : (
                  <span style={{
                    fontSize: 11.5, fontWeight: 800, color: "var(--mu)",
                    fontVariantNumeric: "tabular-nums",
                  }}>
                    {o.year ?? "—"}
                  </span>
                )}
              </span>

              <span style={{ minWidth: 0, flex: 1 }}>
                {o.year !== undefined && (
                  <span style={{
                    display: "block", fontSize: 11.5, fontWeight: 800,
                    color: "var(--ac-yazi)", marginBottom: 2,
                    fontVariantNumeric: "tabular-nums",
                  }}>
                    {o.year}
                  </span>
                )}
                <span style={{
                  display: "-webkit-box", WebkitLineClamp: 3,
                  WebkitBoxOrient: "vertical", overflow: "hidden",
                  fontSize: 13.5, lineHeight: 1.4, color: "var(--tx)",
                  overflowWrap: "anywhere",
                }}>
                  {stripHtml(o.text)}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      {/* CC BY-SA yükümlülüğü — kısa biçim, tam atıf hizmet sayfasında */}
      <p style={{
        margin: "14px 0 0", fontSize: 11, color: "var(--mu)",
      }}>
        {/* Kaynak adı ve lisans kısaltması çevrilmiyor */}
        {dict.article.source}: Wikipedia · CC BY-SA
      </p>
    </section>
  );
}
