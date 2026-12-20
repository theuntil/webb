import Link from "next/link";
import { dilOneki, href, profilYolu, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { SiteSettings } from "@/lib/types";
import { assetUrl } from "@/lib/media";
import SosyalBaglantilar, { sosyalHesapVar } from "./SosyalBaglantilar";

/*
 * ═════════════════════════════════════════════════════════════════
 * 51 · HAKKIMIZDA · KÜNYE · İLETİŞİM — panelden beslenen sayfalar
 *
 *   Bilgiler: Ayarlar › Genel (iletişim e-postası, telefon, adres, slogan) ve
 *   Ayarlar › Kurum ve künye (unvan, reklam ve tekzip adresleri, vergi bilgileri,
 *   "Hakkımızda" metni). Sayfanın panelde yazılmış gövdesi varsa başlığın altında
 *   giriş olarak durur.
 *
 *   55 · KÜNYE: en başta imtiyaz sahibi (Ayarlar › Kurum ve künye › İmtiyaz sahibi
 *   bilgisi; sayfası açıksa kart sayfasına gider), ardından panelde sıralanan künye
 *   listesi (kunye_listesi: elle yazılan ad + görev ya da seçilen hesap; yazar
 *   sayfası olan hesap kendi sayfasına gider). Eski sabit alanlar (genel yayın
 *   yönetmeni, sorumlu yazı işleri, yazılım, barındırma) listeye taşındı; liste
 *   okunamazsa (veritabanı 55'e geçmemiş) o alanlar gösterilir.
 *   Boş alan basılmaz; hiçbir bilgi yoksa sade bir "henüz eklenmedi" kutusu.
 *   Tasarım konum ve kategori dizinleriyle aynı dil (kb-kx).
 * ═════════════════════════════════════════════════════════════════
 */
export type KurumTuru = "hakkimizda" | "kunye" | "iletisim";
export interface KunyeKisi { ad: string; gorev: string; gorsel: string | null; yazar: string | null }

type Ikon = "posta" | "telefon" | "konum" | "reklam" | "duzeltme";
const IKON: Record<Ikon, string> = {
  posta: "M3 6h18v12H3zM3 7l9 6 9-6",
  telefon: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  konum: "M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  reklam: "M4 13V9l11-5v14L4 13zM4 13l2 6h3l-1.5-5M18 9a3 3 0 0 1 0 4",
  duzeltme: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
};
const Simge = ({ ad }: { ad: Ikon }) => (
  <span className="kb-kurum-simge" aria-hidden="true">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round"><path d={IKON[ad]} /></svg>
  </span>
);

const dolu = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const paragraflar = (metin: string | null) => (metin ? metin.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : []);
const harita = (adres: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adres)}`;

interface Kart { id: string; ikon: Ikon; etiket: string; deger: string; href?: string; ek?: { metin: string; href: string }; eposta?: boolean }
/* uzun adres "@" işaretinden kırılır (kelimenin ortasından değil) */
const epostaKir = (e: string) => {
  const i = e.indexOf("@");
  return i > 0 ? <>{e.slice(0, i + 1)}<wbr />{e.slice(i + 1)}</> : e;
};
interface Satir { id: string; etiket: string; deger: string | null }

function Kartlar({ kartlar }: { kartlar: Kart[] }) {
  return (
    <div className="kb-kurum-kartlar">
      {kartlar.map((k) => {
        const ic = (
          <>
            <Simge ad={k.ikon} />
            <span className="kb-kurum-kart-yazi">
              <span className="kb-kurum-etiket">{k.etiket}</span>
              <span className="kb-kurum-deger">{k.eposta ? epostaKir(k.deger) : k.deger}</span>
              {k.ek ? <span className="kb-kurum-ek">{k.ek.metin} →</span> : null}
            </span>
          </>
        );
        const hedef = k.href ?? k.ek?.href;
        return hedef ? (
          <a key={k.id} className="kb-kurum-kart" href={hedef}
            {...(hedef.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{ic}</a>
        ) : <div key={k.id} className="kb-kurum-kart">{ic}</div>;
      })}
    </div>
  );
}

function Liste({ baslik, satirlar }: { baslik: string; satirlar: Satir[] }) {
  const dolular = satirlar.filter((s): s is Satir & { deger: string } => Boolean(s.deger));
  if (!dolular.length) return null;
  return (
    <section className="kb-kurum-bolum">
      <h2 className="kb-kurum-h2">{baslik}</h2>
      <dl className="kb-kurum-liste">
        {dolular.map((s) => (
          <div key={s.id}>
            <dt>{s.etiket}</dt>
            <dd>{s.deger}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function KurumsalSayfa({
  tur, baslik, govde, settings, ekip, locale, dict,
}: {
  tur: KurumTuru; baslik: string; govde: string | null; settings: SiteSettings;
  /** künye listesi; `null` = okunamadı (eski alanlar gösterilir) */
  ekip: KunyeKisi[] | null; locale: Locale; dict: Dictionary;
}) {
  const s = settings as SiteSettings & Record<string, unknown>;
  const f = dict.footer;
  const k = dict.kurum;
  const eposta = dolu(s.contact_email);
  const telefon = dolu(s.contact_phone);
  const adres = dolu(s.contact_address);
  const unvan = dolu(s.company_legal_name) ?? dolu(s.company_name);
  const reklam = dolu(s.reklam_email);
  const tekzip = dolu(s.tekzip_email);

  const iletisimKartlari: Kart[] = [
    ...(eposta ? [{ id: "eposta", ikon: "posta" as const, etiket: f.general, deger: eposta, href: `mailto:${eposta}`, eposta: true }] : []),
    ...(telefon ? [{ id: "tel", ikon: "telefon" as const, etiket: f.phone, deger: telefon, href: `tel:${telefon.replace(/[^\d+]/g, "")}` }] : []),
    ...(reklam && reklam !== eposta ? [{ id: "reklam", ikon: "reklam" as const, etiket: f.advertising, deger: reklam, href: `mailto:${reklam}`, eposta: true }] : []),
    ...(tekzip && tekzip !== eposta ? [{ id: "tekzip", ikon: "duzeltme" as const, etiket: f.corrections, deger: tekzip, href: `mailto:${tekzip}`, eposta: true }] : []),
    ...(adres ? [{ id: "adres", ikon: "konum" as const, etiket: f.address, deger: adres, ek: { metin: k.haritada, href: harita(adres) } }] : []),
  ];

  const kurumSatirlari: Satir[] = [
    { id: "unvan", etiket: f.legalName, deger: unvan },
    { id: "tur", etiket: f.publicationType, deger: dolu(s.yayin_turu) },
    { id: "adres", etiket: f.address, deger: adres },
    { id: "vd", etiket: f.taxOffice, deger: dolu(s.company_tax_office) },
    { id: "vno", etiket: f.taxNo, deger: dolu(s.company_tax_no) },
    { id: "sicil", etiket: f.tradeNo, deger: dolu(s.company_trade_no) },
  ];
  /*
   * 55 · İMTİYAZ SAHİBİ: panelin "İmtiyaz sahibi bilgisi" kaydı (yonetici_*). Panel her kayıtta imtiyaz_sahibi
   * metnini bu adla eşitler; ikisi farklıysa (55 öncesi: yönetici tanıtımı başka biri, imtiyaz sahibi ayrı
   * yazılmış) kişi imtiyaz sahibi diye gösterilmez — imtiyaz sahibi metni künye listesine taşındı.
   */
  const yAd = dolu(s.yonetici_ad);
  const imtiyazMetni = dolu(s.imtiyaz_sahibi);
  const ayni = (a: string, b: string) => a.toLocaleLowerCase("tr") === b.toLocaleLowerCase("tr");
  const sahipAd = yAd && (!imtiyazMetni || ayni(imtiyazMetni, yAd)) ? yAd
    : !yAd ? (imtiyazMetni ?? dolu(s.company_owner)) : null;
  const sahipSlug = dolu(s.yonetici_slug);
  const sahipAdres = sahipAd && yAd === sahipAd && s.yonetici_sayfa_acik === true && sahipSlug ? `${dilOneki(locale)}/${sahipSlug}` : null;
  const sahipFoto = sahipAd && yAd === sahipAd ? assetUrl(dolu(s.yonetici_foto_key)) : null;
  /* liste okunamadıysa (veritabanı 55 öncesi) eski sabit alanlar */
  const liste: KunyeKisi[] = ekip ?? [
    { ad: dolu(s.genel_yayin_yonetmeni) ?? "", gorev: f.editorInChief, gorsel: null, yazar: null },
    { ad: dolu(s.sorumlu_yazi_isleri) ?? "", gorev: f.managingEditor, gorsel: null, yazar: null },
    { ad: dolu(s.yazilim_altyapisi) ?? "", gorev: f.software, gorsel: null, yazar: null },
    { ad: dolu(s.hosting_saglayici) ?? "", gorev: f.hosting, gorsel: null, yazar: null },
  ].filter((x) => x.ad);

  const giris = paragraflar(govde);
  const hikaye = tur === "hakkimizda" ? paragraflar(dolu(s.company_story)) : [];
  const slogan = tur === "hakkimizda" ? dolu(s.site_tagline) : null;
  const sosyal = sosyalHesapVar(settings);

  const bolumler: React.ReactNode[] = [];
  if (tur === "iletisim") {
    if (iletisimKartlari.length) bolumler.push(<Kartlar key="k" kartlar={iletisimKartlari} />);
    if (unvan) bolumler.push(<Liste key="kurum" baslik={f.institution} satirlar={[{ id: "unvan", etiket: f.legalName, deger: unvan }]} />);
  } else if (tur === "kunye") {
    if (sahipAd || liste.length) {
      const kisiKarti = (anahtar: string, ad: string, gorev: string, foto: string | null, adres: string | null, vurgu: boolean) => {
        const ic = (
          <>
            {foto
              ? <img className="kb-kurum-foto" src={foto} alt="" loading="lazy" decoding="async" />
              : <span className="kb-kurum-foto kb-kurum-bas-harf" aria-hidden="true">{ad.trim().charAt(0).toLocaleUpperCase("tr")}</span>}
            <span className="kb-kurum-kart-yazi">
              <span className="kb-kurum-deger"><bdi>{ad}</bdi></span>
              <span className="kb-kurum-etiket">{gorev}</span>
              {vurgu && adres ? <span className="kb-kurum-ek">{k.imtiyaz.sayfayaGit} →</span> : null}
            </span>
          </>
        );
        const sinif = `kb-kurum-kart kb-kurum-kisi${vurgu ? " kb-kurum-kisi-vurgu" : ""}`;
        return adres
          ? <Link key={anahtar} className={sinif} href={adres}>{ic}</Link>
          : <div key={anahtar} className={sinif}>{ic}</div>;
      };
      bolumler.push(
        <section key="kunye" className="kb-kurum-bolum">
          <h2 className="kb-kurum-h2">{f.publishing}</h2>
          <div className="kb-kurum-ekip">
            {sahipAd ? kisiKarti("imtiyaz", sahipAd, f.licenseHolder, sahipFoto, sahipAdres, true) : null}
            {liste.map((e, i) => kisiKarti(`${i}-${e.ad}`, e.ad, e.gorev, assetUrl(e.gorsel),
              e.yazar ? profilYolu(locale, "yazar", e.yazar) : null, false))}
          </div>
        </section>,
      );
    }
    bolumler.push(<Liste key="kurum" baslik={f.institution} satirlar={kurumSatirlari} />);
    if (iletisimKartlari.length) {
      bolumler.push(
        <section key="iletisim" className="kb-kurum-bolum">
          <h2 className="kb-kurum-h2">{f.contact}</h2>
          <Kartlar kartlar={iletisimKartlari} />
        </section>,
      );
    }
  } else {
    if (hikaye.length) {
      bolumler.push(
        <section key="hikaye" className="kb-kurum-bolum kb-kurum-metin">
          <h2 className="kb-kurum-h2">{f.ourStory}</h2>
          {hikaye.map((p, i) => <p key={i}>{p}</p>)}
        </section>,
      );
    }
    bolumler.push(<Liste key="kurum" baslik={f.institution} satirlar={kurumSatirlari.slice(0, 3)} />);
    if (iletisimKartlari.length) {
      bolumler.push(
        <section key="iletisim" className="kb-kurum-bolum">
          <h2 className="kb-kurum-h2">{f.contact}</h2>
          <Kartlar kartlar={iletisimKartlari.filter((x) => x.id !== "reklam" && x.id !== "tekzip")} />
        </section>,
      );
    }
  }
  if (sosyal) {
    bolumler.push(
      <section key="sosyal" className="kb-kurum-bolum">
        <h2 className="kb-kurum-h2">{k.sosyal}</h2>
        <div className="kb-kurum-sosyal"><SosyalBaglantilar settings={settings} boyut={44} /></div>
      </section>,
    );
  }
  const varMi = (l: Satir[]) => l.some((x) => x.deger);
  const icerikVar = giris.length > 0 || Boolean(slogan) || sosyal || (
    tur === "iletisim" ? iletisimKartlari.length > 0 || Boolean(unvan)
      : tur === "kunye" ? Boolean(sahipAd) || liste.length > 0 || varMi(kurumSatirlari) || iletisimKartlari.length > 0
        : hikaye.length > 0 || varMi(kurumSatirlari.slice(0, 3)) || iletisimKartlari.length > 0);

  return (
    <div className="kb-kx kb-kurum">
      <nav className="kb-kx-yol" aria-label={baslik}>
        <Link href={href(locale, "home")}>{dict.common.home}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{baslik}</span>
      </nav>
      <header className="kb-kurum-bas">
        <h1 className="kb-kx-h2">{baslik}</h1>
        {slogan ? <p className="kb-kurum-slogan">{slogan}</p> : null}
        {giris.length ? <div className="kb-kurum-giris">{giris.map((p, i) => <p key={i}>{p}</p>)}</div> : null}
      </header>
      {bolumler}
      {!icerikVar ? <div className="kb-kx-bos kb-kurum-bos"><p>{k.bos}</p></div> : null}
    </div>
  );
}
