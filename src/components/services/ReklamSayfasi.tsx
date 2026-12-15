import { assetUrl } from "@/lib/media";
import type { SiteSettings } from "@/lib/types";
import Icon from "@/components/ui/Icon";
import { varsayilanDil, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";

/* ══════════════════════════════════════════════════════════════
   REKLAM SAYFASI

   Tamamı panelden yönetiliyor: başlık, tanıtım metni, üç ekran
   görüntüsü ve iletişim e-postası.

   ⚠ KODDA SABİT İLETİŞİM BİLGİSİ YOK.
   E-posta `reklam_email` alanından geliyor; boşsa genel
   iletişim adresine düşülüyor. İkisi de yoksa iletişim bölümü
   hiç basılmıyor — çalışmayan bir bağlantı göstermek kötü.

   ┌─ `locale` İSTEĞE BAĞLI PROP ⚠️ ────────────────────────────┐
   │ Sabit Türkçe metinler sözlüğe taşındı. Bileşen bir sunucu │
   │ bileşeni; sözlüğe kanca ile erişemiyor, bu yüzden dili    │
   │ prop olarak alıyor ve `getDictionary` ile kendisi         │
   │ yüklüyor.                                                   │
   │                                                              │
   │ ⚠ ZORUNLU DEĞİL, çünkü tek çağıran yer                    │
   │   `app/[locale]/page/[slug]/page.tsx` ve orada `locale`    │
   │   zaten hesaplanmış durumda. Prop zorunlu yapılsaydı o     │
   │   dosya güncellenene kadar derleme kırılırdı. Verilmezse   │
   │   varsayılan dile düşülüyor — yani çağıran yerin           │
   │   `locale={locale}` geçirmesi GEREKİYOR, yoksa sayfa       │
   │   Türkçe kalır.                                              │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export default async function ReklamSayfasi({
  settings, locale,
}: {
  settings: SiteSettings;
  locale?: Locale;
}) {
  const s = settings;
  const d = await getDictionary(locale ?? varsayilanDil());

  const AVANTAJLAR = [
    {
      ikon: "user" as const,
      baslik: d.srv.adsLocalTitle,
      metin: d.srv.adsLocalText,
    },
    {
      ikon: "reels" as const,
      baslik: d.srv.adsWebMobileTitle,
      metin: d.srv.adsWebMobileText,
    },
    {
      ikon: "chart" as const,
      baslik: d.srv.adsMeasurableTitle,
      metin: d.srv.adsMeasurableText,
    },
    {
      ikon: "check" as const,
      baslik: d.srv.adsPlacementTitle,
      metin: d.srv.adsPlacementText,
    },
  ];

  const baslik = (s.ads_page_title ?? "").trim() || d.srv.adsTitle;
  const giris = (s.ads_page_intro ?? "").trim() || d.srv.adsIntro;

  const eposta = (s.reklam_email ?? "").trim() || (s.contact_email ?? "").trim();

  /*
   * ⚠ İLK GÖRSEL HERO'YA GİDİYOR.
   * Üç görselin hepsini alta koymak yerine birincisi üst
   * bölümde büyük gösteriliyor; kalanlar aşağıdaki şeritte.
   * Boş olanlar hiç basılmıyor.
   */
  const tumGorseller = [s.ads_shot_1_key, s.ads_shot_2_key, s.ads_shot_3_key]
    .map((k) => assetUrl(k))
    .filter((x): x is string => Boolean(x));

  const heroGorsel = tumGorseller[0] ?? null;
  const gorseller = tumGorseller.slice(1);

  return (
    <div className="kb-reklam">
      {/*
        ÜST BÖLÜM

        ⚠ GÖRSEL VARSA İKİ SÜTUN.
        Solda metin, sağda görsel. Görsel yüklenmemişse metin
        ortalanıyor — yarım kalan bir düzen göstermek yerine
        tek sütuna dönüyor.
      */}
      <section className={`kb-reklam-hero${heroGorsel ? " kb-iki" : ""}`}>
        {/*
          Hareketli desen — tanıtım bloğundakiyle aynı dil.
          `prefers-reduced-motion` açıksa duruyor.
        */}
        <span className="kb-reklam-desen" aria-hidden />

        <div className="kb-reklam-hero-ic">
          <span className="kb-reklam-etiket">{d.common.ad}</span>
          <h1>{baslik}</h1>
          <p>{giris}</p>

          {eposta && (
            <a href={`mailto:${eposta}`} className="kb-reklam-cta">
              <Icon name="share" size={17} />
              {d.srv.adsQuote}
            </a>
          )}
        </div>

        {heroGorsel && (
          <div className="kb-reklam-hero-gorsel">

            <img src={heroGorsel} alt="" />
          </div>
        )}
      </section>

      {/* ---- avantajlar ---- */}
      <section className="kb-reklam-bolum">
        <h2>{d.srv.adsWhy}</h2>
        <div className="kb-reklam-izgara">
          {AVANTAJLAR.map((a) => (
            <div key={a.baslik} className="kb-reklam-kart">
              <span className="kb-reklam-ikon" aria-hidden>
                <Icon name={a.ikon} size={19} strokeWidth={1.8} />
              </span>
              <h3>{a.baslik}</h3>
              <p>{a.metin}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---- ekran görüntüleri ---- */}
      {gorseller.length > 0 && (
        <section className="kb-reklam-bolum">
          <h2>{d.srv.adsSlots}</h2>
          <p className="kb-reklam-alt">
            {d.srv.adsSlotsSub}
          </p>
          <div className="kb-reklam-gorseller">
            {gorseller.map((g, i) => (
              <img
                key={g}
                src={g}
                alt={d.srv.adsSlotExample.replace("{n}", String(i + 1))}
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
        </section>
      )}

      {/* ---- iletişim ---- */}
      {eposta && (
        <section className="kb-reklam-iletisim">
          <h2>{d.srv.adsTalk}</h2>
          <p>{d.srv.adsTalkText}</p>
          <a href={`mailto:${eposta}`}>{eposta}</a>
          {s.contact_phone && (
            <a href={`tel:${s.contact_phone.replace(/\s+/g, "")}`}>
              {s.contact_phone}
            </a>
          )}
        </section>
      )}
    </div>
  );
}
