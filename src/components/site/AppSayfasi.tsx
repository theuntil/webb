"use client";
import { useEffect, useState } from "react";
import type { UygulamaAyar } from "@/components/reels/UygulamaKarti";
import { assetUrl } from "@/lib/media";
import { useSozluk } from "@/i18n/SozlukBaglami";
import MagazaLogosu, { type MagazaKodu } from "./MagazaLogosu";

/* ══════════════════════════════════════════════════════════════
   /app SAYFASI (53 · baştan, Wise düzeni)

   Bütün veri panelden (Mobil uygulama): ad (boşsa site adı), slogan, simge, ekran görüntüleri, mağaza
   adresleri ve rozet görselleri, istatistik şeridi. Koda gömülü örnek yok: alan boşsa o bölüm çizilmez;
   hiç mağaza adresi yoksa "Yakında".

   Masaüstü: solda simge, büyük ad, slogan, mağaza düğmeleri ve istatistikler; sağda ekran görüntüleri
   (kaydırılır). Telefon: alt alta; okurun cihazına uyan mağaza geniş birincil düğme, ötekiler altında;
   ekran görüntüleri kenardan kenara kayar.

   ⚠ SAYFA SADE: üst bilgi, alt bilgi ve alt sekme yok (kökteki `kb-app-modu`; bildirim daveti de bu
     sınıfta çıkmaz — BildirimDavet). Kaydırma açık (eski tek kartlık tam ekran düzeni kaydırmayı kapatıyordu).
   ⚠ OTOMATİK YÖNLENDİRME eskisi gibi: telefonda, cihaza uyan mağaza adresi varsa 5 sn sonra; sayfa yine
     tam çizilir (yönlendirme engellenirse okur düğmeye basar), geri tuşu çalışır.
   ══════════════════════════════════════════════════════════════ */

type Platform = "ios" | "android" | "diger";
type MagazaTuru = MagazaKodu;

interface Magaza { tur: MagazaTuru; ad: string; url: string; rozet: string | null }

function platformOku(): Platform {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent || "";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return "diger";
}

/** Cihaza uyan mağaza (Android'de Google Play yoksa AppGallery) */
function uyanMagaza(l: readonly Magaza[], p: Platform): Magaza | null {
  if (p === "ios") return l.find((m) => m.tur === "ios") ?? null;
  if (p === "android") return l.find((m) => m.tur === "android") ?? l.find((m) => m.tur === "huawei") ?? null;
  return null;
}

export default function AppSayfasi({
  ayar, anaSayfa, otomatikYonlendir,
}: {
  ayar: UygulamaAyar;
  anaSayfa: string;
  /** Telefonda cihaza uyan mağazaya 5 sn sonra git */
  otomatikYonlendir: boolean;
}) {
  const d = useSozluk();
  const [platform, setPlatform] = useState<Platform | null>(null);

  useEffect(() => {
    const kok = document.documentElement;
    kok.classList.add("kb-app-modu");
    return () => kok.classList.remove("kb-app-modu");
  }, []);
  useEffect(() => { setPlatform(platformOku()); }, []);

  const magazalar: Magaza[] = ([
    { tur: "ios", ad: "App Store", url: ayar.appStore, rozet: assetUrl(ayar.appStoreRozet) },
    { tur: "android", ad: "Google Play", url: ayar.playStore, rozet: assetUrl(ayar.playStoreRozet) },
    { tur: "huawei", ad: "AppGallery", url: ayar.appGallery, rozet: assetUrl(ayar.appGalleryRozet) },
  ] as const).flatMap((m) => (m.url && /^https?:\/\//i.test(m.url) ? [{ ...m, url: m.url }] : []));
  const uyan = platform ? uyanMagaza(magazalar, platform) : null;
  /* masaüstünde ilk mağaza birincil; telefonda cihaza uyan */
  const birincil = uyan ?? magazalar[0] ?? null;
  const ikincil = magazalar.filter((m) => m !== birincil);

  useEffect(() => {
    if (!otomatikYonlendir || !uyan) return;
    const z = setTimeout(() => { window.location.href = uyan.url; }, 5000);
    return () => clearTimeout(z);
  }, [otomatikYonlendir, uyan]);

  const simge = assetUrl(ayar.simge);
  const ekranlar = ayar.ekranlar.map((k) => assetUrl(k)).filter((x): x is string => !!x);
  const ad = (ayar.ad ?? "").trim();
  const istatistik = ayar.istatistik.filter((x) => (x.orta ?? "").trim()).slice(0, 4);

  const magazaDugmesi = (m: Magaza, ana: boolean) => (
    <a key={m.tur} href={m.url} target="_blank" rel="noopener noreferrer" data-magaza={m.tur}
      className={`kb-app2-magaza${ana ? " kb-app2-ana" : ""}${m.rozet ? " kb-app2-rozetli" : ""}`}>
      {m.rozet ? (
        <img src={m.rozet} alt={m.ad} />
      ) : (
        <>
          {/* 54: mağazanın kendi logosu (yansız simge değil) */}
          <MagazaLogosu tur={m.tur} boyut={24} />
          <span>{m.ad}</span>
        </>
      )}
    </a>
  );

  return (
    <div className="kb-app2">
      <div className="kb-app2-ust">
        <a href={anaSayfa} className="kb-app2-geri">
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          {d.common.home}
        </a>
      </div>

      <section className="kb-app2-kahraman" data-ekran={ekranlar.length ? "1" : "0"}>
        <div className="kb-app2-sol">
          <span className="kb-app2-simge" aria-hidden={simge ? undefined : true}>
            {simge ? <img src={simge} alt={ad} /> : <span>{(ad[0] ?? "•").toLocaleUpperCase("tr")}</span>}
          </span>
          {ad ? <h1 className="kb-app2-ad">{ad}</h1> : null}
          {ayar.slogan?.trim() ? <p className="kb-app2-slogan">{ayar.slogan.trim()}</p> : null}

          <div className="kb-app2-magazalar">
            {birincil ? (
              <>
                {magazaDugmesi(birincil, true)}
                {ikincil.map((m) => magazaDugmesi(m, false))}
              </>
            ) : (
              <span className="kb-app2-yakinda">{d.common.comingSoon}</span>
            )}
          </div>

          {istatistik.length ? (
            <dl className="kb-app2-sayilar">
              {istatistik.map((x, i) => (
                <div key={i}>
                  <dt>{x.ust}</dt>
                  <dd>{x.orta}</dd>
                  {x.alt?.trim() ? <span>{x.alt}</span> : null}
                </div>
              ))}
            </dl>
          ) : null}
        </div>

        {ekranlar.length ? (
          <div className="kb-app2-sag">
            <ul className="kb-app2-ekranlar" aria-label={ad || undefined}>
              {ekranlar.map((s, i) => (
                <li key={s + i}>
                  <img src={s} alt="" loading={i < 3 ? "eager" : "lazy"} decoding="async" />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
