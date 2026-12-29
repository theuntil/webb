import Link from "next/link";
import type { SiteSettings } from "@/lib/types";
import type { Dictionary } from "@/i18n/get-dictionary";
import { dilEtiketi, href, type Locale } from "@/i18n/config";
import { assetUrl } from "@/lib/media";
import Icon from "@/components/ui/Icon";
import { Alanlar, Bolum, KisiGorseli, SosyalDugmeler, dolu, paragraflar, type Alan } from "./KurumsalOrtak";

/**
 * İMTİYAZ SAHİBİ SAYFASI (yönetici tanıtım sayfası — `/<adres>`, adres panelden)
 *
 * ⚠ KENDİ ROTASI YOK — BİLEŞEN.
 *   `app/[locale]/(hizmet)/[service]` tek parçalı adresleri yakalıyor; ayrı bir `[kisi]` rotası aynı seviyede
 *   iki dinamik ad demekti ve `/hava-durumu` yanlış rotaya düşebilirdi. Tek rota, içinde dağıtım; bu dosya
 *   yalnızca görünümü taşıyor.
 *
 * 60 · Kurumsal sayfalarla aynı dil (kb-kr): KAPAK GÖRSELİ YOK (okur isteği). Ortada fotoğraf, Wise başlık
 *   yazısıyla ad, unvan, yazılı sosyal düğmeler ve kısa tanıtım; altında Hakkında (biyografi) ve Bilgiler (doğum
 *   tarihi, doğum yeri, e-posta, web sitesi — simgeli tanım listesi). Bağlantıları panel doğrulayıp tam https
 *   adresi olarak kaydeder (admin_imtiyaz_kaydet); burada yine yalnız https kabul edilir. Boş alan basılmaz.
 */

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

const SOSYAL: { alan: string; yol: string; ad: string }[] = [
  { alan: "yonetici_x", yol: "x", ad: "X" },
  { alan: "yonetici_instagram", yol: "instagram", ad: "Instagram" },
  { alan: "yonetici_facebook", yol: "facebook", ad: "Facebook" },
  { alan: "yonetici_linkedin", yol: "linkedin", ad: "LinkedIn" },
  { alan: "yonetici_youtube", yol: "youtube", ad: "YouTube" },
  { alan: "yonetici_tiktok", yol: "tiktok", ad: "TikTok" },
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
  const foto = assetUrl(dolu(r.yonetici_foto_key));
  const eposta = dolu(r.yonetici_email);
  const web = guvenliAdres(r.yonetici_web);
  const t = dict.kurum.imtiyaz;

  const sosyal = SOSYAL
    .map((x) => ({ yol: x.yol, ad: x.ad, url: guvenliAdres(r[x.alan]) }))
    .filter((x): x is { yol: string; ad: string; url: string } => Boolean(x.url));
  const hakkinda = paragraflar(dolu(r.yonetici_biyografi));
  const bilgiler: Alan[] = [
    { id: "dogum", etiket: t.dogumTarihi, deger: tarihMetni(r.yonetici_dogum_tarihi, locale), simge: "calendar" },
    { id: "yer", etiket: t.dogumYeri, deger: dolu(r.yonetici_dogum_yeri), simge: "pin" },
    { id: "eposta", etiket: t.eposta, deger: eposta, href: eposta ? `mailto:${eposta}` : undefined, eposta: true, simge: "mail" },
    { id: "web", etiket: t.web, deger: web ? sadeAdres(web) : null, href: web ?? undefined, simge: "globe" },
  ];
  const bilgiVar = bilgiler.some((b) => b.deger);

  return (
    <article className="kb-kr kb-kr-imtiyaz">
      <Link className="kb-kr-geri" href={href(locale, "page", "kunye")}>
        <span className="kb-kr-yon"><Icon name="chevronLeft" size={16} /></span>{dict.footer.imprint}
      </Link>

      <header className="kb-kr-bas kb-kr-kimlik">
        <KisiGorseli ad={ad} url={foto} sinif="kb-kr-av-kimlik" />
        <h1 className="kb-kr-h1 kb-kr-h1-ad"><bdi>{ad}</bdi></h1>
        {unvan ? <p className="kb-kr-unvan"><bdi>{unvan}</bdi></p> : null}
        <SosyalDugmeler hesaplar={sosyal} etiket={t.sosyal} ortali />
        {ozet ? <p className="kb-kr-alt">{ozet}</p> : null}
      </header>

      {hakkinda.length || bilgiVar ? (
        <div className="kb-kr-govde">
          {hakkinda.length ? (
            <Bolum id="hakkinda" baslik={t.hakkinda}>
              <div className="kb-kr-metin">{hakkinda.map((p, i) => <p key={i}>{p}</p>)}</div>
            </Bolum>
          ) : null}
          {bilgiVar ? (
            <Bolum id="bilgiler" baslik={t.bilgiler}>
              <Alanlar alanlar={bilgiler} simgeli />
            </Bolum>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
