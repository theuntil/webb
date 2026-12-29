import type { Metadata } from "next";
import { notFound } from "next/navigation";
import YoneticiGovde from "@/components/site/YoneticiGovde";
import DepremPanel from "@/components/services/DepremPanel";
import {
  assertLocale, dilEtiketi, dilOneki, serviceFromSlug, serviceHref, type ServiceKey,
} from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { getSiteSettings } from "@/lib/settings";
import { assetUrl } from "@/lib/media";
import { Suspense } from "react";
import PiyasaPanel from "@/components/services/PiyasaPanel";
import { PiyasaIskeleti } from "@/components/ui/SayfaIskeleti";
import {
  getWeather, getPrayerTimes, weatherLabel, weatherText, type Weather,
} from "@/lib/services";
import { getScoreBoard, sportsConfigured } from "@/lib/sports";
import TarihteBugunPanel from "@/components/services/TarihteBugun";
import { getDutyPharmacies, pharmacyConfigured } from "@/lib/pharmacy";
import { getSelectedCitySlug } from "@/lib/city";
import { getCity } from "@/lib/queries";
import PharmacyList from "@/components/services/Pharmacy";
import ServiceShell, { NoProvider } from "@/components/services/ServiceShell";
import { Fixtures, Standings, TopScorers, ScoreFooter } from "@/components/services/Scores";
import NamazSayfasi from "@/components/services/NamazSayfasi";
import Icon from "@/components/ui/Icon";
import { dilEsleri } from "@/lib/dil-esleri";

export const revalidate = 300;

type Params = Promise<{ locale: string; service: string }>;
type Query = Promise<{ city?: string; week?: string; il?: string; ilce?: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: raw, service } = await params;
  const locale = assertLocale(raw);
  const key = serviceFromSlug(locale, service);

  /*
   * ⚠ BAŞLIK YALNIZCA HİZMETLERİ TANIYORDU.
   *
   * Bu rota yönetici tanıtım sayfasını da karşılıyor. Hizmet
   * eşleşmeyince `title: "404"` dönüyordu; sayfa açılıyor ve
   * doğru içeriği gösteriyor ama sekme başlığı ve arama
   * motoru sonucu "404" yazıyordu.
   *
   * Sayfanın kendisiyle aynı dağıtım burada da yapılıyor.
   */
  if (!key) {
    const ayar = await getSiteSettings();
    const r = ayar as typeof ayar & Record<string, string | boolean | null>;
    const ySlug = String(r.yonetici_slug ?? "").trim();
    const yAd = String(r.yonetici_ad ?? "").trim();

    if (r.yonetici_sayfa_acik && ySlug && ySlug === service && yAd) {
      const aciklama = String(r.yonetici_ozet ?? "").trim() || String(r.yonetici_unvan ?? "").trim() || undefined;
      /* 60: sayfada kapak görseli yok (okur isteği); paylaşım önizlemesi kişinin fotoğrafı */
      const fotoKey = String(r.yonetici_foto_key ?? "").trim();
      const gorsel = fotoKey ? assetUrl(fotoKey) : null;
      return {
        title: yAd,
        description: aciklama,
        /* yama 314: varsayılan dilde ön ek yok (eskiden `/tr/...` → yönlendirme) */
        alternates: dilEsleri(locale, (l) => `${dilOneki(l)}/${ySlug}`),
        /* 55: paylaşım önizlemesi (kişi sayfası) */
        openGraph: { type: "profile", title: yAd, description: aciklama, images: gorsel ? [gorsel] : undefined },
      };
    }
    /* Gerçek 404 (botlarda üst bilgi akıştan önce çözülüyor) */
    notFound();
  }

  const dict = await getDictionary(locale);
  return { title: dict.srv[key], alternates: dilEsleri(locale, (l) => serviceHref(l, key)) };
}

export default async function ServicePage({
  params, searchParams,
}: {
  params: Params;
  searchParams: Query;
}) {
  const [{ locale: raw, service }, q] = await Promise.all([params, searchParams]);
  const locale = assertLocale(raw);
  const key = serviceFromSlug(locale, service);

  /*
   * ⚠ TEK PARÇALI ADRESLERİN DAĞITIMI BURADA.
   *
   * Bu rota `/{dil}/{bir-şey}` biçimindeki tüm adresleri
   * yakalıyor. Yönetici tanıtım sayfası için ayrı bir dinamik
   * rota açmak (`[kisi]`) aynı seviyede iki farklı slug adı
   * demekti; Next.js'te hangisinin eşleşeceği belirsiz kalıyor
   * ve `/tr/hava-durumu` yanlış rotaya düşebiliyordu.
   *
   * Hizmet değilse, yönetici slug'ıyla eşleşip eşleşmediğine
   * bakılıyor. O da tutmuyorsa 404.
   */
  if (!key) {
    const ayar = await getSiteSettings();
    const r = ayar as typeof ayar & Record<string, string | boolean | null>;
    const ySlug = String(r.yonetici_slug ?? "").trim();

    if (r.yonetici_sayfa_acik && ySlug && ySlug === service
        && String(r.yonetici_ad ?? "").trim()) {
      /* Bu dal aşağıdaki `dict`ten önce dönüyor; sözlük burada ayrıca okunuyor. Sayfa kendi düzenini kuruyor (60: kb-kr) */
      const yDict = await getDictionary(locale);
      return <YoneticiGovde settings={ayar} locale={locale} dict={yDict} />;
    }
    notFound();
  }

  /**
   * ŞEHİR SİTE GENELİNDEN GELİR.
   *
   * Hava, namaz ve eczane aynı seçime bağlı: okur şehri bir kez
   * seçer, üç hizmet birden ona göre çalışır. Adresteki `?city=`
   * yalnızca paylaşılan bağlantılar için geçersiz kılar.
   */
  const [dict, s, citySlug] = await Promise.all([
    getDictionary(locale),
    getSiteSettings(),
    getSelectedCitySlug(),
  ]);

  const slug = q.city ?? citySlug;
  const cityRow = await getCity(slug);
  const city = cityRow?.name ?? "İstanbul";

  /*
   * ⚠ KAPALI HİZMET 404 VERİYOR.
   *
   * Yalnızca menüden gizlemek yetmiyor: adresi bilen ya da
   * arama motorundan gelen biri sayfayı yine açabilirdi.
   * Kapalı hizmet gerçekten yok sayılıyor.
   */
  const acik: Record<string, boolean> = {
    weather: s.weather_enabled,
    prayer: s.prayer_enabled,
    markets: s.markets_enabled,
    pharmacy: s.pharmacy_enabled,
    scores: s.scores_enabled,
    earthquake: s.earthquake_enabled,
    onthisday: s.onthisday_enabled,
  };
  if (acik[key] === false) notFound();

  /* 44: bütün hizmetler tek kabukta, aynı genişlikte (ServiceShell) */
  const shell = (body: React.ReactNode, alt?: React.ReactNode) => (
    <ServiceShell
      active={key as ServiceKey}
      locale={locale}
      dict={dict}
      alt={alt}
      showCity={key === "weather" || key === "prayer" || key === "pharmacy"}
    >
      {body}
    </ServiceShell>
  );

  /* ---------------- DEPREM ---------------- */
  if (key === "earthquake") {
    /*
     * Varsayılan şehir haritanın açılış odağı.
     * `cityRow` zaten yukarıda çekiliyor; koordinatı yoksa
     * harita Türkiye geneline açılıyor.
     */
    return shell(
      <DepremPanel
        merkez={
          cityRow?.latitude != null && cityRow?.longitude != null
            ? { lat: cityRow.latitude, lon: cityRow.longitude }
            : null
        }
      />,
    );
  }

  /* ---------------- HAVA DURUMU ---------------- */
  if (key === "weather") {
    const w: Weather | null = await getWeather(city, cityRow?.latitude, cityRow?.longitude);
    if (!w) return shell(<NoProvider dict={dict} />);
    const label = weatherLabel(w.code);

    /*
     * 44: iki eşit sütun — solda şimdi (derece, durum, bugünün en yüksek/
     * en düşüğü), sağda ölçümler (2×2); altta saatlik ve haftalık tam
     * genişlik. Haftalık satırda en düşük–en yüksek aralığı haftanın
     * aralığına göre çubukla (yalnız veri: ek istek yok).
     */
    const saatBicim = (t: string) => new Date(t).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
    const olcumler: [string, string][] = [
      [dict.services.feelsLike, `${w.feels}°`],
      [dict.services.humidity, `%${w.humidity}`],
      ...(w.wind !== undefined ? [[dict.srv.wind, `${w.wind} km/s`] as [string, string]] : []),
      [`${dict.services.high} / ${dict.services.low}`, `${w.high}° / ${w.low}°`],
    ];
    const haftaAz = Math.min(...w.daily.map((d) => d.low));
    const haftaCok = Math.max(...w.daily.map((d) => d.high));
    const aralik = haftaCok - haftaAz || 1;
    return shell(
      <div className="kb-hz-izgara kb-hava">
        <section className="kb-hz-kart kb-hava-simdi">
          <div className="kb-hava-ana">
            <span className="kb-hava-ana-simge" aria-hidden><Icon name={label.icon} size={44} strokeWidth={1.4} /></span>
            <div className="kb-hava-ana-metin">
              <div className="kb-hava-derece">{w.temp}°</div>
              <div className="kb-hava-durum">{weatherText(w.code, dict)}</div>
            </div>
          </div>
          <p className="kb-hava-yer">{city}</p>
        </section>

        <section className="kb-hz-kart kb-hava-olcumler" aria-label={dict.services.weather}>
          <dl className="kb-hava-olcum">
            {olcumler.map(([ad, deger]) => (
              <div key={ad}><dt>{ad}</dt><dd>{deger}</dd></div>
            ))}
          </dl>
        </section>

        {w.hourly && w.hourly.length > 0 && (
          <section className="kb-hz-kart kb-hz-tam">
            <div className="kb-hz-kart-bas"><h2 className="kb-hz-baslik">{dict.srv.hourly}</h2></div>
            <div data-hide-sb className="kb-hava-saatlik">
              {w.hourly.map((h) => (
                <div key={h.time} className="kb-hava-saat">
                  <span className="kb-hava-saat-ad">{saatBicim(h.time)}</span>
                  <Icon name={weatherLabel(h.code).icon} size={22} strokeWidth={1.5} />
                  <span className="kb-hava-saat-derece">{h.temp}°</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="kb-hz-kart kb-hz-tam">
          <div className="kb-hz-kart-bas"><h2 className="kb-hz-baslik">{dict.srv.daily}</h2></div>
          <ul className="kb-hava-gunluk">
            {w.daily.map((d) => (
              <li key={d.date}>
                <span className="kb-hava-gun">{new Date(d.date).toLocaleDateString("tr-TR", { weekday: "long", timeZone: "UTC" })}</span>
                <span className="kb-hava-gun-simge" aria-hidden><Icon name={weatherLabel(d.code).icon} size={22} strokeWidth={1.5} /></span>
                <span className="kb-hava-gun-durum">{weatherText(d.code, dict)}</span>
                <span className="kb-hava-gun-az">{d.low}°</span>
                <span className="kb-hava-bar" aria-hidden>
                  <span style={{ insetInlineStart: `${((d.low - haftaAz) / aralik) * 100}%`, width: `${Math.max(6, ((d.high - d.low) / aralik) * 100)}%` }} />
                </span>
                <span className="kb-hava-gun-cok">{d.high}°</span>
              </li>
            ))}
          </ul>
        </section>
      </div>,
    );
  }

  /* ---------------- PİYASALAR ---------------- */
  if (key === "markets") {
    /*
     * ⚠ PANELDEKİ SEMBOL LİSTESİ ŞERİT İÇİN.
     * Hizmet sayfası API'nin verdiği HER ŞEYİ gösteriyor: tüm
     * TCMB kurları, işlem gören madenler ve takip edilen
     * kriptolar. Sayfayı birkaç sembole kısmak API'nin
     * sunduğu veriyi boşa harcardı.
     */
    if (!s.markets_enabled) notFound();
    /* 37: kontrol (404) önce; veri gelene dek iskelet — akış başladıktan sonra 404 verilemez */
    return shell(
      <Suspense fallback={<PiyasaIskeleti />}>
        <PiyasaPanel locale={locale} />
      </Suspense>,
    );
  }

  /* ---------------- NAMAZ VAKİTLERİ ---------------- */
  if (key === "prayer") {
    const p = await getPrayerTimes(city);
    if (!p) return shell(<NoProvider dict={dict} />);
    const label = (k: string) => (dict.services as unknown as Record<string, string>)[k] ?? k;

    /* 44: sıradaki vakit üstte büyük, altı vakit eşit kutularda; hesap tarayıcıda (NamazSayfasi) */
    return shell(
      <NamazSayfasi
        times={p.times}
        yarinImsak={p.yarinImsak}
        yontem={p.yontem}
        dil={dilEtiketi(locale)}
        m={{
          baslik: dict.services.prayer,
          sehir: p.city,
          etiketler: Object.fromEntries(p.times.map((x) => [x.key, label(x.key)])),
          yarin: dict.srv.tomorrow,
          siradaki: dict.services.next,
          kalanSaat: dict.serit.kalanSaat,
          kalanDk: dict.serit.kalanDk,
        }}
      />,
    );
  }

  /* ---------------- TARİHTE BUGÜN ---------------- */
  if (key === "onthisday") {
    return shell(<TarihteBugunPanel locale={locale} />);
  }

  /* ---------------- FUTBOL SKORLARI ---------------- */
  if (key === "scores") {
    /*
     * ⚠ "VERİ KAYNAĞI BAĞLANMADI" MESAJININ SEBEBİ.
     * `sportsConfigured()` yalnızca `SKOR_API_KEY` ortam
     * değişkenine bakıyor. Tanımlı değilse hizmet çalışmıyor
     * ama ekranda sebebi görünmüyordu; artık sunucu günlüğüne
     * net bir satır yazılıyor.
     */
    if (!sportsConfigured()) {
      console.error(
        "[SKOR] Skor API anahtarı yok — futbol hizmeti gizlendi. "
        + "Panelde Servisler › İçerik › Skor bağlanmalı.",
      );
      return shell(<NoProvider dict={dict} />);
    }
    const board = await getScoreBoard();
    if (!board) return shell(<NoProvider dict={dict} />);

    const week = Number(q.week) || board.currentWeek;
    /* 44: üstte haftanın maçları ve gol krallığı (eşit sütun), altta puan durumu tam genişlik */
    return shell(
      <div className="kb-hz-izgara">
        <Fixtures board={board} week={week} dict={dict} />
        <TopScorers board={board} dict={dict} />
        <Standings rows={board.standings} dict={dict} />
        <ScoreFooter board={board} dict={dict} />
      </div>,
    );
  }

  /* ---------------- NÖBETÇİ ECZANE ---------------- */
  if (key === "pharmacy") {
    if (!pharmacyConfigured()) return shell(<NoProvider dict={dict} />);
    const duty = await getDutyPharmacies(slug);
    return shell(<PharmacyList initial={duty.result} dict={dict} canLocate />);
  }

  /* ---------------- KAYNAK SEÇİLMEMİŞ HİZMETLER ---------------- */
  // Trafik için henüz veri sağlayıcısı yok.
  // Uydurma veri göstermek yerine dürüst boş durum.
  return shell(<NoProvider dict={dict} />);
}
