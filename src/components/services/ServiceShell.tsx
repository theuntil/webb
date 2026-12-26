import type { ReactNode } from "react";
import { HIZMET_GORUNUM } from "@/components/site/hizmetler";
import { href, type Locale, type ServiceKey } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import { CityButton } from "@/components/site/CityProvider";
import Link from "next/link";

/*
 * ⚠ DÖRDÜNCÜ KOPYAYDI — ARTIK TEK KAYNAKTAN.
 * Hizmet görünümü dört ayrı yerde tanımlıydı; deprem
 * eklenince hiçbirine yazılmadı ve menüde görünmedi.
 * `hizmetler.ts` tek doğruluk kaynağı.
 */
export const SERVICE_META = HIZMET_GORUNUM;

/**
 * Hizmet sayfalarının ortak kabuğu: geri bağlantısı, başlık ve gövde.
 *
 * 44: TEK DÜZEN. Önceden üç genişlik vardı (760 / 960 / 1120) ve her
 * hizmet kendi kartını çiziyordu; sayfalar birbirine benzemiyordu.
 * Artık bütün hizmetler aynı genişlikte (1040, simetrik kenar boşluğu),
 * aynı başlıkta ve aynı kartlarla (`.kb-hz-*`, globals.css) kuruluyor.
 * Gövdenin düzenini hizmet kendisi seçiyor: iki eşit sütun ya da tam
 * genişlik kart; sütunlar aynı yükseklikte biter.
 */
export default function ServiceShell({
  active, locale, dict, children, showCity = false, alt,
}: {
  active: ServiceKey;
  locale: Locale;
  dict: Dictionary;
  children: ReactNode;
  /** Şehre bağlı hizmetlerde başlıkta şehir düğmesi çıkar */
  showCity?: boolean;
  /** Başlığın altındaki kısa bilgi satırı (tarih, kaynak, şehir) */
  alt?: ReactNode;
}) {
  const meta = SERVICE_META[active];

  return (
    <div className="kb-hizmet">
      {/* Hizmetler listesine dönüş (yatay hizmet şeridi yok: header'daki düğme aynı listeyi açıyor) */}
      <Link href={href(locale, "services")} className="kb-hizmet-geri">
        <span className="kb-hizmet-geri-ok" aria-hidden><Icon name="chevronLeft" size={14} /></span>
        {dict.nav.services}
      </Link>

      <header className="kb-hizmet-bas">
        <span className="kb-hizmet-ikon" style={{ background: meta.tint, color: meta.color }} aria-hidden>
          <Icon name={meta.icon} size={24} />
        </span>
        <div className="kb-hizmet-baslik">
          <h1>{dict.srv[active]}</h1>
          {alt ? <p>{alt}</p> : null}
        </div>
        {showCity ? (
          <span className="kb-hizmet-sehir">
            <CityButton label={dict.srv.province} />
          </span>
        ) : null}
      </header>

      <div className="kb-hizmet-govde">{children}</div>
    </div>
  );
}

/** Veri kaynağı bağlanmamış hizmetler için dürüst boş durum */
export function NoProvider({ dict }: { dict: Dictionary }) {
  return (
    <div className="kb-hz-kart kb-hz-bos">
      <span className="kb-hz-bos-simge" aria-hidden><Icon name="clock" size={22} /></span>
      <p>{dict.srv.noProvider}</p>
    </div>
  );
}
