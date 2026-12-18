"use client";
import { useEffect, useState } from "react";
import UygulamaKarti, { type UygulamaAyar } from "@/components/reels/UygulamaKarti";
import { useSozluk } from "@/i18n/SozlukBaglami";

/* ══════════════════════════════════════════════════════════════
   /app SAYFASI

   ┌─ REELS'TEKİ TANITIM KARTININ BİREBİR AYNISI ⚠️ ─────────────┐
   │ Burada ÖNCE ayrı bir tasarım vardı (`UygulamaSayfasi`):     │
   │ mağaza düğmelerinin yazısı yoktu, düzen reels'tekinden      │
   │ farklıydı ve aynı veriyi ikinci bir bileşen yeniden         │
   │ yorumluyordu — yani iki yerde iki ayrı görünüm, iki ayrı    │
   │ hata kaynağı.                                                 │
   │                                                                │
   │ Artık sayfa, akışta her üç haberde bir çıkan kartın         │
   │ TAM OLARAK AYNISINI basıyor: aynı bileşen, aynı veri,       │
   │ aynı mobil/masaüstü kırılımı. Tasarım bir yerde düzelince   │
   │ ikisinde birden düzeliyor.                                    │
   │                                                                │
   │ ⚠ YENİ AYAR EKLENMİYOR. Veri zaten panelde tanımlı          │
   │   `app_*` ayarlarından geliyor; sayfa onları olduğu gibi    │
   │   alıyor.                                                      │
   └──────────────────────────────────────────────────────────────┘

   ⚠ SAYFA TAM SADE: header, footer ve alt sekme çubuğu yok.
   Kırılımı `middleware.ts` içindeki `page/app` satırı yapıyor.
   ══════════════════════════════════════════════════════════════ */

export default function AppSayfasi({
  ayar, anaSayfa, otomatikYonlendir,
}: {
  ayar: UygulamaAyar;
  anaSayfa: string;
  /** Cihaza göre mağazaya otomatik git (ayarlardan açılıp kapanıyor) */
  otomatikYonlendir: boolean;
}) {
  const d = useSozluk();
  /*
   * ⚠ EŞİKLER REELS İLE AYNI.
   * `ReelsAkis` 760 ve 1100 kullanıyor; kart o iki duruma göre
   * yazılmış. Burada başka bir eşik seçmek kartı tasarlandığı
   * düzenin dışında çizdirirdi.
   */
  const [mobil, setMobil] = useState<boolean | null>(null);
  const [dar, setDar] = useState(false);

  /*
   * ┌─ SAYFA MODU SINIFI ⚠️ ─────────────────────────────────────┐
   * │ ÖLÇÜLEN İKİ SORUN — ikisinin de kaynağı ortak gövde CSS'i: │
   * │                                                              │
   * │ 1) `body { padding-bottom: 62px }` (mobil sekme çubuğu için)│
   * │    bu sayfada da duruyordu. Çubuk burada GİZLİ olduğu için  │
   * │    o 62 px boş kalıyor, gövdenin BEYAZ zemini oradan        │
   * │    görünüyordu. Ölçüm (390×844, açık tema):                 │
   * │      ekran=844  belge=906  body zemini=rgb(255,255,255)     │
   * │      kart zemini=rgb(11,12,14)                               │
   * │    Yani kartın altında 62 px beyaz şerit + 62 px'lik bir    │
   * │    kaydırma payı. Telefonda yukarı/aşağı çekince (lastik    │
   * │    etkisi) aynı beyaz hem ÜSTTE hem ALTTA görünüyordu —     │
   * │    kullanıcının bildirdiği tam olarak bu.                   │
   * │                                                              │
   * │ 2) Kart 760–1100 px arasında da KOYU dalını çiziyor         │
   * │    (`mobil || dar`), ama sarmalayıcı yalnızca `mobil`e      │
   * │    bakıyordu: o aralıkta koyu kart açık zeminin üstünde     │
   * │    kalıyordu. Eşik artık kartla aynı.                       │
   * │                                                              │
   * │ `kb-reels-modu` ile aynı kalıp: kırılımı ara katmandaki     │
   * │ bayrağa değil, kökteki sınıfa bağlıyoruz — sayfa içi        │
   * │ gezinmede ortak yerleşim yeniden kurulmuyor ve bayrak eski  │
   * │ değerinde kalıyor.                                            │
   * └──────────────────────────────────────────────────────────────┘
   */
  useEffect(() => {
    const kok = document.documentElement;
    kok.classList.add("kb-app-modu");
    return () => kok.classList.remove("kb-app-modu");
  }, []);

  useEffect(() => {
    const mobilMq = window.matchMedia("(max-width: 760px)");
    const darMq = window.matchMedia("(max-width: 1100px)");
    const olc = () => {
      setMobil(mobilMq.matches);
      setDar(!mobilMq.matches && darMq.matches);
    };
    olc();
    mobilMq.addEventListener("change", olc);
    darMq.addEventListener("change", olc);
    return () => {
      mobilMq.removeEventListener("change", olc);
      darMq.removeEventListener("change", olc);
    };
  }, []);

  /*
   * ┌─ OTOMATİK YÖNLENDİRME ⚠️ ──────────────────────────────────┐
   * │ Okur QR'dan ya da bağlantıdan geliyor; amacı uygulamayı   │
   * │ indirmek. 5 saniye sonra cihazına uygun mağazaya          │
   * │ gönderiliyor.                                               │
   * │                                                              │
   * │ ⚠ SAYFA YİNE DE TAM ÇİZİLİYOR. Yönlendirme engellenirse   │
   * │   (tarayıcı izin vermedi, mağaza adresi tanımsız) okur     │
   * │   boş ekranla kalmıyor, karttaki düğmeye kendisi basıyor. │
   * │                                                              │
   * │ ⚠ GERİ TUŞU KORUNUYOR: `replace` değil `assign`           │
   * │   kullanılmıyor — yönlendirme `location.href` ile, yani    │
   * │   okur geri gelebiliyor.                                     │
   * └──────────────────────────────────────────────────────────────┘
   */
  useEffect(() => {
    if (!otomatikYonlendir || mobil === null) return;

    const ua = navigator.userAgent || "";
    const hedef =
      /android/i.test(ua) ? (ayar.playStore ?? ayar.appGallery ?? null)
      : /iphone|ipad|ipod/i.test(ua) ? (ayar.appStore ?? null)
      : null;

    /* Masaüstünde yönlendirme yok: orada mağaza sayfası anlamsız */
    if (!hedef) return;

    const z = setTimeout(() => { window.location.href = hedef; }, 5000);
    return () => clearTimeout(z);
  }, [otomatikYonlendir, mobil, ayar.playStore, ayar.appStore, ayar.appGallery]);

  /*
   * İlk çizimde `mobil` henüz bilinmiyor. Kartı yanlış düzende
   * basıp sonra zıplatmak yerine yer tutucu bırakılıyor; ölçüm
   * ilk `useEffect`te, yani tek karede bitiyor.
   */
  if (mobil === null) {
    return <div className="kb-app-sayfa" />;
  }

  /*
   * ┌─ KART EKRANI DOLDURUYOR ⚠️ ────────────────────────────────┐
   * │ Kart `height: 100%` ile yazılmış: reels akışında tam ekran │
   * │ bir dilimin içinde duruyor. Burada o kural ÇÖZÜLMÜYOR —    │
   * │ ölçüldü (390×844):                                           │
   * │   sarmalayıcı h=844px → kart h=651px                        │
   * │ Çünkü yüzde yükseklik, yüksekliğini `min-height` + `flex`  │
   * │ üzerinden alan bir kaptan belirli sayılmıyor; tarayıcı      │
   * │ `auto` gibi davranıp kartı İÇERİĞİ kadar çiziyor. Kalan     │
   * │ 193 px boş kalıyordu — "içerikler tam ekranı kaplamıyor".  │
   * │                                                              │
   * │ ⚠ ÇÖZÜM KARTIN İÇİNDE DEĞİL, EBEVEYNDE: `.kb-app-govde`    │
   * │   kartı `flex: 1 1 auto; height: auto` ile dolduruyor.     │
   * │   Kartın kendi `height:100%`ına DOKUNULMUYOR, çünkü aynı   │
   * │   bileşen reels akışında da kullanılıyor ve orada o kural  │
   * │   doğru çalışıyor.                                           │
   * └──────────────────────────────────────────────────────────────┘
   *
   * `koyuDal`: kart 1100 px altında koyu mobil düzenini çiziyor
   * (`mobil || dar`). Sayfa zemini de o eşikte dönmeli, yoksa
   * koyu kart açık zeminin üstünde kalıyor.
   */
  const koyuDal = mobil || dar;

  return (
    <div className="kb-app-sayfa" data-koyu={koyuDal ? "1" : undefined}>
      {/*
        ┌─ ÇIKIŞ YOLU ÜSTTE, SOLDA ⚠️ ─────────────────────────────┐
        │ Bağlantı sayfanın ALTINDAYDI (ölçüm: y=714/900) ve       │
        │ mobilde hiç çizilmiyordu. Artık her iki düzende de       │
        │ sol üstte; mobilde kartın 72 px'lik üst boşluğunun       │
        │ içine, masaüstünde sol kolonun 74 px'lik üst            │
        │ boşluğunun içine oturuyor — metne binmiyor.             │
        │                                                           │
        │ ⚠ `env(safe-area-inset-*)` CSS'te: çentikli ekranda     │
        │   durum çubuğunun altında kalmasın.                      │
        └───────────────────────────────────────────────────────────┘
      */}
      <a href={anaSayfa} className="kb-app-geri">← {d.common.home}</a>

      <div className="kb-app-govde">
        <UygulamaKarti ayar={ayar} mobil={mobil} dar={dar} />
      </div>
    </div>
  );
}
