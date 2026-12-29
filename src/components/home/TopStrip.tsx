import { href as yolYap, serviceHref, type Locale, haberYolu, dilEtiketi } from "@/i18n/config";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Quote, Article } from "@/lib/types";
import type { PrayerTimes } from "@/lib/services";
import type { Match } from "@/lib/sports";
import type { DutyResult } from "@/lib/pharmacy";
import { formatNumber } from "@/lib/format";
import { fiyatBasamak } from "@/lib/piyasa/sembol";
import { pickImage } from "@/lib/media";
import Icon from "@/components/ui/Icon";
import CocukKapak from "@/components/site/CocukKapak";
import AlanGrafik from "./AlanGrafik";
import SeritKart from "./SeritKart";
import { NamazKartIcerik, NamazPanel, RamazanKartIcerik, type NamazMetinleri } from "./NamazSerit";
import Link from "next/link";

/**
 * HERO ÜSTÜ HİZMET ŞERİDİ
 *
 * Sıra bilinçli: MAÇ → NÖBETÇİ ECZANE → PİYASA → NAMAZ → VİDEO.
 * Maç ve eczane en çok bakılan iki bilgi; eczane ayrıca acil bir
 * ihtiyaç, o yüzden öne alındı.
 *
 * Eczane, namaz ve hava seçili şehre bağlıdır (site geneli).
 * Veri gelmeyen kart hiç basılmaz — boş kutu göstermek yerine
 * şeridi daraltmak doğru.
 *
 * ┌─ 43: HER KARTIN AYRINTI PANELİ ⚠️ ───────────────────────────┐
 * │ Okur: "tek bir veri gösterilmesin; kartın üstüne gelince     │
 * │ alta doğru panel açılsın (Yahoo'daki gibi)". Kart şeritte    │
 * │ aynı sadelikte; üstüne gelince (dokunmatikte dokununca)       │
 * │ ayrıntısı açılıyor: piyasada TÜM semboller, namazda altı      │
 * │ vakit ve sıradaki, eczanede liste, maçta haftanın maçları,    │
 * │ videoda son videolar. Davranış `SeritKart`ta.                 │
 * └──────────────────────────────────────────────────────────────┘
 */
export default function TopStrip({
  locale, dict, quotes, prayer, videolar, match, duty, ramazan = false,
}: {
  /** 51: ramazan modu — namaz kartı şeridin BAŞINDA, iftara / sahura kalan süreyle */
  ramazan?: boolean;
  locale: Locale;
  dict: Dictionary;
  /** Paneldeki tüm semboller (çözülebilenler, panel sırasıyla) */
  quotes: Quote[];
  prayer: PrayerTimes | null;
  /** İlki kartta, hepsi panelde */
  videolar: Article[];
  /** En son oynanan ya da sıradaki maç ve o haftanın maçları — Skor API'sinden */
  match: { match: Match; league: string; label: "result" | "upcoming"; hafta: Match[] } | null;
  /** Seçili şehrin nöbetçi eczaneleri */
  duty: DutyResult | null;
}) {
  const t = dict.serit;
  const items: React.ReactNode[] = [];
  const prayerLabel = (k: string) =>
    (dict.services as unknown as Record<string, string>)[k] ?? k;

  /* ---- 1) MAÇ ---- */
  if (match) {
    const { match: m, league, label, hafta } = match;
    const takim = (tm: Match["home"], score: number | null) => (
      <span className="kb-serit-satir kb-serit-satir--takim">
        {tm.logo ? <img src={tm.logo} alt="" loading="lazy" className="kb-serit-logo" /> : null}
        <span className="kb-serit-ad">{tm.name}</span>
        <b className="kb-serit-deger">{score ?? "—"}</b>
      </span>
    );
    items.push(
      <SeritKart
        key="mt"
        href={serviceHref(locale, "scores")}
        etiket={`${league} · ${m.week}. ${dict.srv.week}`}
        tumuEtiket={t.skorTumu}
        panel={
          <div className="kb-sp">
            <div className="kb-sp-bas">
              <span className="kb-sp-baslik">{league}</span>
              <span className="kb-sp-alt">{m.week}. {dict.srv.week} · {label === "result" ? dict.srv.result : dict.srv.upcoming}</span>
            </div>
            {/* 44: panel kart genişliğinde — her maç iki satır (ev sahibi / konuk), skor sağda */}
            <ul className="kb-sp-liste">
              {hafta.map((x) => (
                <li key={x.id} className="kb-sp-mac" data-one={x.id === m.id ? "" : undefined}>
                  {([[x.home, x.homeScore], [x.away, x.awayScore]] as const).map(([tm, skor], i) => (
                    <span key={i} className="kb-sp-takim">
                      {tm.logo ? <img src={tm.logo} alt="" loading="lazy" /> : <span className="kb-sp-takim-bos" aria-hidden />}
                      <span className="kb-sp-takim-ad">{tm.name}</span>
                      <b className="kb-sp-skor">{x.played ? (skor ?? "–") : "–"}</b>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        }
      >
        <span className="kb-serit-govde">
          <span className="kb-serit-ust">
            {league} · {m.week}. {dict.srv.week} · {label === "result" ? dict.srv.result : dict.srv.upcoming}
          </span>
          {takim(m.home, m.homeScore)}
          {takim(m.away, m.awayScore)}
        </span>
      </SeritKart>,
    );
  }

  /* ---- 2) NÖBETÇİ ECZANE ---- */
  if (duty && duty.pharmacies.length > 0) {
    const first = duty.pharmacies[0];
    const yer = [duty.il, duty.ilce].filter(Boolean).join(" · ");
    items.push(
      <SeritKart
        key="ph"
        href={serviceHref(locale, "pharmacy")}
        etiket={`${dict.srv.pharmacy}${duty.il ? ` · ${duty.il}` : ""}`}
        tumuEtiket={t.eczaneTumu}
        panel={
          <div className="kb-sp">
            <div className="kb-sp-bas">
              <span className="kb-sp-baslik">{yer || dict.srv.pharmacy}</span>
              <span className="kb-sp-alt">{t.eczaneSayi.replace("{n}", String(duty.pharmacies.length))}</span>
            </div>
            <ul className="kb-sp-liste">
              {duty.pharmacies.slice(0, 6).map((p) => (
                <li key={p.id} className="kb-sp-eczane">
                  <span className="kb-sp-eczane-yazi">
                    <span className="kb-sp-ad">{p.ad}</span>
                    <span className="kb-sp-not">{[p.ilce, p.adres].filter(Boolean).join(" · ")}</span>
                  </span>
                  {p.telefon ? (
                    <a className="kb-sp-ara" href={`tel:${p.telefon.replace(/[^\d+]/g, "")}`} aria-label={`${dict.srv.call}: ${p.ad}`}>
                      <Icon name="phone" size={15} strokeWidth={1.9} />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
            {duty.pharmacies.length > 6 ? (
              <p className="kb-sp-dipnot">{t.dahaFazla.replace("{n}", String(duty.pharmacies.length - 6))}</p>
            ) : null}
          </div>
        }
      >
        <span className="kb-serit-simge" data-ton="kirmizi"><Icon name="cross" size={18} strokeWidth={1.8} /></span>
        <span className="kb-serit-govde">
          <span className="kb-serit-ust">{dict.srv.pharmacy}{duty.il ? ` · ${duty.il}` : ""}</span>
          <span className="kb-serit-satir"><span className="kb-serit-ad">{first.ad}</span></span>
          <span className="kb-serit-not">
            {duty.pharmacies.length > 1 ? `${first.ilce} · +${duty.pharmacies.length - 1}` : first.ilce}
          </span>
        </span>
      </SeritKart>,
    );
  }

  /* ---- 3) PİYASA ---- */
  const quote = quotes[0];
  if (quote) {
    const up = quote.changePercent >= 0;
    items.push(
      <SeritKart
        key="mk"
        href={serviceHref(locale, "markets")}
        etiket={dict.services.markets}
        tumuEtiket={t.piyasaTumu}
        panel={
          <div className="kb-sp">
            <div className="kb-sp-bas">
              <span className="kb-sp-baslik">{dict.services.markets}</span>
              <span className="kb-sp-alt">{t.gunluk}</span>
            </div>
            <ul className="kb-sp-liste">
              {/* 64: açılır listede ilk 12 değer (seçilebilen değer sayısı arttı; tamamı Piyasalar sayfasında) */}
              {quotes.slice(0, 12).map((q) => {
                const yukari = q.changePercent >= 0;
                return (
                  <li key={q.key} className="kb-sp-satir kb-sp-satir--piyasa">
                    <span className="kb-sp-ad">{q.label}</span>
                    <span className="kb-sp-deger">{formatNumber(q.value, locale, fiyatBasamak(q.value))}</span>
                    <span className="kb-sp-yuzde" data-yon={yukari ? "yukari" : "asagi"}>
                      {yukari ? "+" : "−"}{formatNumber(Math.abs(q.changePercent), locale, 2)}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        }
      >
        {/*
          44: Wise düzeni — soldaki simge ve "· 7" sayacı kalktı; sembol, büyük
          değer ve günün yüzdesi solda, sağda yumuşak alan grafiği (yön
          renginde). ⚠ Renk yönü izliyor: yüzde ve grafik aynı şeyi söylüyor.
        */}
        <span className="kb-serit-govde kb-serit-govde--pz">
          <span className="kb-serit-ust">{dict.services.markets}</span>
          <span className="kb-serit-pz-ad">{quote.label}</span>
          <span className="kb-serit-pz-alt">
            <b className="kb-serit-pz-deger">{formatNumber(quote.value, locale, fiyatBasamak(quote.value))}</b>
            <span className="kb-serit-pz-yuzde" data-yon={up ? "yukari" : "asagi"}>
              {up ? "+" : "−"}{formatNumber(Math.abs(quote.changePercent), locale, 2)}%
            </span>
          </span>
        </span>
        {/* Seri yalnız döviz sembollerinde var; yoksa grafik çizilmez */}
        {quote.spark && quote.spark.length > 1 ? (
          <span className="kb-serit-grafik">
            <AlanGrafik points={quote.spark} yukari={up} kimlik={quote.key} />
          </span>
        ) : null}
      </SeritKart>,
    );
  }

  /* ---- 4) NAMAZ ---- */
  if (prayer && prayer.times.length > 0) {
    const m: NamazMetinleri = {
      baslik: dict.services.prayer,
      sehir: prayer.city,
      etiketler: Object.fromEntries(prayer.times.map((x) => [x.key, prayerLabel(x.key)])),
      yarin: dict.srv.tomorrow,
      siradaki: dict.services.next,
      kalanSaat: t.kalanSaat,
      kalanDk: t.kalanDk,
    };
    const kart = (
      <SeritKart
        key="pr"
        href={serviceHref(locale, "prayer")}
        etiket={`${dict.services.prayer} · ${prayer.city}`}
        tumuEtiket={t.namazTumu}
        panel={<NamazPanel times={prayer.times} yarinImsak={prayer.yarinImsak} dil={dilEtiketi(locale)} m={m} />}
      >
        <span className="kb-serit-simge" data-ton={ramazan ? "yesil" : "mavi"}><Icon name="mosque" size={18} strokeWidth={1.8} /></span>
        {ramazan ? (
          <RamazanKartIcerik times={prayer.times} yarinImsak={prayer.yarinImsak}
            m={{ sehir: prayer.city, iftaraKalan: t.iftaraKalan, sahuraKalan: t.sahuraKalan, iftar: t.iftar, sahur: t.sahur }} />
        ) : (
          <NamazKartIcerik times={prayer.times} yarinImsak={prayer.yarinImsak} m={m} />
        )}
      </SeritKart>
    );
    /* 51: ramazan modunda en başta; değilse sıradaki yerinde */
    if (ramazan) items.unshift(kart); else items.push(kart);
  }

  /* ---- 5) VİDEO ---- */
  const video = videolar[0];
  if (video) {
    const img = pickImage(video.cover, "thumb", video.cover_url);
    items.push(
      <SeritKart
        key="vd"
        href={haberYolu(locale, video.slug, video.category_slug)}
        etiket={dict.home.videoNews}
        tumuEtiket={t.videoTumu}
        tumuHref={yolYap(locale, "video")}
        panel={
          <div className="kb-sp">
            {videolar.slice(0, 3).map((v, i) => {
              const g = pickImage(v.cover, i === 0 ? "card" : "thumb", v.cover_url);
              return (
                <Link key={v.id} href={haberYolu(locale, v.slug, v.category_slug)} className={i === 0 ? "kb-sp-video" : "kb-sp-video kb-sp-video--kucuk"}>
                  <span className="kb-sp-video-gorsel">
                    {g ? <img src={g} alt="" loading="lazy" /> : <VarsayilanGorsel />}
                    <CocukKapak guvenli={v.cocuk_guvenli} kucuk={i > 0} />
                    <span className="kb-sp-oynat" aria-hidden><Icon name="play" size={i === 0 ? 18 : 12} strokeWidth={2} /></span>
                  </span>
                  <span className="kb-sp-video-baslik">{v.title}</span>
                </Link>
              );
            })}
          </div>
        }
      >
        <span className="kb-serit-govde">
          <span className="kb-serit-ust">{dict.home.videoNews}</span>
          <span className="kb-serit-baslik">{video.title}</span>
        </span>
        <span className="kb-serit-kapak">
          {img ? <img src={img} alt="" loading="lazy" /> : <VarsayilanGorsel />}
          {/* Çocuk modunda uygunsuz haberin kapağı buzlanıyor */}
          <CocukKapak guvenli={video.cocuk_guvenli} kucuk />
        </span>
      </SeritKart>,
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="kb-serit" data-hide-sb>
      {items}
    </div>
  );
}
