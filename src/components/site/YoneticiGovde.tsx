import Link from "next/link";
import type { SiteSettings } from "@/lib/types";
import type { Dictionary } from "@/i18n/get-dictionary";
import { dilEtiketi, href, type Locale } from "@/i18n/config";
import { assetUrl } from "@/lib/media";
import { Simge as SosyalSimge } from "./ProfilBasi";

/**
 * İMTİYAZ SAHİBİ SAYFASI (yönetici tanıtım sayfası — `/<adres>`, adres panelden)
 *
 * ⚠ KENDİ ROTASI YOK — BİLEŞEN.
 *   `app/[locale]/(hizmet)/[service]` tek parçalı adresleri yakalıyor; ayrı bir `[kisi]` rotası aynı seviyede
 *   iki dinamik ad demekti ve `/hava-durumu` yanlış rotaya düşebilirdi. Tek rota, içinde dağıtım; bu dosya
 *   yalnızca görünümü taşıyor.
 *
 * 55 · Sayfa Künye ve Hakkımızda ile aynı tasarım dilinde (kb-kx, kb-kurum; yeşil yok, temanın yazı rengi):
 *   kapak, fotoğraf, ad ve unvan, sosyal bağlantılar; altında Hakkında (özet + biyografi) ve Bilgiler (doğum
 *   tarihi, doğum yeri, e-posta, web sitesi). Bağlantıları panel doğrulayıp tam https adresi olarak kaydeder
 *   (admin_imtiyaz_kaydet); burada yine yalnız https kabul edilir. Boş alan basılmaz.
 */

/* yazar sayfalarındaki varsayılan kapakla aynı (ProfilBasi) */
const VARSAYILAN_KAPAK = "/posta/serit-basari.jpg";

const dolu = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const guvenliAdres = (v: unknown): string | null => {
  const s = dolu(v);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};
/** YYYY-AA-GG → yerel uzun tarih ("12 Mart 1975"); bozuksa basılmaz */
function tarihMetni(v: unknown, locale: Locale): string | null {
  const s = dolu(v);
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = new Date(`${s}T12:00:00Z`);
  if (Number.isNaN(t.getTime())) return null;
  return t.toLocaleDateString(dilEtiketi(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
/** web adresinin görünen hâli: protokol ve sondaki eğik çizgi olmadan */
const sadeAdres = (u: string) => u.replace(/^https:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

const SOSYAL: { alan: string; tur: string; ad: string }[] = [
  { alan: "yonetici_x", tur: "x", ad: "X" },
  { alan: "yonetici_instagram", tur: "instagram", ad: "Instagram" },
  { alan: "yonetici_facebook", tur: "facebook", ad: "Facebook" },
  { alan: "yonetici_linkedin", tur: "linkedin", ad: "LinkedIn" },
  { alan: "yonetici_youtube", tur: "youtube", ad: "YouTube" },
  { alan: "yonetici_tiktok", tur: "tiktok", ad: "TikTok" },
];

export default function YoneticiGovde({
  settings, locale, dict,
}: {
  settings: SiteSettings;
  locale: Locale;
  dict: Dictionary;
}) {
  const r = settings as SiteSettings & Record<string, unknown>;
  const ad = dolu(r.yonetici_ad) ?? "";
  const unvan = dolu(r.yonetici_unvan);
  const ozet = dolu(r.yonetici_ozet);
  const biyo = dolu(r.yonetici_biyografi);
  const foto = assetUrl(dolu(r.yonetici_foto_key));
  const kapak = assetUrl(dolu(r.yonetici_kapak_key));
  const eposta = dolu(r.yonetici_email);
  const web = guvenliAdres(r.yonetici_web);
  const dogum = tarihMetni(r.yonetici_dogum_tarihi, locale);
  const dogumYeri = dolu(r.yonetici_dogum_yeri);
  const t = dict.kurum.imtiyaz;

  const sosyal = SOSYAL
    .map((x) => ({ ...x, url: guvenliAdres(r[x.alan]) }))
    .filter((x): x is typeof x & { url: string } => Boolean(x.url));

  const paragraflar = biyo ? biyo.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : [];
  const bilgiler: { id: string; etiket: string; deger: React.ReactNode }[] = [
    ...(dogum ? [{ id: "dogum", etiket: t.dogumTarihi, deger: dogum }] : []),
    ...(dogumYeri ? [{ id: "yer", etiket: t.dogumYeri, deger: dogumYeri }] : []),
    ...(eposta ? [{ id: "eposta", etiket: t.eposta, deger: <a href={`mailto:${eposta}`} translate="no">{eposta}</a> }] : []),
    ...(web ? [{ id: "web", etiket: t.web, deger: <a href={web} target="_blank" rel="noopener noreferrer me" translate="no">{sadeAdres(web)}</a> }] : []),
  ];
  const basHarf = ad.charAt(0).toLocaleUpperCase("tr");

  return (
    <article className="kb-kx kb-kurum kb-imtiyaz">
      <nav className="kb-kx-yol" aria-label={ad}>
        <Link href={href(locale, "home")}>{dict.common.home}</Link>
        <span aria-hidden="true">/</span>
        <Link href={href(locale, "page", "kunye")}>{dict.footer.imprint}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page"><bdi>{ad}</bdi></span>
      </nav>

      <header className="kb-imtiyaz-bas">
        <div className="kb-imtiyaz-kapak" data-kapak={kapak ? "1" : "varsayilan"}>
          <img src={kapak ?? VARSAYILAN_KAPAK} alt="" />
        </div>
        <div className="kb-imtiyaz-kimlik">
          <span className="kb-imtiyaz-foto">
            {foto ? <img src={foto} alt="" /> : <span aria-hidden="true">{basHarf}</span>}
          </span>
          <div className="kb-imtiyaz-ad">
            <h1 className="kb-kx-h2"><bdi>{ad}</bdi></h1>
            {unvan ? <p className="kb-imtiyaz-unvan"><bdi>{unvan}</bdi></p> : null}
          </div>
          {sosyal.length ? (
            <ul className="kb-imtiyaz-sosyal" aria-label={t.sosyal}>
              {sosyal.map((x) => (
                <li key={x.tur}>
                  <a href={x.url} target="_blank" rel="noopener noreferrer me" aria-label={x.ad} title={x.ad}>
                    <SosyalSimge tur={x.tur} />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>

      {ozet ? <p className="kb-imtiyaz-ozet">{ozet}</p> : null}

      {paragraflar.length || bilgiler.length ? (
        <div className="kb-imtiyaz-izgara">
          {paragraflar.length ? (
            <section className="kb-kurum-bolum kb-kurum-metin kb-imtiyaz-hakkinda">
              <h2 className="kb-kurum-h2">{t.hakkinda}</h2>
              {paragraflar.map((p, i) => <p key={i}>{p}</p>)}
            </section>
          ) : null}
          {bilgiler.length ? (
            <section className="kb-kurum-bolum kb-imtiyaz-bilgi">
              <h2 className="kb-kurum-h2">{t.bilgiler}</h2>
              <dl className="kb-kurum-liste">
                {bilgiler.map((b) => (
                  <div key={b.id}>
                    <dt>{b.etiket}</dt>
                    <dd>{b.deger}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
