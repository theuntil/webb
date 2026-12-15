import Link from "next/link";
import { serviceHref, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { NavItem } from "@/lib/types";
import Icon from "@/components/ui/Icon";
import { navHref, navLabel } from "@/components/site/NavLink";
import { HIZMET_GORUNUM, HIZMET_SIRA } from "@/components/site/hizmetler";

/**
 * 36: tasarım kimliği — sol sütunda "Keşfet": menüdeki bölümler ve açık hizmetler tek listede
 * (yalnız panelden açılmış hizmetler; menü panelden yönetilir).
 */
export default function KesfetModulu({
  items, locale, dict, kategoriAdlari, acik,
}: {
  items: NavItem[];
  locale: Locale;
  dict: Dictionary;
  kategoriAdlari?: Record<string, Record<string, string>>;
  acik: Record<string, boolean>;
}) {
  const bolumler = items.filter((i) => i.kind !== "home").slice(0, 10);
  const hizmetler = HIZMET_SIRA.filter((k) => acik[k]);
  if (!bolumler.length && !hizmetler.length) return null;
  return (
    <nav className="kb-modul" aria-label={dict.home.explore}>
      <h2 className="kb-modul-baslik"><span>{dict.home.explore}</span></h2>
      <ul className="kb-kesfet">
        {bolumler.map((i) => (
          <li key={i.id}>
            <Link href={navHref(i, locale)}>
              <span className="kb-k-ikon" aria-hidden><Icon name="viewList" size={15} strokeWidth={1.8} /></span>
              {navLabel(i, locale, dict, kategoriAdlari)}
            </Link>
          </li>
        ))}
        {hizmetler.map((k) => (
          <li key={k}>
            <Link href={serviceHref(locale, k)}>
              <span className="kb-k-ikon" aria-hidden style={{ background: HIZMET_GORUNUM[k].tint, color: HIZMET_GORUNUM[k].color }}>
                <Icon name={HIZMET_GORUNUM[k].icon} size={15} strokeWidth={1.8} />
              </span>
              {dict.srv[k]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
