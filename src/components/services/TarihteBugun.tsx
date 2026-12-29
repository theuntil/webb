import { tarihteBugun, stripHtml, enIyiSayfa } from "@/lib/wiki/onthisday";
import { dayMonthNow, gunAyEtiketi, vikiDili } from "@/lib/wiki/config";
import { getSiteSettings } from "@/lib/settings";
import { hizmetAyarOku, vikiListeleri } from "@/lib/hizmet-ayar";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";

/* ══════════════════════════════════════════════════════════════
   TARİHTE BUGÜN — HİZMET SAYFASI GÖVDESİ

   Wikimedia "On this day" beslemesi. Editoryal seçilmiş olaylar
   önce, ardından diğerleri; yeniden eskiye sıralı.
   ══════════════════════════════════════════════════════════════ */

export default async function TarihteBugunPanel({
  locale,
}: {
  locale: Locale;
}) {
  /* Sunucu bileşeni, `locale` elinde: sözlük doğrudan yükleniyor */
  const d = await getDictionary(locale);

  const { month, day, isoDate } = dayMonthNow();
  /* 36: içerik panelden (Servisler › Tarihte bugün) */
  const ayar = hizmetAyarOku((await getSiteSettings().catch(() => null))?.hizmet_ayar).onthisday;
  const { olaylar, bozuk } = await tarihteBugun({
    month, day, lang: vikiDili(locale), limit: 30, listeler: vikiListeleri(ayar.turler),
  });

  const etiket = gunAyEtiketi(isoDate, locale === "tr" ? "tr-TR" : vikiDili(locale));

  if (!olaylar.length) {
    return (
      <div className="kb-hz-kart kb-hz-bos">
        <p>{bozuk ? d.srv.dataUnavailable : d.srv.noRecordToday}</p>
      </div>
    );
  }

  /* 44: tek kart, satır satır zaman çizgisi (yıl · olay · görsel); öbür hizmetlerle aynı kart */
  return (
    <section className="kb-hz-kart kb-tb">
      <div className="kb-hz-kart-bas">
        <h2 className="kb-hz-baslik">{etiket}</h2>
        <span className="kb-hz-not">{d.srv.eventCount.replace("{n}", String(olaylar.length))}</span>
      </div>

      <ol className="kb-tb-liste">
        {olaylar.map((o, i) => {
          const sayfa = enIyiSayfa(o.pages);
          const metin = stripHtml(o.text);
          const gorsel = sayfa?.thumbnail?.source;
          const wikiAdres = sayfa?.content_urls?.desktop?.page;

          const govde = (
            <>
              <span className="kb-tb-yil">{o.year ?? "—"}</span>
              <span className="kb-tb-metin">{metin}</span>
              {gorsel ? <img className="kb-tb-gorsel" src={gorsel} alt="" loading="lazy" decoding="async" width={64} height={64} /> : null}
            </>
          );

          return (
            <li key={`${o.year ?? "x"}-${i}`}>
              {wikiAdres ? (
                <a className="kb-tb-satir" href={wikiAdres} target="_blank" rel="noopener noreferrer">{govde}</a>
              ) : (
                <div className="kb-tb-satir">{govde}</div>
              )}
            </li>
          );
        })}
      </ol>

      {/*
        ⚠ LİSANS ATFI ZORUNLU.
        Wikipedia içeriği CC BY-SA lisanslı; kaynağı ve lisansı
        belirtmek yasal yükümlülük.
      */}
      <p className="kb-hz-dipnot kb-tb-lisans">
        {/*
          ⚠ CÜMLE PARÇALARA BÖLÜNMÜYOR, YER TUTUCU KULLANILIYOR.
          "İçerik … kaynaklıdır ve … lisansıyla sunulmaktadır."
          üç parça olarak çevrilseydi Rusça ve Arapça'da sıra
          bozulurdu. Tek anahtar `{src}` ve `{lic}` taşıyor;
          metin bu işaretlerden bölünüp araya bağlantılar
          konuyor. Kaynak adı ve lisans kodu çevrilmiyor.
        */}
        {d.srv.wikiLicense.split(/(\{src\}|\{lic\})/).map((parca, i) => {
          if (parca === "{src}") {
            return (
              <a key={i} href="https://www.wikipedia.org" target="_blank"
                rel="noopener noreferrer">
                Wikipedia
              </a>
            );
          }
          if (parca === "{lic}") {
            return (
              <a key={i} href="https://creativecommons.org/licenses/by-sa/4.0/"
                target="_blank" rel="noopener noreferrer">
                CC BY-SA 4.0
              </a>
            );
          }
          return <span key={i}>{parca}</span>;
        })}
      </p>
    </section>
  );
}
