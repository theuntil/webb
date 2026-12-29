import Link from "next/link";
import Icon, { type IconName } from "@/components/ui/Icon";
import { SosyalSimge } from "./SosyalBaglantilar";

/*
 * ═════════════════════════════════════════════════════════════════
 * 60 · KURUMSAL SAYFALARIN ORTAK PARÇALARI
 *   Hakkımızda · Künye · İletişim (KurumsalSayfa) ve imtiyaz sahibi sayfası (YoneticiGovde) aynı dili konuşur:
 *   ortalanmış dar sütun, Wise başlık yazısıyla büyük sayfa başlığı, kutu yığını yerine ince çizgili listeler.
 *   Sınıflar `kb-kr-*` (globals.css, "60 · KURUMSAL SAYFALAR"). Boş alan basılmaz.
 * ═════════════════════════════════════════════════════════════════
 */

export const dolu = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
export const paragraflar = (metin: string | null) => (metin ? metin.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : []);
export const haritaAdresi = (adres: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adres.replace(/\s*\n\s*/g, ", "))}`;
/** çok satırlı adres panoya tek satır gider (haritaya, mesaja yapıştırılır) */
export const tekSatir = (metin: string) => metin.replace(/\s*\n\s*/g, ", ");

/** uzun e-posta "@" işaretinden kırılır (kelimenin ortasından değil) */
export const epostaKir = (e: string) => {
  const i = e.indexOf("@");
  return i > 0 ? <>{e.slice(0, i + 1)}<wbr />{e.slice(i + 1)}</> : e;
};

/** kişi görseli: fotoğraf ya da adın baş harfi (boyut CSS'te: kb-kr-av + çağıranın sınıfı) */
export function KisiGorseli({ ad, url, sinif }: { ad: string; url: string | null; sinif?: string }) {
  const harf = ad.trim().charAt(0).toLocaleUpperCase("tr");
  return (
    <span className={sinif ? `kb-kr-av ${sinif}` : "kb-kr-av"} aria-hidden="true">
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : harf}
    </span>
  );
}

/** bölüm: başlık (+ isteğe bağlı sağda bağlantı) ve içerik */
export function Bolum({ id, baslik, bag, children }: {
  id: string; baslik: string; bag?: { metin: string; href: string }; children: React.ReactNode;
}) {
  return (
    <section className="kb-kr-bolum" aria-labelledby={`kb-kr-${id}`}>
      <div className="kb-kr-bolum-bas">
        <h2 className="kb-kr-h2" id={`kb-kr-${id}`}>{baslik}</h2>
        {bag ? (
          <Link className="kb-kr-bolum-bag" href={bag.href}>
            {bag.metin}<span className="kb-kr-yon"><Icon name="chevronRight" size={16} /></span>
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export interface Alan {
  id: string;
  etiket: string;
  deger: string | null;
  /** değer bağlantı (mailto:, tel:, https:) */
  href?: string;
  /** değerin altında küçük bağlantı (ör. "Haritada aç") */
  ek?: { metin: string; href: string };
  simge?: IconName;
  eposta?: boolean;
  /** satırın tamamını kaplar (uzun adres) */
  genis?: boolean;
}

/** tanım listesi: iki sütun, alanlar arasında ince çizgi; değeri boş alan basılmaz */
export function Alanlar({ alanlar, simgeli = false }: { alanlar: Alan[]; simgeli?: boolean }) {
  const dolular = alanlar.filter((a): a is Alan & { deger: string } => Boolean(a.deger));
  if (!dolular.length) return null;
  return (
    <dl className={simgeli ? "kb-kr-alanlar kb-kr-alanlar-simgeli" : "kb-kr-alanlar"}>
      {dolular.map((a) => {
        const dis = a.href?.startsWith("http");
        return (
          <div key={a.id} className={a.genis ? "kb-kr-alan kb-kr-alan-genis" : "kb-kr-alan"}>
            {simgeli && a.simge ? <span className="kb-kr-simge" aria-hidden="true"><Icon name={a.simge} size={20} /></span> : null}
            <div className="kb-kr-alan-yazi">
              <dt>{a.etiket}</dt>
              <dd>
                {a.href ? (
                  <a href={a.href} {...(dis ? { target: "_blank", rel: "noopener noreferrer" } : {})} translate={a.eposta ? "no" : undefined}>
                    {a.eposta ? epostaKir(a.deger) : a.deger}
                  </a>
                ) : a.deger}
                {a.ek ? (
                  <a className="kb-kr-alan-ek" href={a.ek.href} target="_blank" rel="noopener noreferrer">
                    {a.ek.metin}<span className="kb-kr-yon"><Icon name="chevronRight" size={15} /></span>
                  </a>
                ) : null}
              </dd>
            </div>
          </div>
        );
      })}
    </dl>
  );
}

/** sosyal hesaplar: simgeli, yazılı yuvarlak düğmeler (yalnız doldurulanlar) */
export function SosyalDugmeler({ hesaplar, etiket, ortali = false }: {
  hesaplar: { yol: string; ad: string; url: string }[]; etiket: string; ortali?: boolean;
}) {
  if (!hesaplar.length) return null;
  return (
    <ul className={ortali ? "kb-kr-sosyal kb-kr-sosyal-orta" : "kb-kr-sosyal"} aria-label={etiket}>
      {hesaplar.map((h) => (
        <li key={h.yol}>
          <a href={h.url} target="_blank" rel="noopener noreferrer me">
            <SosyalSimge yol={h.yol} boyut={18} />
            <span>{h.ad}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
