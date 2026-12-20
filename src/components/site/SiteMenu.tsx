"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import TemaSwitch from "./TemaSwitch";
import CocukSwitch from "./CocukSwitch";
import BildirimSwitch from "./BildirimSwitch";
import MenuHesap from "./MenuHesap";
import Icon, { type IconName } from "@/components/ui/Icon";
import { href, dilKodlari, dilAdi, dilBayragi, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { NavItem, SiteSettings, CityRow } from "@/lib/types";
import { navLabel, navHref } from "./NavLink";
import { sehirAdresi } from "./sehir-adresi";
import { assetUrl } from "@/lib/media";
import Link from "next/link";

/**
 * MOBİL SİTE MENÜSÜ — 44: baştan (Wise)
 *
 * Telefonda tam ekran, daha geniş ekranda sağda 440 px çekmece
 * (arkası karartılır). İçerik gruplu beyaz kartlarda: hesap,
 * kategoriler, şehirler/hizmetler/yazarlar, tercihler (tema, çocuk
 * modu, bildirim — hesap ayarlarındaki Wise anahtarıyla) ve dil.
 *
 * Önceki sürümde tercih anahtarları iki sütuna sığdırılıyordu;
 * bildirim anahtarı durum yazısıyla birlikte dar ekranda kutudan
 * taşıyordu. Artık her tercih kendi satırında, durum metni altında.
 *
 * Açılış yumuşak ama çabuk (320 ms), kapanış daha çabuk (200 ms);
 * kapanış animasyonu bitmeden menü DOM'dan kalkmıyor. Esc ve dışa
 * dokunma kapatır, açılınca odak çekmecede, kapanınca menüyü
 * açan düğmeye döner. Portal: kapsayıcıdaki `overflow-x: clip`
 * paneli gizliyordu.
 */
const KAPANIS_MS = 200;

export default function SiteMenu({
  open, onClose, locale, dict, settings, nav, cities, onServices, cdnBase,
  kategoriAdlari,
}: {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  dict: Dictionary;
  settings: SiteSettings;
  nav: NavItem[];
  cities: CityRow[];
  onServices: () => void;
  cdnBase: string;
  kategoriAdlari?: Record<string, Record<string, string>>;
}) {
  const [mounted, setMounted] = useState(false);
  const [sehirler, setSehirler] = useState(false);
  const [kapaniyor, setKapaniyor] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const kapatRef = useRef(onClose);
  useEffect(() => { kapatRef.current = onClose; });
  useEffect(() => setMounted(true), []);

  /* Kapanış: önce kayarak çıkış, sonra gerçekten kapanır (alt sayfa da sıfırlanır) */
  const kapat = useCallback(() => {
    setKapaniyor(true);
    window.setTimeout(() => {
      setKapaniyor(false);
      setSehirler(false);
      kapatRef.current();
    }, KAPANIS_MS);
  }, []);

  useEffect(() => {
    if (!open) return;
    const acan = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      kapat();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    /* odak çekmecenin kendisine (ekran okuyucu ve klavye içeriden başlar; dokunmada halka çizilmez) */
    const kare = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(kare);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      if (acan && acan.isConnected) acan.focus({ preventScroll: true });
    };
  }, [open, kapat]);

  /*
   * ⚠ LOGO TEMAYA GÖRE SEÇİLİYOR (koyu temada açık tema logosu zeminle
   *   kayboluyordu). Tema DOM'dan okunuyor. ⚠ Hook'lar erken çıkışın
   *   ÜSTÜNDE: kapalıyken çalışmayan hook açılınca sayıyı değiştirip
   *   uygulamayı çökertiyordu.
   */
  const [koyu, setKoyu] = useState(true);
  useEffect(() => {
    const kok = document.documentElement;
    const olc = () => setKoyu(kok.dataset.theme !== "light");
    olc();
    const g = new MutationObserver(olc);
    g.observe(kok, { attributes: true, attributeFilter: ["data-theme"] });
    return () => g.disconnect();
  }, []);

  if (!mounted || !open) return null;

  const items = nav.filter((n) => ["header", "drawer"].includes(n.location));
  const logo = assetUrl(
    koyu
      ? (settings.logo_dark_key ?? settings.logo_light_key)
      : (settings.logo_light_key ?? settings.logo_dark_key),
  );
  const diller = dilKodlari();

  const satir = (simge: IconName | null, etiket: string) => (
    <>
      {simge ? <span className="kb-mm-simge" aria-hidden><Icon name={simge} size={20} strokeWidth={1.7} /></span> : null}
      <span className="kb-mm-metin"><span className="kb-mm-etiket">{etiket}</span></span>
      <span className="kb-mm-ok" aria-hidden><Icon name="chevronRight" size={18} /></span>
    </>
  );

  return createPortal(
    <div className="kb-mm" data-kapaniyor={kapaniyor ? "" : undefined}>
      <div className="kb-mm-perde" onClick={kapat} aria-hidden />

      <div ref={panel} tabIndex={-1} className="kb-mm-panel" role="dialog" aria-modal="true" aria-label={dict.nav.menu}>
        <header className="kb-mm-bas">
          {sehirler ? (
            <button type="button" className="kb-mm-geri" onClick={() => setSehirler(false)}>
              <span className="kb-mm-geri-ok" aria-hidden><Icon name="chevronLeft" size={18} /></span>
              {dict.common.back}
            </button>
          ) : logo ? (
            <img className="kb-mm-logo" src={logo} alt={settings.site_name} />
          ) : (
            <span className="kb-mm-site">{settings.site_name}</span>
          )}
          <button type="button" className="kb-mm-kapat" onClick={kapat} aria-label={dict.common.close}>
            <Icon name="close" size={18} strokeWidth={1.9} />
          </button>
        </header>

        {/* anahtar değişince alt sayfa kayarak gelir */}
        <div className="kb-mm-govde" data-hide-sb key={sehirler ? "sehir" : "ana"} data-sayfa={sehirler ? "alt" : "ana"}>
          {sehirler ? (
            <section className="kb-mm-grup" aria-label={dict.nav.allCities}>
              <h2 className="kb-mm-baslik">{dict.nav.allCities}</h2>
              <ul className="kb-mm-kart">
                {cities.map((c) => (
                  <li key={c.id}>
                    <Link href={sehirAdresi(locale, c)} className="kb-mm-satir" onClick={kapat}>
                      {satir("pin", c.name)}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href={href(locale, "konum")} className="kb-mm-satir kb-mm-satir--vurgu" onClick={kapat}>
                    {satir("globe", dict.nav.allCities)}
                  </Link>
                </li>
              </ul>
            </section>
          ) : (
            <>
              <MenuHesap locale={locale} dict={dict} cdn={cdnBase} onClose={kapat} />

              {items.length > 0 ? (
                <section className="kb-mm-grup">
                  <ul className="kb-mm-kart">
                    {items.map((item) => (
                      <li key={item.id}>
                        <Link href={navHref(item, locale)} className="kb-mm-satir kb-mm-satir--duz" onClick={kapat}>
                          {satir(null, navLabel(item, locale, dict, kategoriAdlari))}
                        </Link>
                      </li>
                    ))}
                    {/* 51: bütün kategoriler sayfası (menüde olmayan kategoriler de oradan açılır) */}
                    <li>
                      <Link href={href(locale, "category")} className="kb-mm-satir kb-mm-satir--vurgu" onClick={kapat}>
                        {satir("grid", dict.nav.allCategories)}
                      </Link>
                    </li>
                  </ul>
                </section>
              ) : null}

              <section className="kb-mm-grup">
                <ul className="kb-mm-kart">
                  <li>
                    <button type="button" className="kb-mm-satir" onClick={() => setSehirler(true)}>
                      {satir("pin", dict.nav.allCities)}
                    </button>
                  </li>
                  <li>
                    <button type="button" className="kb-mm-satir" onClick={() => { kapat(); window.setTimeout(onServices, KAPANIS_MS + 20); }}>
                      {satir("grid", dict.nav.services)}
                    </button>
                  </li>
                  {/* Yazarlarımız — `nav` listesine bırakılsaydı eklenmesi unutulduğunda menüden hiç erişilemezdi */}
                  <li>
                    <Link href={href(locale, "yazarlar")} className="kb-mm-satir" onClick={kapat}>
                      {satir("user", dict.footer.authors)}
                    </Link>
                  </li>
                </ul>
              </section>

              {/*
                ⚠ BİLDİRİM HESAP GEREKTİRMİYOR: okur giriş yapmadan da açabiliyor;
                  sonradan giriş yaparsa cihaz kaydı hesabına bağlanıyor.
              */}
              <section className="kb-mm-grup">
                <div className="kb-mm-kart">
                  <TemaSwitch gorunum="satir" />
                  <CocukSwitch gorunum="satir" />
                  <BildirimSwitch gorunum="satir" />
                </div>
              </section>

              {/* yama 314: yayındaki diller kayıttan; tek dilde satır yok */}
              {diller.length > 1 ? (
                <section className="kb-mm-grup" aria-label={dict.nav.language}>
                  <div className="kb-mm-diller">
                    {diller.map((l) => (
                      <Link key={l} href={href(l, "home")} className="kb-mm-dil" aria-current={l === locale ? "true" : undefined} onClick={kapat}>
                        {dilBayragi(l) ? (
                          <img src={`https://flagcdn.com/w40/${dilBayragi(l)}.png`} alt="" width={20} height={14} />
                        ) : null}
                        {dilAdi(l)}
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
