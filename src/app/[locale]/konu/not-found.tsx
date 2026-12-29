import { headers } from "next/headers";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { getDictionary } from "@/i18n/get-dictionary";
import { dilVar, varsayilanDil, href, type Locale } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";

/**
 * 76 · KONU BULUNAMADI — silinmiş, yayından kaldırılmış ya da adresi değişmiş konu.
 * Konu katmanı (`[slug]/layout.tsx`) konuyu akıştan önce denetler; yoksa bu sayfa gerçek 404 durumuyla döner.
 *
 * Konuyu takip eden okur eski bağlantıdan (bildirim, paylaşım, yer imi) geldiğinde genel 404 yerine ne olduğunu
 * söyleyen sayfa; ana sayfa ve arama düğmeleri (her zaman var olan adresler). Dil `x-locale` başlığından
 * (bkz. `app/[locale]/not-found.tsx`: not-found params almıyor). Silinen konunun takipleri veritabanında silinir.
 */
export default async function KonuBulunamadi() {
  const basliklar = await headers();
  const kod = basliklar.get("x-locale") ?? "";
  await dilKaydi();
  const dil: Locale = dilVar(kod) ? kod : varsayilanDil();
  const d = await getDictionary(dil);
  const yollar = [
    { ad: d.nav.home, href: href(dil, "home"), ikon: "home" as const },
    { ad: d.nav.search, href: href(dil, "search"), ikon: "search" as const },
  ];
  return (
    <div className="kb-404">
      <span className="kb-404-simge" aria-hidden>
        <img src="/posta/ikon/search.png" alt="" width={160} height={160} />
        <span className="kb-404-golge" />
      </span>
      <h1 className="kb-404-baslik">{d.konu.notFoundTitle}</h1>
      <p className="kb-404-metin">{d.konu.notFoundText}</p>
      <div className="kb-404-dugmeler">
        {yollar.map((y, i) => (
          <Link key={y.href} href={y.href} className={i === 0 ? "kb-404-dugme kb-404-ana" : "kb-404-dugme"}>
            <Icon name={y.ikon} size={17} />
            {y.ad}
          </Link>
        ))}
      </div>
    </div>
  );
}
