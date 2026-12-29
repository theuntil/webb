"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSozlesme } from "@/components/site/SozlesmeSaglayici";
import Link from "next/link";
import { href, type Locale } from "@/i18n/config";
import Icon from "@/components/ui/Icon";
import { useSonDakikaTur } from "./sd-tur";
import { formatTime } from "@/lib/format";

export interface SonDakikaOge {
  slug: string;
  title: string;
  /** ISO zaman damgası */
  zaman: string;
}

/**
 * SON DAKİKA ŞERİDİ
 *
 * Üstteki piyasa şeridiyle DÖNÜŞÜMLÜ çalışıyor (bkz.
 * `SeritDonusumlu`). Tasarım dili piyasa şeridiyle aynı: aynı
 * yükseklik, aynı yazı boyu, aynı renk değişkenleri — okur iki
 * şerit arasında geçişi "başka bir bileşen" gibi algılamıyor.
 *
 * ┌─ MASAÜSTÜ VE MOBİL AYNI ŞEY DEĞİL ⚠️ ─────────────────────┐
 * │ Masaüstünde yer var: beş haber yan yana, piyasa şeridiyle │
 * │ aynı teknikle sonsuz akıyor.                                │
 * │                                                              │
 * │ Mobilde tek satıra bir başlık bile zor sığıyor. Orada       │
 * │ TEK haber gösteriliyor; okur parmağıyla sağa sola          │
 * │ kaydırarak diğerlerini geziyor ve şerit her döndüğünde      │
 * │ sıradaki habere geçiyor.                                     │
 * │                                                              │
 * │ ⚠ KAYDIRMA JS İLE TAKLİT EDİLMİYOR.                        │
 * │ `scroll-snap` + yerel dokunma kaydırması kullanılıyor:      │
 * │ ivme, sınır esnemesi ve parmak takibi işletim sisteminin    │
 * │ kendi eğrisiyle geliyor. JS ile sürükleme dinlemek bunların │
 * │ hepsini yeniden yazmak demekti ve hiçbir zaman yerel kadar  │
 * │ akıcı olmuyor.                                               │
 * └──────────────────────────────────────────────────────────────┘
 */
/**
 * Başlık kısaltma.
 *
 * ┌─ BAŞLIKLAR TAM BASILIYORDU ⚠️ ─────────────────────────────┐
 * │ Şerit tek satır ve yüksekliği sabit. Uzun bir başlık       │
 * │ masaüstünde akışı gereksiz uzatıyor, mobilde ise satırı    │
 * │ tamamen dolduruyordu. Artık sınırı aşan başlık KELİME      │
 * │ ORTASINDAN değil, son tam kelimeden kesiliyor ve "…"       │
 * │ ekleniyor — yarım kelime okumayı zorlaştırıyor.            │
 * └──────────────────────────────────────────────────────────────┘
 */
function kisalt(metin: string, sinir: number): string {
  const m = (metin ?? "").trim();
  if (m.length <= sinir) return m;
  const kesik = m.slice(0, sinir);
  const bosluk = kesik.lastIndexOf(" ");
  /* Tek kelimelik uzun başlıkta boşluk yok; o zaman düz kes */
  const govde = bosluk > sinir * 0.6 ? kesik.slice(0, bosluk) : kesik;
  return `${govde.replace(/[\s.,;:–—-]+$/, "")}…`;
}

/** Masaüstünde bir başlık en fazla bu kadar karakter */
const SINIR_MASAUSTU = 58;
/*
 * ⚠ MOBİL SINIR KALDIRILDI — GERİ EKLEMEYİN.
 * Mobilde başlık CSS ile kesiliyor (`flex:1` + `minWidth:0` +
 * `textOverflow:ellipsis`): kesme noktası ekran genişliğine göre
 * kendiliğinden ayarlanıyor ve metin saate kadar uzanıyor.
 * Buraya sabit bir karakter sayısı koymak ÇİFTE KISALTMA yapıyor
 * ve sağda bol boşluk varken başlığı erken bitiriyordu.
 */
/**
 * Okur elle kaydırdıktan sonra otomatik ilerlemenin yeniden
 * devreye girmesi için beklenen süre.
 */
const ELLE_BIRAK_MS = 15000;

export default function SonDakikaSeridi({
  haberler, locale, etiket, hiz: hizProp, ilerle,
}: {
  haberler: SonDakikaOge[];
  locale: Locale;
  /** "SON DAKİKA" — dile göre */
  etiket: string;
  /** Bir haberin ekranda kalma süresi (saniye) — panelden */
  hiz: number;
  /**
   * Şerit her göründüğünde artan sayaç. Mobilde sıradaki habere
   * geçmek için kullanılıyor; masaüstünde yok sayılıyor.
   */
  ilerle: number;
}) {
  /*
   * ⚠ HIZ SÖZLEŞMEDEN, PROP YEDEK.
   *   Aynı HTML hem masaüstüne hem telefona gidiyor (sayfa
   *   önbellekte); sunucudan tek bir hız göndermek, iki cihaza
   *   aynı değeri dayatmak demekti. Sözleşme ikisini de
   *   taşıyor, `<html data-platform>` hangisinin geçerli
   *   olduğunu söylüyor.
   */
  const sozlesme = useSozlesme();
  const hiz = sozlesme?.sondakika.hiz_sn ?? hizProp;

  /*
   * Tur sayacı BAĞLAMDAN geliyor; `ilerle` özelliği yalnızca
   * geriye dönük uyumluluk için duruyor (sunucudan 0 gelir).
   * Bkz. `sd-tur.ts` — özellik klonlama neden çalışmıyordu.
   */
  const turBaglam = useSonDakikaTur();
  const ilerleGercek = Math.max(ilerle ?? 0, turBaglam);

  const [mobil, setMobil] = useState(false);
  const kap = useRef<HTMLDivElement | null>(null);
  const elle = useRef(false);
  const sira = useRef(0);

  /* ── Masaüstü akışı (rAF) ── */
  const akisRef = useRef<HTMLDivElement | null>(null);
  const konum = useRef(0);
  const oran = useRef(1);        // şu anki hız çarpanı (0…1)
  const hedefOran = useRef(1);   // gitmek istediğimiz çarpan

  /*
   * ┌─ CSS ANİMASYONU YUMUŞAK DURAMIYORDU ⚠️ ───────────────────┐
   * │ Akış `animation: tick …s linear infinite` ile çiziliyordu  │
   * │ ve masaüstünde imleç üstüne gelince DURMUYORDU bile.       │
   * │                                                              │
   * │ `animation-play-state` eklemek de çözüm değil: o özellik   │
   * │ İKİLİ — ya tam hız ya tam duruş. Okur şeridin üstüne       │
   * │ geldiğinde yazı yerinde çakılıp kalıyor, bu da sert ve     │
   * │ bozuk duruyor.                                               │
   * │                                                              │
   * │ Akış artık rAF ile çiziliyor. Hız çarpanı hedefe ÜSTEL     │
   * │ yumuşamayla yaklaşıyor, yani şerit frene basmış gibi       │
   * │ yavaşlayıp duruyor ve imleç çekilince aynı yumuşaklıkla    │
   * │ tekrar hızlanıyor.                                           │
   * └──────────────────────────────────────────────────────────────┘
   *
   * ⚠ HOOK MOBİL `return`'ÜN ÜSTÜNDE. Bileşen mobilde erken
   *   dönüyor; hook aşağıda olsaydı koşullu çağrılır ve React'in
   *   hook sırası bozulurdu.
   *
   * ⚠ HIZIN ANLAMI DEĞİŞMEDİ. Eski animasyon yarım izi
   *   `hiz × kopya` saniyede alıyordu; buradaki piksel hızı da
   *   aynı orandan hesaplanıyor, böylece paneldeki ayar eskisiyle
   *   birebir aynı şeyi ifade ediyor.
   */
  useEffect(() => {
    if (mobil) return;
    const el = akisRef.current;
    if (!el) return;

    const az = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (az.matches) { el.style.transform = ""; return; }

    const bolum = Math.max(1, hiz) * Math.max(1, Math.ceil(10 / Math.max(1, haberler.length)));
    let kare = 0;
    let son = performance.now();

    const adim = (simdi: number) => {
      /* Sekme arkadayken dt büyür; sıçramasın diye tavan var */
      const dt = Math.min(0.05, (simdi - son) / 1000);
      son = simdi;

      /*
       * Üstel yumuşama: ~120 ms zaman sabiti.
       *
       * ⚠ EŞİĞE OTURTULUYOR. Üstel yaklaşma hedefe ASLA tam
       *   ulaşmaz; ölçüldü, imleç üstünde yarım saniye sonra
       *   hâlâ 5 px/sn sürünüyordu. Göz bunu "tam durmadı" diye
       *   okuyor. %1'in altına inince sıfıra oturuyor, %99'u
       *   geçince de tam hıza.
       */
      oran.current += (hedefOran.current - oran.current) * (1 - Math.exp(-dt / 0.12));
      if (Math.abs(hedefOran.current - oran.current) < 0.01) {
        oran.current = hedefOran.current;
      }

      const yari = el.scrollWidth / 2;
      if (yari > 0) {
        konum.current -= (yari / bolum) * oran.current * dt;
        if (-konum.current >= yari) konum.current += yari;
        el.style.transform = `translate3d(${konum.current}px,0,0)`;
      }
      kare = requestAnimationFrame(adim);
    };

    kare = requestAnimationFrame(adim);
    return () => cancelAnimationFrame(kare);
  }, [mobil, hiz, haberler.length]);

  /*
   * ⚠ SUNUCUDA MASAÜSTÜ VARSAYILIYOR.
   * `matchMedia` yalnızca tarayıcıda var. Mobil düzen doğrudan
   * varsayılsaydı masaüstünde ilk boyamada yanlış düzen çizilip
   * sonra düzelirdi (göz kırpması). İki düzenin yüksekliği aynı
   * olduğu için geçişte kayma olmuyor.
   */
  useEffect(() => {
    const s = window.matchMedia("(max-width: 1023px)");
    const oku = () => setMobil(s.matches);
    oku();
    s.addEventListener("change", oku);
    return () => s.removeEventListener("change", oku);
  }, []);

  /* Şerit döndüğünde sıradaki habere kaydır (yalnızca mobil) */
  useEffect(() => {
    if (!mobil || ilerleGercek === 0) return;
    const k = kap.current;
    if (!k || haberler.length < 2) return;

    /*
     * ⚠ OKUR ELLE KAYDIRDIYSA KARIŞMIYORUZ.
     * Kendi başlığını okuyan birini otomatik olarak başka
     * habere atmak sinir bozucu.
     *
     * ┌─ AMA BAYRAK HİÇ SIFIRLANMIYORDU ⚠️ ────────────────────┐
     * │ Yorumda "bir tur sonra yine kendi sırasına döner"      │
     * │ yazıyordu; kodda bunu yapan hiçbir satır YOKTU.        │
     * │ Okur bir kez dokunduğunda otomatik ilerleme O SAYFA    │
     * │ AÇIK KALDIĞI SÜRECE kapanıyordu. Yayında bildirilen    │
     * │ "mobilde haberler değişmiyor, gidip geldikten sonra    │
     * │ da değişmiyor" tam olarak buydu.                        │
     * │                                                          │
     * │ Artık dokunuştan 15 sn sonra bayrak kendiliğinden      │
     * │ düşüyor (`elleDokundu` içindeki zamanlayıcı).          │
     * └──────────────────────────────────────────────────────────┘
     */
    if (elle.current) return;

    /*
     * ⚠ SIRA GERÇEK KAYDIRMA KONUMUNDAN OKUNUYOR.
     * Sayaç körlemesine artırılıyordu; okur elle kaydırdıysa
     * sayaç ile ekrandaki haber birbirini tutmuyor ve şerit
     * geri sıçrıyordu. Konum ölçülüp ondan ilerleniyor.
     */
    const simdiki = k.clientWidth > 0
      ? Math.round(k.scrollLeft / k.clientWidth)
      : sira.current;
    sira.current = (simdiki + 1) % haberler.length;

    /*
     * ┌─ "KAYARAK ANİDEN GEÇİYOR" ⚠️ ──────────────────────────────┐
     * │ Burada `behavior: "smooth"` vardı ve şu şikâyeti üretiyordu:│
     * │ piyasadan son dakikaya geçerken şerit gözle görülür biçimde │
     * │ kayıyor, üstelik birkaç haber ileri atlamış gibi duruyordu. │
     * │                                                               │
     * │ SEBEP — ZAMANLAMA: bu ilerleme, `SeritDonusumlu` katmanı     │
     * │ çapraz soldururken (260 ms) tetikleniyor. Yumuşak kaydırma   │
     * │ 300–500 ms sürüyor, yani kayma TAM DA katman belirirken      │
     * │ ekranda oluyor. Okur iki hareketi üst üste görüyor:          │
     * │ solma + kayma. "Bozuk" hissi buradan geliyor.                 │
     * │                                                               │
     * │ SEBEP — SIÇRAMA: konum `scrollLeft / clientWidth` ile        │
     * │ okunuyor. Önceki yumuşak kaydırma HENÜZ BİTMEDİYSE bu ölçüm  │
     * │ ara bir noktayı okuyor ve `+1` beklenenden ileriye düşüyor — │
     * │ "1. haberden 5. habere atladı" tam olarak bu.                 │
     * │                                                               │
     * │ ÇÖZÜM: anında konumlan. Katman zaten GÖRÜNMEZ ya da          │
     * │ solmakta olduğu için hareketin görülmesine gerek yok; okur   │
     * │ yalnızca yeni başlığın belirdiğini görüyor. Ölçüm de her     │
     * │ zaman tam bir haber sınırından okunduğu için sıçrama bitiyor.│
     * │                                                               │
     * │ ⚠ "smooth" GERİ EKLENMESİN. Tek başına güzel görünen o       │
     * │   seçenek, çapraz solmayla ÜST ÜSTE binince bozuluyor.       │
     * │   Okur elle kaydırdığında zaten parmağının kendi yumuşak     │
     * │   kaydırması var; burası otomatik geçiş yolu.                 │
     * └───────────────────────────────────────────────────────────────┘
     */
    k.scrollTo({ left: k.clientWidth * sira.current, behavior: "auto" });
  }, [ilerleGercek, mobil, haberler.length]);

  /* Dokunuştan sonra otomatik ilerlemeyi geri açan zamanlayıcı */
  const birakZaman = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elleDokundu = useCallback(() => {
    elle.current = true;
    if (birakZaman.current) clearTimeout(birakZaman.current);
    birakZaman.current = setTimeout(() => { elle.current = false; }, ELLE_BIRAK_MS);
  }, []);

  useEffect(() => () => {
    if (birakZaman.current) clearTimeout(birakZaman.current);
  }, []);

  /*
   * ┌─ SAAT DİLİMİ SABİT ⚠️ ─────────────────────────────────────┐
   * │ ÖLÇÜLEN SORUN: üretimde sayfa açılışında React #418        │
   * │ ("server rendered text didn't match") ve ardından yüzlerce │
   * │ `Cannot read properties of null (reading 'parentNode')`.   │
   * │                                                              │
   * │ Burada `toLocaleTimeString` SAAT DİLİMİ VERİLMEDEN         │
   * │ çağrılıyordu: sunucu kendi dilimini (Europe/Istanbul),     │
   * │ tarayıcı OKURUN dilimini kullanıyor. Yurt dışındaki bir    │
   * │ okurda sunucu "17:05" basıyor, hydration "15:05" diyor ve  │
   * │ React tüm ağacı atıp yeniden kuruyordu.                     │
   * │                                                              │
   * │ Şerit HER SAYFADA olduğu için hata her açılışta çıkıyordu. │
   * │                                                              │
   * │ ⚠ `formatTime` zaten Europe/Istanbul'a sabitli — haber     │
   * │   saati okurun değil, haberin saati.                        │
   * └──────────────────────────────────────────────────────────────┘
   */
  const saat = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return formatTime(iso, locale);
  };

  if (haberler.length === 0) return null;

  /* ── Sol baştaki "SON DAKİKA" damgası — iki düzende de aynı ── */
  const Damga = () => (
    <span
      style={{
        flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5,
        fontSize: 10, fontWeight: 800, letterSpacing: ".06em",
        color: "var(--son-dakika)", textTransform: "uppercase",
      }}
    >
      {/* Yanıp sönen nokta: hareket dikkat çekiyor, metin kısa kalıyor */}
      <span
        aria-hidden
        style={{
          width: 6, height: 6, borderRadius: 999, background: "var(--son-dakika)",
          animation: "pulse 1.6s ease-in-out infinite",
        }}
      />
      {etiket}
    </span>
  );

  /* ═══ MOBİL: tek haber, parmakla kaydırılabilir ═══ */
  if (mobil) {
    /*
     * ⚠ KENAR BOŞLUĞU BURADA, KAPSAYICIDA DEĞİL.
     * Dolgu önce Header'daki ortak satırdaydı ve piyasa şeridi de
     * onu alıyordu; kayan bir akış için bu yanlıştı. Boşluk artık
     * yalnızca son dakikaya ait — "SON DAKİKA" damgası logoyla
     * aynı hizadan başlıyor, piyasa şeridi ise kenardan kenara
     * akıyor.
     */
    /*
     * ⚠ `data-hiz` MOBİLDE DE BASILIYOR.
     *   Masaüstü dalında vardı, mobil dalında yoktu; sözleşmenin
     *   telefona doğru hızı verdiğini sınayan test "YOK" alıyordu.
     *   Değer ekranda görünmüyor, yalnızca ölçüm için.
     */
    return (
      <div data-son-dakika="mobil" data-hiz={hiz} data-ilerle={ilerleGercek}
        style={{ display: "flex", alignItems: "center", gap: 9,
          padding: "6px 0", paddingInline: "var(--gut)", maxHeight: 40 }}>
        <Damga />
        <div
          ref={kap}
          data-sd-kaydir
          data-hide-sb
          onPointerDown={elleDokundu}
          onTouchStart={elleDokundu}
          style={{
            flex: 1, minWidth: 0, display: "flex",
            overflowX: "auto", scrollSnapType: "x mandatory",
            /* iOS'ta ivmeli kaydırma */
            WebkitOverflowScrolling: "touch",
            overscrollBehaviorX: "contain",
          }}
        >
          {haberler.map((h) => (
            <Link
              key={h.slug}
              href={`${href(locale, "news")}/${h.slug}`}
              style={{
                flex: "0 0 100%", scrollSnapAlign: "start", minWidth: 0,
                display: "flex", alignItems: "center", gap: 8,
                /* ⚠ 11.5 idi; piyasa şeridi 11 kullanıyor. İki şerit
                   dönüşümlü göründüğü için yarım punto fark bile
                   "yazı zıpladı" gibi duruyordu. */
                fontSize: 11, fontWeight: 600, color: "var(--mu)",
                textDecoration: "none",
              }}
            >
              {/*
                ── MOBİL SIRA: BAŞLIK · SAAT · OK ──

                ┌─ ÖNCE SAAT BAŞTAYDI ⚠️ ───────────────────────────┐
                │ Sıra "saat · başlık · ok" idi. Saat her haberde   │
                │ farklı genişlikte olduğu için başlık her kaydırma │
                │ sonrası BAŞKA bir noktadan başlıyor, göz          │
                │ "zıpladı" diye okuyordu.                           │
                │                                                     │
                │ Yeni sıra: başlık solda sabit başlıyor, saat ve    │
                │ ok sağda. Her haberde aynı hizadan okunuyor.      │
                └─────────────────────────────────────────────────────┘

                ⚠ OK HER ZAMAN EN SONDA, METİNDEN BAĞIMSIZ.
                Başlık `flex: 1` + `minWidth: 0` ile kısalıyor; saat
                ve ok `flexShrink: 0` olduğu için asla ezilmiyor ve
                yerleri başlığın uzunluğuna göre KAYMIYOR.

                ⚠ SAAT SABİT GENİŞLİKTE. `tabular-nums` rakamları
                eşitliyor, `minWidth` ise "9:05" ile "23:45"in aynı
                yeri kaplamasını sağlıyor — saat artık oynamıyor.
              */}
              <span
                style={{
                  flex: 1, minWidth: 0, overflow: "hidden",
                  textOverflow: "ellipsis", whiteSpace: "nowrap",
                  color: "var(--tx)",
                }}
              >
                {/*
                  ┌─ KARAKTER SINIRI KALDIRILDI ⚠️ ──────────────────┐
                  │ Burada `kisalt(h.title, 46)` vardı ve başlık     │
                  │ gereğinden çok erken bitiyordu. ÇİFTE KISALTMA   │
                  │ yapılıyordu:                                       │
                  │                                                     │
                  │  1. CSS zaten kesiyor — bu `span` `flex:1` +      │
                  │     `minWidth:0` + `textOverflow:ellipsis` ile    │
                  │     saate kadar olan boşluğun TAMAMINI kullanıp   │
                  │     tam orada "…" koyuyor.                         │
                  │  2. Üstüne bir de 46 karakterde kesiliyordu.      │
                  │                                                     │
                  │ Sonuç: sağda bol boşluk varken metin erken        │
                  │ bitiyordu. CSS sınırı ekrana göre uyarlanıyor,    │
                  │ sabit sayı uyarlanmıyor — doğru olan CSS.         │
                  │                                                     │
                  │ ⚠ OK VE SAATLE ARASINDA BOŞLUK KORUNUYOR:        │
                  │   üst satırdaki `gap: 8` metni onlara             │
                  │   yapıştırmıyor.                                    │
                  │                                                     │
                  │ ⚠ MASAÜSTÜNDE SINIR DURUYOR (satır 395): orada   │
                  │   şerit `width: max-content` ile yatay akıyor,    │
                  │   kesecek bir kap yok; sınır olmazsa akış         │
                  │   uzayıp okunamaz hâle geliyor.                    │
                  └─────────────────────────────────────────────────────┘
                */}
                {h.title}
              </span>
              <time
                dateTime={h.zaman}
                style={{
                  flexShrink: 0, fontWeight: 700, color: "var(--mu)",
                  fontVariantNumeric: "tabular-nums",
                  minWidth: "5ch", textAlign: "end",
                }}
              >
                {saat(h.zaman)}
              </time>
              {/* Habere gidileceğini gösteren ok — her zaman en sağda */}
              <span aria-hidden style={{ flexShrink: 0, lineHeight: 0, color: "var(--mu)" }}>
                <Icon name="chevronRight" size={13} strokeWidth={2.4} />
              </span>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  /* ═══ MASAÜSTÜ: beş haber, piyasa şeridiyle aynı sonsuz akış ═══ */
  /*
   * Liste ekranı doldurmaya yetmezse çoğaltılıyor ve süre kopya
   * sayısıyla çarpılıyor — piyasa şeridindeki aynı mantık, aynı
   * sebeple (bkz. `TickerBar`).
   */
  const kopya = Math.max(1, Math.ceil(10 / haberler.length));
  const uzun = Array.from({ length: kopya }, () => haberler).flat();

  const Satir = ({ gizli = false }: { gizli?: boolean }) => (
    <div
      aria-hidden={gizli || undefined}
      style={{
        display: "flex", gap: 22, paddingInlineEnd: 22,
        fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
      }}
    >
      {uzun.map((h, i) => (
        <Link
          key={`${h.slug}-${i}-${gizli ? "b" : "a"}`}
          href={`${href(locale, "news")}/${h.slug}`}
          style={{
            display: "inline-flex", alignItems: "center", gap: 7,
            color: "var(--mu)", textDecoration: "none",
          }}
        >
          <time
            dateTime={h.zaman}
            style={{ fontWeight: 700, color: "var(--son-dakika)", fontVariantNumeric: "tabular-nums" }}
          >
            {saat(h.zaman)}
          </time>
          <span style={{ color: "var(--tx)" }}>{kisalt(h.title, SINIR_MASAUSTU)}</span>
          <span aria-hidden style={{ lineHeight: 0, color: "var(--mu)" }}>
            <Icon name="chevronRight" size={12} strokeWidth={2.4} />
          </span>
        </Link>
      ))}
    </div>
  );

  return (
    <div
      data-son-dakika="masaustu"
      onMouseEnter={() => { hedefOran.current = 0; }}
      onMouseLeave={() => { hedefOran.current = 1; }}
      /* ⚠ Kenar boşluğu burada — gerekçe mobil düzende yazılı */
      style={{ display: "flex", alignItems: "center", gap: 10,
        padding: "6px 0", paddingInline: "var(--gut)", maxHeight: 40 }}
    >
      <Damga />
      <div data-hide-sb style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
        <div
          ref={akisRef}
          data-sd-akis
          data-hiz={hiz}
          style={{ display: "flex", width: "max-content", willChange: "transform" }}
        >
          <Satir />
          <Satir gizli />
        </div>
      </div>
    </div>
  );
}
