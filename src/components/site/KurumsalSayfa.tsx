import Link from "next/link";
import { dilOneki, href, profilYolu, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { SiteSettings } from "@/lib/types";
import type { YazarOzeti } from "@/lib/queries";
import { assetUrl } from "@/lib/media";
import { uluslararasi, yerelGosterim } from "@/lib/telefon";
import Icon, { type IconName } from "@/components/ui/Icon";
import { SosyalSimge, sosyalHesaplar } from "./SosyalBaglantilar";
import KopyalaDugmesi from "./KopyalaDugmesi";
import {
  Alanlar, Bolum, KisiGorseli, SosyalDugmeler, dolu, epostaKir, haritaAdresi, paragraflar, tekSatir, type Alan,
} from "./KurumsalOrtak";

/*
 * ═════════════════════════════════════════════════════════════════
 * HAKKIMIZDA · KÜNYE · İLETİŞİM — panelden beslenen sayfalar (60: yeniden tasarlandı)
 *
 *   Bilgiler: Ayarlar › Genel (iletişim e-postası, telefon, adres, slogan), Ayarlar › Kurum ve künye (unvan,
 *   reklam ve tekzip adresleri, vergi bilgileri, "Hakkımızda" metni, künye listesi, imtiyaz sahibi) ve
 *   Ayarlar › Sosyal medya. Sayfanın panelde yazılmış gövdesi varsa başlığın altında giriş olarak durur.
 *
 *   DÜZEN (üçü aynı): ortalanmış dar sütun; üstte üç sayfa arasında geçiş düğmeleri, Wise başlık yazısıyla büyük
 *   başlık ve tek cümlelik açıklama. Altında bölümler — kutu yığını yok: kişiler ince çizgili liste, kurum
 *   bilgileri iki sütunlu tanım listesi, iletişim kanalları tek yüzeyde satırlar (Kopyala + asıl eylem).
 *
 *   KÜNYE sırası: imtiyaz sahibi (sayfası açıksa kendi sayfasına gider) → yayın ekibi (panelde sıralanan künye
 *   listesi; hesabı seçilmiş satır yazar sayfasına gider) → yazarlar ("Yazarlarımız" sayfasıyla aynı kaynak;
 *   künye listesinde zaten olan kişi tekrar basılmaz) → kurum bilgileri (iletişim dahil) → sosyal hesaplar.
 *   Liste okunamazsa (veritabanı 55 öncesi) eski sabit alanlar gösterilir.
 *
 *   Boş alan basılmaz; hiçbir bilgi yoksa sade bir "henüz eklenmedi" kutusu.
 * ═════════════════════════════════════════════════════════════════
 */
export type KurumTuru = "hakkimizda" | "kunye" | "iletisim";
export interface KunyeKisi { ad: string; gorev: string; gorsel: string | null; yazar: string | null }

const SEKMELER: { tur: KurumTuru; anahtar: "about" | "imprint" | "contact" }[] = [
  { tur: "hakkimizda", anahtar: "about" },
  { tur: "kunye", anahtar: "imprint" },
  { tur: "iletisim", anahtar: "contact" },
];
/** künyede en çok bu kadar yazar; fazlası "Tüm yazarlar" sayfasında */
const YAZAR_SINIRI = 12;

interface Kanal {
  id: string; simge: IconName | "whatsapp"; etiket: string; deger: string; href: string;
  eylem: string; kopya: string | null; dis?: boolean; eposta?: boolean;
}

/** öne çıkan kişi (künyede imtiyaz sahibi, Hakkımızda'da yönetim): büyük satır; sayfası açıksa tamamı bağlantı */
function OneCikan({ ad, rol, foto, adres, eylem }: { ad: string; rol: string | null; foto: string | null; adres: string | null; eylem: string }) {
  const ic = (
    <>
      <KisiGorseli ad={ad} url={foto} sinif="kb-kr-av-one" />
      <span className="kb-kr-one-yazi">
        <span className="kb-kr-one-ad"><bdi>{ad}</bdi></span>
        {rol ? <span className="kb-kr-one-rol"><bdi>{rol}</bdi></span> : null}
      </span>
      {adres ? (
        <span className="kb-kr-dugme kb-kr-one-git" aria-hidden="true">
          {eylem}<span className="kb-kr-yon"><Icon name="chevronRight" size={16} /></span>
        </span>
      ) : null}
    </>
  );
  return adres
    ? <Link className="kb-kr-one" href={adres}>{ic}</Link>
    : <div className="kb-kr-one">{ic}</div>;
}

export default function KurumsalSayfa({
  tur, baslik, govde, settings, ekip, yazarlar = [], locale, dict,
}: {
  tur: KurumTuru; baslik: string; govde: string | null; settings: SiteSettings;
  /** künye listesi; `null` = okunamadı (eski alanlar gösterilir) */
  ekip: KunyeKisi[] | null;
  /** künyedeki "Yazarlarımız" bölümü (yalnız künyede verilir) */
  yazarlar?: YazarOzeti[];
  locale: Locale; dict: Dictionary;
}) {
  const s = settings as SiteSettings & Record<string, unknown>;
  const f = dict.footer;
  const k = dict.kurum;

  const eposta = dolu(s.contact_email);
  const telHam = dolu(s.contact_phone);
  const telNo = telHam ? uluslararasi(telHam) : null;
  const telefon = telHam && telNo ? yerelGosterim(telHam) : null;
  const adres = dolu(s.contact_address);
  const unvan = dolu(s.company_legal_name) ?? dolu(s.company_name);
  const reklamHam = dolu(s.reklam_email);
  const tekzipHam = dolu(s.tekzip_email);
  /* genel adresle aynıysa ayrıca basılmaz */
  const reklam = reklamHam && reklamHam !== eposta ? reklamHam : null;
  const tekzip = tekzipHam && tekzipHam !== eposta ? tekzipHam : null;
  const waHam = dolu(s.sosyal_whatsapp);
  const waNo = waHam ? uluslararasi(waHam) : null;
  const harita = adres ? { metin: k.haritada, href: haritaAdresi(adres) } : undefined;

  /*
   * 55 · İMTİYAZ SAHİBİ: panelin "İmtiyaz sahibi bilgisi" kaydı (yonetici_*). Panel her kayıtta imtiyaz_sahibi
   * metnini bu adla eşitler; ikisi farklıysa (55 öncesi: yönetici tanıtımı başka biri, imtiyaz sahibi ayrı
   * yazılmış) kişi imtiyaz sahibi diye gösterilmez — imtiyaz sahibi metni künye listesine taşındı.
   */
  const yAd = dolu(s.yonetici_ad);
  const ySlug = dolu(s.yonetici_slug);
  const yAdres = yAd && s.yonetici_sayfa_acik === true && ySlug ? `${dilOneki(locale)}/${ySlug}` : null;
  const yFoto = assetUrl(dolu(s.yonetici_foto_key));
  const imtiyazMetni = dolu(s.imtiyaz_sahibi);
  const ayni = (a: string, b: string) => a.toLocaleLowerCase("tr") === b.toLocaleLowerCase("tr");
  const sahipAd = yAd && (!imtiyazMetni || ayni(imtiyazMetni, yAd)) ? yAd
    : !yAd ? (imtiyazMetni ?? dolu(s.company_owner)) : null;
  const sahipKendisi = Boolean(sahipAd && yAd === sahipAd);

  /* liste okunamadıysa (veritabanı 55 öncesi) eski sabit alanlar */
  const liste: KunyeKisi[] = ekip ?? [
    { ad: dolu(s.genel_yayin_yonetmeni) ?? "", gorev: f.editorInChief, gorsel: null, yazar: null },
    { ad: dolu(s.sorumlu_yazi_isleri) ?? "", gorev: f.managingEditor, gorsel: null, yazar: null },
    { ad: dolu(s.yazilim_altyapisi) ?? "", gorev: f.software, gorsel: null, yazar: null },
    { ad: dolu(s.hosting_saglayici) ?? "", gorev: f.hosting, gorsel: null, yazar: null },
  ].filter((x) => x.ad);

  /* yazarlar: künye listesinde (hesabıyla ya da adıyla) ya da imtiyaz sahibi olarak zaten görünen kişi tekrar basılmaz */
  const ekipHesap = new Set(liste.map((e) => e.yazar).filter((x): x is string => Boolean(x)));
  const ekipAd = new Set([...liste.map((e) => e.ad), ...(sahipAd ? [sahipAd] : [])].map((a) => a.toLocaleLowerCase("tr")));
  const yazarTum = tur === "kunye"
    ? yazarlar.filter((y) => !ekipHesap.has(y.kullanici) && !ekipAd.has(y.ad.toLocaleLowerCase("tr")))
    : [];
  const yazarGoster = yazarTum.slice(0, YAZAR_SINIRI);

  const giris = paragraflar(govde);
  const hikaye = tur === "hakkimizda" ? paragraflar(dolu(s.company_story)) : [];
  const alt = tur === "hakkimizda" ? dolu(s.site_tagline)
    : giris.length ? null
      : tur === "kunye" ? k.kunyeAlt : k.iletisimAlt;

  const kanallar: Kanal[] = [
    ...(eposta ? [{ id: "eposta", simge: "mail" as const, etiket: k.imtiyaz.eposta, deger: eposta, href: `mailto:${eposta}`,
      eylem: k.epostaGonder, kopya: eposta, eposta: true }] : []),
    ...(telefon && telNo ? [{ id: "telefon", simge: "phone" as const, etiket: f.phone, deger: telefon, href: `tel:+${telNo}`,
      eylem: k.ara, kopya: telefon }] : []),
    ...(waHam && waNo ? [{ id: "whatsapp", simge: "whatsapp" as const, etiket: k.whatsapp, deger: yerelGosterim(waHam),
      href: `https://wa.me/${waNo}`, eylem: k.whatsappYaz, kopya: yerelGosterim(waHam), dis: true }] : []),
    ...(reklam ? [{ id: "reklam", simge: "megaphone" as const, etiket: f.advertising, deger: reklam, href: `mailto:${reklam}`,
      eylem: k.epostaGonder, kopya: reklam, eposta: true }] : []),
    ...(tekzip ? [{ id: "tekzip", simge: "pencil" as const, etiket: f.corrections, deger: tekzip, href: `mailto:${tekzip}`,
      eylem: k.epostaGonder, kopya: tekzip, eposta: true }] : []),
  ];

  /* sosyal hesaplar; İletişim'de WhatsApp zaten kanal satırıysa ayrıca düğme olmaz */
  const sosyal = sosyalHesaplar(settings).filter((h) => !(tur === "iletisim" && h.yol === "whatsapp" && waNo));

  const kurumAlanlari: Alan[] = tur === "kunye" ? [
    { id: "unvan", etiket: f.legalName, deger: unvan },
    { id: "tur", etiket: f.publicationType, deger: dolu(s.yayin_turu) },
    { id: "adres", etiket: f.address, deger: adres, ek: harita },
    { id: "telefon", etiket: f.phone, deger: telefon, href: telNo ? `tel:+${telNo}` : undefined },
    { id: "eposta", etiket: k.imtiyaz.eposta, deger: eposta, href: eposta ? `mailto:${eposta}` : undefined, eposta: true },
    { id: "reklam", etiket: f.advertising, deger: reklam, href: reklam ? `mailto:${reklam}` : undefined, eposta: true },
    { id: "tekzip", etiket: f.corrections, deger: tekzip, href: tekzip ? `mailto:${tekzip}` : undefined, eposta: true },
    { id: "vd", etiket: f.taxOffice, deger: dolu(s.company_tax_office) },
    { id: "vno", etiket: f.taxNo, deger: dolu(s.company_tax_no) },
    { id: "sicil", etiket: f.tradeNo, deger: dolu(s.company_trade_no) },
  ] : tur === "hakkimizda" ? [
    { id: "unvan", etiket: f.legalName, deger: unvan },
    { id: "tur", etiket: f.publicationType, deger: dolu(s.yayin_turu) },
    { id: "adres", etiket: f.address, deger: adres, ek: harita },
    { id: "telefon", etiket: f.phone, deger: telefon, href: telNo ? `tel:+${telNo}` : undefined },
    { id: "eposta", etiket: k.imtiyaz.eposta, deger: eposta, href: eposta ? `mailto:${eposta}` : undefined, eposta: true },
  ] : [];
  const kurumVar = kurumAlanlari.some((a) => a.deger);

  const yonetim = tur === "hakkimizda" && yAd && s.yonetici_kart_acik === true;
  const sosyalBolum = sosyal.length ? (
    <Bolum key="sosyal" id="sosyal" baslik={k.sosyal}>
      <SosyalDugmeler hesaplar={sosyal} etiket={k.sosyal} />
    </Bolum>
  ) : null;

  const bolumler: React.ReactNode[] = [];
  if (giris.length) {
    bolumler.push(<div key="giris" className="kb-kr-giris">{giris.map((p, i) => <p key={i}>{p}</p>)}</div>);
  }

  if (tur === "iletisim") {
    if (kanallar.length) {
      bolumler.push(
        <ul key="kanallar" className="kb-kr-kanallar">
          {kanallar.map((c) => (
            <li key={c.id} className="kb-kr-kanal">
              <span className="kb-kr-simge" aria-hidden="true">
                {c.simge === "whatsapp" ? <SosyalSimge yol="whatsapp" boyut={20} /> : <Icon name={c.simge} size={20} />}
              </span>
              <span className="kb-kr-kanal-yazi">
                <span className="kb-kr-kanal-ad">{c.etiket}</span>
                <span className="kb-kr-kanal-deger" translate={c.eposta ? "no" : undefined}>{c.eposta ? epostaKir(c.deger) : c.deger}</span>
              </span>
              <span className="kb-kr-eylemler">
                <a className="kb-kr-dugme kb-kr-eylem" href={c.href} aria-label={`${c.eylem} (${c.etiket})`}
                  {...(c.dis ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{c.eylem}</a>
                {c.kopya ? <KopyalaDugmesi deger={c.kopya} etiket={`${k.kopyala} (${c.kopya})`} tamam={k.kopyalandi} /> : null}
              </span>
            </li>
          ))}
        </ul>,
      );
    }
    if (adres) {
      bolumler.push(
        <Bolum key="adres" id="adres" baslik={f.address}>
          <div className="kb-kr-adres">
            <span className="kb-kr-simge" aria-hidden="true"><Icon name="pin" size={22} /></span>
            <div className="kb-kr-adres-yazi">
              <address className="kb-kr-adres-metin">{adres}</address>
              {unvan ? <p className="kb-kr-adres-unvan">{unvan}</p> : null}
              <div className="kb-kr-eylemler">
                <a className="kb-kr-dugme" href={haritaAdresi(adres)} target="_blank" rel="noopener noreferrer">
                  <Icon name="route" size={18} />{k.haritada}
                </a>
                <KopyalaDugmesi deger={tekSatir(adres)} etiket={k.kopyala} tamam={k.kopyalandi} yazili />
              </div>
            </div>
          </div>
        </Bolum>,
      );
    } else if (unvan) {
      bolumler.push(
        <Bolum key="kurum" id="kurum" baslik={f.institution}>
          <Alanlar alanlar={[{ id: "unvan", etiket: f.legalName, deger: unvan }]} />
        </Bolum>,
      );
    }
  } else if (tur === "kunye") {
    if (sahipAd) {
      bolumler.push(
        <OneCikan key="imtiyaz" ad={sahipAd} rol={f.licenseHolder} foto={sahipKendisi ? yFoto : null}
          adres={sahipKendisi ? yAdres : null} eylem={k.imtiyaz.sayfayaGit} />,
      );
    }
    if (liste.length) {
      bolumler.push(
        <Bolum key="ekip" id="ekip" baslik={k.yayinEkibi}>
          <ul className="kb-kr-kisiler">
            {liste.map((e, i) => {
              const hedef = e.yazar ? profilYolu(locale, "yazar", e.yazar) : null;
              const ic = (
                <>
                  <KisiGorseli ad={e.ad} url={assetUrl(e.gorsel)} />
                  <span className="kb-kr-kisi-yazi">
                    <span className="kb-kr-kisi-ad"><bdi>{e.ad}</bdi></span>
                    <span className="kb-kr-kisi-rol">{e.gorev}</span>
                  </span>
                  {hedef ? <span className="kb-kr-yon kb-kr-kisi-ok" aria-hidden="true"><Icon name="chevronRight" size={18} /></span> : null}
                </>
              );
              return (
                <li key={`${i}-${e.ad}`}>
                  {hedef ? <Link className="kb-kr-kisi" href={hedef}>{ic}</Link> : <div className="kb-kr-kisi">{ic}</div>}
                </li>
              );
            })}
          </ul>
        </Bolum>,
      );
    }
    if (yazarGoster.length) {
      bolumler.push(
        <Bolum key="yazarlar" id="yazarlar" baslik={f.authors}
          bag={yazarTum.length > yazarGoster.length ? { metin: k.tumYazarlar, href: href(locale, "yazarlar") } : undefined}>
          <ul className="kb-kr-yazarlar">
            {yazarGoster.map((y) => {
              const altMetin = y.unvan ?? (y.haber > 0 ? dict.common.articleCount.replace("{n}", String(y.haber)) : null);
              return (
                <li key={y.kullanici}>
                  <Link className="kb-kr-yazar" href={profilYolu(locale, "yazar", y.kullanici)}>
                    <KisiGorseli ad={y.ad} url={assetUrl(y.gorsel)} />
                    <span className="kb-kr-yazar-ad"><bdi>{y.ad}</bdi></span>
                    {altMetin ? <span className="kb-kr-yazar-alt">{altMetin}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Bolum>,
      );
    }
    if (kurumVar) {
      bolumler.push(<Bolum key="kurum" id="kurum" baslik={f.institution}><Alanlar alanlar={kurumAlanlari} /></Bolum>);
    }
  } else {
    if (hikaye.length) {
      bolumler.push(
        <Bolum key="hikaye" id="hikaye" baslik={f.ourStory}>
          <div className="kb-kr-metin">{hikaye.map((p, i) => <p key={i}>{p}</p>)}</div>
        </Bolum>,
      );
    }
    if (yonetim && yAd) {
      bolumler.push(
        <Bolum key="yonetim" id="yonetim" baslik={dict.srv.management}>
          <OneCikan ad={yAd} rol={dolu(s.yonetici_unvan)} foto={yFoto} adres={yAdres} eylem={k.imtiyaz.sayfayaGit} />
        </Bolum>,
      );
    }
    if (kurumVar) {
      bolumler.push(<Bolum key="kurum" id="kurum" baslik={f.institution}><Alanlar alanlar={kurumAlanlari} /></Bolum>);
    }
  }
  if (sosyalBolum) bolumler.push(sosyalBolum);

  return (
    <div className="kb-kr">
      <header className="kb-kr-bas">
        <nav className="kb-kr-sekme" aria-label={k.sekmeler}>
          {SEKMELER.map((x) => (
            <Link key={x.tur} href={href(locale, "page", x.tur)} aria-current={x.tur === tur ? "page" : undefined}>
              {f[x.anahtar]}
            </Link>
          ))}
        </nav>
        <h1 className="kb-kr-h1">{baslik}</h1>
        {alt ? <p className="kb-kr-alt">{alt}</p> : null}
      </header>
      {bolumler.length
        ? <div className="kb-kr-govde">{bolumler}</div>
        : <div className="kb-kr-bos"><p>{k.bos}</p></div>}
    </div>
  );
}
