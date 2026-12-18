import type { SiteSettings } from "@/lib/types";
import SosyalBaglantilar from "./SosyalBaglantilar";
import YoneticiKarti from "./YoneticiKarti";
import { getDictionary } from "@/i18n/get-dictionary";
import { assertLocale } from "@/i18n/config";

/* ══════════════════════════════════════════════════════════════
   RESMİ KURUM BİLGİLERİ

   Hakkımızda ve Künye sayfalarının altında gösteriliyor.

   ┌─ HİÇBİR BİLGİ KODA GÖMÜLÜ DEĞİL ⚠️ ───────────────────────┐
   │ Mail, adres, şirket adı, vergi no — hepsi panelden        │
   │ (`site_settings`) geliyor. Sayfalara sabit yazılsaydı bir │
   │ adres değişikliği kod dağıtımı gerektirirdi ve mail       │
   │ servisiyle site farklı bilgi gösterebilirdi.               │
   │                                                              │
   │ ⚠ BOŞ ALAN HİÇ BASILMIYOR. Yarım doldurulmuş bir künye    │
   │ "—" işaretleriyle dolmasın; satır yoksa görünmüyor.        │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/*
 * ⚠ `tip` ETİKETİN YERİNE GEÇTİ.
 *
 * Mail ve telefon satırları eskiden etiket metni karşılaştırılarak
 * bulunuyordu (`x.etiket === "E-posta"`). Etiketler sözlüğe
 * taşınınca bu karşılaştırma Türkçe dışındaki dillerde tutmaz ve
 * bağlantılar sessizce kaybolurdu. Artık satırın kendisi ne
 * olduğunu söylüyor; metin neye çevrilirse çevrilsin tutuyor.
 */
type Satir = {
  id: string;
  etiket: string;
  deger: string | null | undefined;
  tip?: "email" | "tel";
};

/*
 * Sözlük prop olarak gelmiyor: tek çağıran sayfa yalnızca
 * `settings`, `tur` ve `locale` geçiriyor. Sunucu bileşeni olduğu
 * için sözlük burada okunuyor ve çağıran olduğu gibi kalıyor.
 */
export default async function KurumsalBilgi({
  settings, tur, locale,
}: {
  settings: SiteSettings;
  tur: "hakkimizda" | "kunye" | "iletisim";
  locale: string;
}) {
  const s = settings as SiteSettings & Record<string, string | null>;
  const d = await getDictionary(assertLocale(locale));
  const f = d.footer;

  /* Hakkımızda: şirket kimliği ve iletişim */
  const hakkimizda: { id: string; baslik: string; satirlar: Satir[] }[] = [
    {
      id: "sirket",
      baslik: f.companyInfo,
      satirlar: [
        { id: "unvan", etiket: f.legalName, deger: s.company_legal_name ?? s.company_name },
        { id: "sahip", etiket: f.companyOwner, deger: s.company_owner },
        { id: "vd", etiket: f.taxOffice, deger: s.company_tax_office },
        { id: "vno", etiket: f.taxNo, deger: s.company_tax_no },
        { id: "sicil", etiket: f.tradeNo, deger: s.company_trade_no },
      ],
    },
    {
      id: "iletisim",
      baslik: f.contact,
      satirlar: [
        { id: "adres", etiket: f.address, deger: s.contact_address },
        { id: "mail", etiket: d.auth.email, deger: s.contact_email, tip: "email" },
        { id: "tel", etiket: f.phone, deger: s.contact_phone, tip: "tel" },
      ],
    },
    {
      id: "teknik",
      baslik: f.technical,
      satirlar: [
        { id: "yazilim", etiket: f.software, deger: s.yazilim_altyapisi },
        { id: "barindirma", etiket: f.hosting, deger: s.hosting_saglayici },
      ],
    },
  ];

  /* Künye: yayın sorumluluğu */
  const kunye: { id: string; baslik: string; satirlar: Satir[] }[] = [
    {
      id: "yayin",
      baslik: f.publishing,
      satirlar: [
        { id: "imtiyaz", etiket: f.licenseHolder, deger: s.imtiyaz_sahibi ?? s.company_owner },
        { id: "gyy", etiket: f.editorInChief, deger: s.genel_yayin_yonetmeni },
        { id: "syim", etiket: f.managingEditor, deger: s.sorumlu_yazi_isleri },
        { id: "tur", etiket: f.publicationType, deger: s.yayin_turu },
      ],
    },
    {
      id: "kurum",
      baslik: f.institution,
      satirlar: [
        { id: "unvan", etiket: f.legalName, deger: s.company_legal_name ?? s.company_name },
        { id: "adres", etiket: f.address, deger: s.contact_address },
        { id: "mail", etiket: d.auth.email, deger: s.contact_email, tip: "email" },
        { id: "tel", etiket: f.phone, deger: s.contact_phone, tip: "tel" },
      ],
    },
    {
      id: "teknik",
      baslik: f.technical,
      satirlar: [
        { id: "yazilim", etiket: f.software, deger: s.yazilim_altyapisi },
        { id: "barindirma", etiket: f.hosting, deger: s.hosting_saglayici },
      ],
    },
  ];

  /*
   * İLETİŞİM — üç ayrı adres
   *
   * ⚠ BOŞ OLAN GENEL ADRESE DÜŞÜYOR.
   * Reklam ya da tekzip adresi girilmemişse o satır genel
   * iletişim adresini gösteriyor; ziyaretçi hiçbir durumda
   * boş bir iletişim sayfasıyla karşılaşmıyor.
   */
  const iletisim: { id: string; baslik: string; satirlar: Satir[] }[] = [
    {
      id: "iletisim",
      baslik: f.contact,
      satirlar: [
        { id: "genel", etiket: f.general, deger: s.contact_email, tip: "email" },
        { id: "reklam", etiket: f.advertising, deger: s.reklam_email ?? s.contact_email, tip: "email" },
        { id: "tekzip", etiket: f.corrections, deger: s.tekzip_email ?? s.contact_email, tip: "email" },
        { id: "tel", etiket: f.phone, deger: s.contact_phone, tip: "tel" },
        { id: "adres", etiket: f.address, deger: s.contact_address },
      ],
    },
    {
      id: "kurum",
      baslik: f.institution,
      satirlar: [
        { id: "unvan", etiket: f.legalName, deger: s.company_legal_name ?? s.company_name },
        { id: "imtiyaz", etiket: f.licenseHolder, deger: s.imtiyaz_sahibi ?? s.company_owner },
      ],
    },
  ];

  const bloklar = (tur === "kunye" ? kunye : tur === "iletisim" ? iletisim : hakkimizda)
    /* Tamamen boş blok basılmıyor */
    .map((b) => ({
      ...b,
      satirlar: b.satirlar.filter((x) => Boolean(x.deger?.trim())),
    }))
    .filter((b) => b.satirlar.length > 0);

  const hikaye = tur === "hakkimizda" ? s.company_story?.trim() : null;

  if (bloklar.length === 0 && !hikaye) return null;

  return (
    <div style={{ marginTop: 34 }}>
      {hikaye && (
        <section style={{ marginBottom: 26 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: "0 0 10px" }}>
            {f.ourStory}
          </h2>
          {hikaye.split(/\n{2,}/).filter(Boolean).map((para, i) => (
            <p key={i} style={{
              fontSize: 15, lineHeight: 1.7, color: "var(--tx)",
              opacity: .88, margin: "0 0 12px",
            }}>
              {para}
            </p>
          ))}
        </section>
      )}

      <div style={{ display: "grid", gap: 14 }}>
        {bloklar.map((b) => (
          <section
            key={b.id}
            style={{
              background: "var(--s1)", border: "1px solid var(--bd-kart)",
              borderRadius: 20, padding: 18,
            }}
          >
            <h2 style={{
              fontSize: 12, fontWeight: 800, letterSpacing: ".05em",
              textTransform: "uppercase", color: "var(--mu)",
              margin: "0 0 12px",
            }}>
              {b.baslik}
            </h2>

            <dl style={{ margin: 0, display: "grid", gap: 10 }}>
              {b.satirlar.map((x) => (
                <div
                  key={x.id}
                  /*
                   * Etiket sabit genişlikte, değer esnek. Dar
                   * ekranda alt alta geçiyor.
                   */
                  className="kb-kurumsal-satir"
                >
                  <dt style={{
                    fontSize: 13, fontWeight: 600, color: "var(--mu)",
                  }}>
                    {x.etiket}
                  </dt>
                  <dd style={{
                    margin: 0, fontSize: 14.5, color: "var(--tx)",
                    overflowWrap: "anywhere",
                  }}>
                    {/*
                      ⚠ E-POSTA VE TELEFON TIKLANABİLİR.
                      Mobilde kopyalamaya çalışmak yerine
                      doğrudan arama/mail açılıyor.
                    */}
                    {x.tip === "email" ? (
                      <a href={`mailto:${x.deger}`} style={{ color: "inherit" }}>
                        {x.deger}
                      </a>
                    ) : x.tip === "tel" ? (
                      <a href={`tel:${String(x.deger).replace(/\s/g, "")}`} style={{ color: "inherit" }}>
                        {x.deger}
                      </a>
                    ) : (
                      x.deger
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      {/*
        Sosyal hesaplar — footer'la aynı bileşen, aynı kaynak.
        Panelden bir hesap eklenince üç yerde birden çıkıyor.
      */}
      {/* Kişi kartı — yalnızca Hakkımızda'da */}
      {tur === "hakkimizda" && (
        <YoneticiKarti settings={settings} locale={locale} />
      )}

      {tur !== "kunye" && (
        <section style={{ marginTop: 14 }}>
          <h2 style={{
            fontSize: 12, fontWeight: 800, letterSpacing: ".05em",
            textTransform: "uppercase", color: "var(--mu)",
            margin: "0 0 12px",
          }}>
            {f.followUs}
          </h2>
          <SosyalBaglantilar settings={settings} boyut={40} />
        </section>
      )}
    </div>
  );
}
