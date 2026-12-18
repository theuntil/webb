"use client";
import { usePathname } from "next/navigation";
import { useSozlesme } from "@/components/site/SozlesmeSaglayici";
import {
  useEffect, useLayoutEffect, useMemo, useRef, useState,
} from "react";

/*
 * ┌─ SUNUCUDA `useLayoutEffect` YOK ⚠️ ────────────────────────┐
 * │ React sunucu çiziminde uyarı basıyor. Tarayıcıda düzen    │
 * │ kancası, sunucuda normal kanca kullanılıyor.               │
 * └──────────────────────────────────────────────────────────────┘
 */
const useIzoEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSozluk } from "@/i18n/SozlukBaglami";

/* ══════════════════════════════════════════════════════════════
   REKLAM ŞERİDİ

   Masaüstünde içerik kabının iki yanında dikey sütun (49: yalnız
   ana sayfa ve haber sayfası, ReklamRaylari çiziyor; sabit değil,
   sayfayla kayar, içeriğin üstüne binmez). Sütun içerik kadar
   uzun; kaç reklam varsa döngü hâlinde yukarıdan aşağı akıyor.

   ┌─ MOBİLDE HİÇ BASILMIYOR ⚠️ ────────────────────────────────┐
   │ Dar ekranda yan boşluk yok. Bu bileşen CSS ile gizlense    │
   │ bile görseller yine indirilir ve mobil veriyi harcardı.    │
   │ Bu yüzden ekran genişliği ölçülüp bileşen hiç             │
   │ çizilmiyor.                                                  │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

interface Reklam {
  id: string;
  gorsel_key: string;
  hedef_url: string;
  /* Sıralama için; "yeni" seçeneği bunlara bakıyor (yama 177) */
  sira?: number | null;
  created_at?: string | null;
}

/*
 * ⚠ EŞİK CSS İLE AYNI OLMALI.
 * İçerik (1320) + iki şerit (320) + boşluklar. Altında dikey
 * sütun sığmıyor; o durumda yatay şerit basılıyor.
 */
/*
 * ⚠ CSS'TEKİ EŞİKLE AYNI OLMALI.
 * Farklı olursa bir aralıkta ikisi birden ya da hiçbiri
 * görünür. 1180: içerik %70'i kullanıyor, kalan boşlukta
 * dikey sütun sığıyor.
 */
/*
 * ┌─ EŞİK CSS İLE AYNI OLMALI ⚠️ ──────────────────────────────┐
 * │ 49: 1180 → 1300. Şeritler artık içerik kabını daraltarak  │
 * │ yer açıyor; ana sayfa düzeni ~900 pikselin altına inmesin │
 * │ diye dikey şerit 1300 ve üstünde.                          │
 * │ `globals.css` iki şeridi 1300 pikselde değiştiriyor:       │
 * │   .kb-kg-serit  → 1299px altında display:none         │
 * │   .kb-kg-yatay  → yalnızca 1299px altında görünür     │
 * │                                                              │
 * │ Bu sabit bir ara 1024'e indirilmişti. 1024–1179 aralığında│
 * │ JS dikeyi çiziyor ama CSS gizliyordu; yatayı ise JS hiç   │
 * │ çizmiyordu — o genişlikte HİÇ reklam görünmüyordu.        │
 * │                                                              │
 * │ Değiştirmek gerekirse CSS'teki iki kural da değişmeli.    │
 * └──────────────────────────────────────────────────────────────┘
 */
const ESIK = 1300;

/*
 * Hız ayarı okunamazsa bu değer kullanılıyor — eskiden kaynakta
 * sabit kodlanmış olan sayının aynısı, yani yedek yol davranışı
 * değiştirmiyor.
 */
const VARSAYILAN_HIZ = 5.5;

/*
 * Veritabanındaki `check` ile aynı aralık (yama 178); bozuk bir
 * değer animasyonu durdurmasın ya da uçurmasın.
 *
 * ⚠ ALT SINIR 1,5 → 0,4. Süre formülündeki iki kat hata
 *   düzeltilince 1,5 ayarı GERÇEKTEN 1,5 saniye oldu; kullanıcı
 *   daha hızlısını istediği için hızlı uç aşağı açıldı.
 */
const EN_HIZLI = 0.4;
const EN_YAVAS = 20;

export default function ReklamSeridi({
  taraf, cdnBase, aktif = true, yatay = false,
  hizSn = VARSAYILAN_HIZ, siralama = "sira",
}: {
  taraf: "sol" | "sag";
  cdnBase: string;
  /*
   * ⚠ ANAHTAR SUNUCUDAN GELİYOR.
   * Bileşen kendisi ayarı çekseydi her sayfada fazladan bir
   * istek olurdu; layout ayarları zaten okuyor.
   */
  aktif?: boolean;
  /**
   * Şeridin sırası (yama 177).
   *   sira     panelde verilen sıra (varsayılan)
   *   ters     sondan başa
   *   yeni     en son eklenen önce
   *   rastgele her açılışta karışık
   */
  siralama?: "sira" | "ters" | "yeni" | "rastgele";
  /*
   * ⚠ YATAY MOD.
   * Dar ekranda dikey sütun yok; aynı reklamlar sayfanın
   * üstünde soldan sağa akan tek bir şeritte gösteriliyor.
   * Bu modda `taraf` yok sayılıyor.
   */
  yatay?: boolean;
  /*
   * ⚠ BİR REKLAM BAŞINA SÜRE, TOPLAM SÜRE DEĞİL.
   * Toplam animasyon süresi bu değerle reklam sayısının çarpımı.
   * Böylece listeye reklam eklenince şerit hızlanmıyor; yönetici
   * bir kez ayarlıyor ve algılanan hız sabit kalıyor.
   *
   * Ayar sunucudan prop olarak geliyor: bileşen kendisi çekseydi
   * her sayfada fazladan bir istek olurdu.
   */
  hizSn?: number;
}) {
  /*
   * Platforma göre çözülmüş ayarlar. Kanca bileşenin en
   * üstünde çağrılıyor: React kancaları koşulsuz ve sabit
   * sırada olmak zorunda.
   */
  const sozlesme = useSozlesme();
  const d = useSozluk();
  const yol = usePathname() ?? "/";

  const [liste, setListe] = useState<Reklam[]>([]);
  const [genis, setGenis] = useState(false);

  /*
   * ⚠ İLK ÖLÇÜM BEKLENİYOR.
   * `genis` başlangıçta `false`; ölçüm yapılmadan iskelet
   * basılırsa masaüstünde de mobil ölçüsü görünüyordu.
   */
  const [olculdu, setOlculdu] = useState(false);

  /* Zaman aşımı temizlenebilsin diye tutuluyor */
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [durdu, setDurdu] = useState(false);

  /*
   * ┌─ ŞERİT İKİ KEZ YÜKLENİYOR GİBİ GÖRÜNÜYORDU ⚠️ ─────────────┐
   * │ Görseller `loading="lazy"` ile basılıyordu. Şerit sürekli │
   * │ kaydığı için tarayıcı görselleri TEK TEK, görüş alanına   │
   * │ girdikçe indiriyordu. Ekranda önce boş kutular, sonra     │
   * │ dolan görseller — okur bunu "yükleniyor, sonra tekrar     │
   * │ yükleniyor" diye görüyordu.                                 │
   * │                                                              │
   * │ Artık benzersiz görseller ÖNCEDEN yükleniyor; şerit       │
   * │ ancak hepsi hazır olduğunda basılıyor. Reklam sayısı az   │
   * │ olduğu için bu birkaç dosya demek.                          │
   * └──────────────────────────────────────────────────────────────┘
   */
  const [hazir, setHazir] = useState(false);

  const cdn = cdnBase.replace(/\/+$/, "");
  /*
   * 49: şerit artık içerik kadar uzun (sabit pencere yüksekliği değil).
   * Akışın iki yarısı şeridi baştan sona dolduracak kadar öğe içermeli;
   * bu yüzden şeridin ölçüsü izleniyor. Yükseklik 400 pikselin katına
   * yuvarlanıyor: içerik yüklendikçe her pikselde yeniden çizilmesin.
   */
  const [kap, setKap] = useState<HTMLElement | null>(null);
  const [olcu, setOlcu] = useState<{ w: number; h: number }>({ w: 160, h: 0 });
  /* Veri bir kez çekiliyor; ölçüm değişse de tekrar istenmiyor */
  const cekildi = useRef(false);


  /*
   * ⚠ ÖLÇÜM İLK ÇİZİMDEN SONRA.
   * Sunucuda pencere yok; ilk çizimde okunmaya çalışılırsa
   * hidrasyon uyuşmazlığı olur.
   */
  /*
   * ┌─ ŞERİT ÜST ÜSTE YÜKLENİYORDU ⚠️ ───────────────────────────┐
   * │ `resize` her tetiklendiğinde `setGenis` çağrılıyordu —     │
   * │ değer aynı olsa bile. Mobilde adres çubuğu gizlenip       │
   * │ göründükçe `resize` sürekli tetikleniyor; her seferinde   │
   * │ bileşen yeniden çiziliyor ve görseller yeniden            │
   * │ yükleniyormuş gibi görünüyordu.                             │
   * │                                                              │
   * │ İki koruma:                                                  │
   * │  1. Değer GERÇEKTEN değiştiyse durum güncelleniyor         │
   * │  2. Veri bir kez çekiliyor; sonraki ölçümler yeni istek    │
   * │     açmıyor                                                  │
   * └──────────────────────────────────────────────────────────────┘
   */
  /*
   * 49: dikey şerit açık ama gösterilecek reklam yoksa (ya da liste okunamadıysa)
   * içerik kabına haber ver: boşuna daraltılmış kalmasın (globals.css `.kb-rayli`).
   * Yalnız sol şerit bildiriyor; iki şerit aynı listeyi okuyor.
   */
  useEffect(() => {
    if (yatay || taraf !== "sol" || !hazir || liste.length > 0) return;
    const kab = document.querySelector<HTMLElement>(".kb-rayli[data-serit=\"acik\"]");
    if (kab) kab.dataset.serit = "bos";
  }, [yatay, taraf, hazir, liste.length]);

  useEffect(() => {
    if (!kap || typeof ResizeObserver === "undefined") return;
    const gozlem = new ResizeObserver((girdiler) => {
      const r = girdiler[0]?.contentRect;
      if (!r) return;
      const w = Math.round(r.width) || 160;
      const h = Math.ceil(r.height / 400) * 400;
      setOlcu((o) => (o.w === w && o.h === h ? o : { w, h }));
    });
    gozlem.observe(kap);
    return () => gozlem.disconnect();
  }, [kap]);

  useIzoEffect(() => {
    /*
     * ⚠ CSS İLE AYNI SORGU.
     * `innerWidth` ile karşılaştırmak kaydırma çubuğu ve
     * yakınlaştırmada CSS'ten bir iki piksel sapabiliyor.
     * `matchMedia` tarayıcının CSS için kullandığı değerlendirmenin
     * aynısı; iki taraf asla ayrışmıyor.
     */
    const mq = window.matchMedia(`(min-width: ${ESIK}px)`);

    const olc = () => {
      const yeni = mq.matches;
      setGenis((eski) => (eski === yeni ? eski : yeni));
      setOlculdu(true);
    };

    olc();

    /* Yalnızca kırılma noktası geçilince tetikleniyor — her piksel değil */
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", olc);
      return () => mq.removeEventListener("change", olc);
    }

    /* Eski Safari (<14) */
    mq.addListener(olc);
    return () => mq.removeListener(olc);
  }, []);


  useEffect(() => {
    /*
     * İstek yalnızca gösterilecekse atılıyor:
     *   dikey mod  → geniş ekran
     *   yatay mod  → dar ekran
     */
    if (!aktif) return;

    /*
     * ┌─ ÖLÇÜM BEKLENİYOR ⚠️ ──────────────────────────────────────┐
     * │ `genis` ilk çizimde `false`. Dikey şerit için koşul       │
     * │ `!genis` olduğundan veri çekimi HEMEN iptal ediliyordu.   │
     * │                                                              │
     * │ Ölçüm sonrası etki tekrar çalışıyor ama `cekildi` bayrağı │
     * │ ilk turda kurulduğu için ikinci tur da çıkıyordu:         │
     * │ istek hiç atılmıyor, şerit hep boş kalıyordu.             │
     * │                                                              │
     * │ Ölçüm bitmeden hiçbir karar verilmiyor.                    │
     * └──────────────────────────────────────────────────────────────┘
     */
    if (!olculdu) return;

    if (yatay ? genis : !genis) return;
    if (cekildi.current) return;

    /*
     * ⚠ BAYRAK İSTEK ATILDIKTAN SONRA KURULUYOR.
     * Önce kuruluyordu; erken çıkan bir tur bile onu yakıyor ve
     * sonraki turlar veri çekemiyordu.
     */
    cekildi.current = true;

    let iptal = false;

    /*
     * ┌─ İSTEK YARIDA KESİLİRSE BAYRAK GERİ ALINIYOR ⚠️ ───────────┐
     * │ Bayrak istek başlarken kuruluyor. İstek sürerken etki     │
     * │ temizlenirse (pencere boyutu değişirse ya da geliştirme  │
     * │ modunda React etkiyi iki kez çalıştırırsa) gelen sonuç   │
     * │ atılıyordu — ama bayrak yandığı için BİR DAHA HİÇ istek  │
     * │ atılmıyor, şerit kalıcı olarak boş kalıyordu.             │
     * │                                                              │
     * │ İstek tamamlanmadan temizlenirse bayrak sıfırlanıyor.     │
     * └──────────────────────────────────────────────────────────────┘
     */
    let tamamlandi = false;

    /*
     * ⚠ HER ÇIKIŞ "HAZIR" İLE BİTİYOR.
     * Önce sorgu hata dönünce ya da istemci kurulamayınca
     * `hazir` hiç `true` olmuyor, iskelet sonsuza kadar
     * dönüyordu. Artık hata durumunda liste boşaltılıp
     * iskelet kaldırılıyor; şerit sessizce gizleniyor.
     */
    const bosBitir = () => {
      if (iptal) return;
      tamamlandi = true;
      setListe([]);
      setHazir(true);
    };

    void (async () => {
      try {
        const sb = supabaseBrowser();
        const { data, error } = await sb
          .from("public_reklamlar")
          /*
           * ⚠ `created_at` DE ÇEKİLİYOR.
           * "En son eklenen önce" sıralaması bu alana bakıyor;
           * yalnızca `sira` çekilseydi o seçenek sessizce
           * panel sırasına düşerdi.
           */
          .select("id, gorsel_key, hedef_url, sira, created_at")
          .eq("yer", "rail")
          .order("sira");

        if (iptal) return;

        if (error) {
          /* Reklam sayfanın olmazsa olmazı değil */
          console.error("[REKLAM] şerit okunamadı:", error.message);
          bosBitir();
          return;
        }

        /* Görseli olmayan satır boş kutu çizmesin */
        const gelen = ((data ?? []) as Reklam[]).filter((r) => Boolean(r.gorsel_key));

        tamamlandi = true;
        setListe(gelen);

        if (gelen.length === 0) { setHazir(true); return; }

        /*
         * ┌─ ZAMAN AŞIMI ⚠️ ─────────────────────────────────────────┐
         * │ Görsel `onload` da `onerror` da tetiklenmeyebiliyor:    │
         * │ reklam engelleyici isteği sessizce düşürüyor ya da CDN │
         * │ yanıt vermiyor. Üç saniye sonra ne olursa olsun         │
         * │ gösteriliyor.                                             │
         * └────────────────────────────────────────────────────────────┘
         */
        const sure = setTimeout(() => {
          if (!iptal) setHazir(true);
        }, 3000);

        zamanlayici.current = sure;

        /* Hata da "hazır" sayılıyor: bir görsel bozuksa diğerleri çalışsın */
        let kalan = gelen.length;
        const bitti = () => {
          kalan -= 1;
          if (kalan <= 0 && !iptal) {
            clearTimeout(sure);
            setHazir(true);
          }
        };

        for (const r of gelen) {
          const im = new Image();
          im.onload = bitti;
          im.onerror = bitti;
          im.src = `${cdn}/${r.gorsel_key}`;
        }
      } catch (e) {
        /* İstemci kurulamadı ya da ağ düştü — iskelet takılı kalmasın */
        console.error("[REKLAM] şerit yüklenemedi:",
          e instanceof Error ? e.message : e);
        bosBitir();
      }
    })();

    return () => {
      iptal = true;
      if (zamanlayici.current) clearTimeout(zamanlayici.current);

      /* Sonuç gelmeden temizlendiyse bir sonraki çalışma yeniden çeksin */
      if (!tamamlandi) cekildi.current = false;
    };
  }, [genis, olculdu, aktif, yatay, cdn]);

  /*
   * ⚠ BU HOOK ERKEN `return`'LERİN ÜSTÜNDE DURMALI.
   *
   * Önce aşağıya, `liste.length === 0` kontrolünden sonraya
   * konmuştu. Altı erken `return` (reklamsız sayfa, kapalı
   * şerit, ölçülmemiş ekran, yatay/dikey ayrımı, boş liste)
   * bu satırın üstünde olduğu için hook KOŞULLU çağrılıyordu:
   *   react-hooks/rules-of-hooks — "React Hook \"useMemo\" is
   *   called conditionally"
   * Derleme bu yüzden kırılıyordu; çalışsaydı da hook sırası
   * render'dan render'a değişip React'i bozacaktı.
   *
   * Liste boşken `secilmis` de boş dizi oluyor — zararsız.
   */
  /*
   * ── PANELDEN SEÇİLEN SIRA ──
   *
   * ⚠ ÖNCE SEÇİLEN SIRA, SONRA SAĞ RAY TERSLEMESİ.
   * Sağ rayın terslemesi görsel bir denge hilesi (iki rayda
   * aynı anda farklı reklam görünsün diye); seçilen sıralamanın
   * yerine geçmemeli, üstüne uygulanmalı.
   *
   * ⚠ RASTGELE YALNIZCA İSTEMCİDE ÜRETİLİYOR. Bileşen
   *   "use client" ve veriyi tarayıcıda çekiyor; sunucuda
   *   karıştırılsa sunucu/istemci çıktısı uyuşmazdı.
   *   Karışım `liste` değişene kadar sabit kalıyor, yoksa her
   *   karede yeniden karışıp şerit zıplardı.
   */
  /* Sıralama da sözleşmeden; prop yedek */
  const sira = (sozlesme?.reklam.sira ?? siralama) as typeof siralama;

  const secilmis = useMemo(() => {
    const l = [...liste];
    switch (sira) {
      case "ters":
        return l.reverse();
      case "yeni":
        return l.sort((a, b) =>
          String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
      case "rastgele": {
        /* Fisher-Yates: her konum eşit olasılıkla */
        for (let i = l.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [l[i], l[j]] = [l[j], l[i]];
        }
        return l;
      }
      default:
        return l;
    }
  }, [liste, sira]);

  /*
   * ┌─ YALNIZCA DÖRT SAYFA ⚠️ ───────────────────────────────────┐
   * │ Şeritler kök düzende: her sayfaya basılıyordu — giriş,    │
   * │ hesap, politikalar, arama dahil. Okurun işlem yaptığı     │
   * │ ekranlarda reklam dikkat dağıtıyor.                        │
   * │                                                              │
   * │ Ana sayfa, kategori, şehir ve haber: içerik okunan yerler.│
   * └──────────────────────────────────────────────────────────────┘
   */
  if (!reklamliSayfa(yol)) return null;

  if (!aktif) return null;


  /*
   * ⚠ ÖLÇÜ AYARLANMADAN İSKELET YOK.
   * `genis` ilk çizimde `false`; ölçüm bitmeden iskelet
   * basılırsa mobil ölçüsüyle çizilip sonra zıplıyor.
   */
  if (!olculdu) return null;

  /*
   * ┌─ EKRAN DENETİMİ ÖLÇÜMDEN SONRA ⚠️ ─────────────────────────┐
   * │ Bu satır ölçüm beklemesinden ÖNCEYDİ. İlk karede `genis`  │
   * │ `false` olduğu için dikey şerit hemen eleniyor, bileşen   │
   * │ hiç çizilmiyordu — ölçüm yapılsa bile geri dönüş yok.     │
   * │                                                              │
   * │ Artık önce ölçüm bitiyor, sonra hangi sürümün görüneceği  │
   * │ kararlaştırılıyor.                                           │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (yatay ? genis : !genis) return null;

  if (!hazir) {
    const iskelet = (
      <div
        style={{
          width: "100%",
          height: yatay ? 120 : 600,
          borderRadius: "var(--radius)",
          background: "var(--s2, var(--s1))",
          animation: "pulse 1.4s ease-in-out infinite",
        }}
        aria-hidden="true"
      />
    );
    /* 49: dikey iskelet de şeridin yerinde (akışta değil); sayfanın altına gri blok düşmesin */
    return yatay ? iskelet : (
      <aside className={`kb-kg-serit kb-kg-${taraf}`} aria-hidden="true">{iskelet}</aside>
    );
  }

  if (liste.length === 0) return null;

  /*
   * ┌─ SÜTUN İLK AÇILIŞTA BOŞTU ⚠️ ──────────────────────────────┐
   * │ Kopya sayısı 8 öğeye göre hesaplanıyordu. Tek reklamda    │
   * │ 8 kopya çıkıyor ama her biri ~130 piksel; toplam 1000     │
   * │ piksel. Ekran daha uzunsa altta boşluk kalıyor ve sütun   │
   * │ "yukarıdan dolarak" başlıyormuş gibi görünüyordu.         │
   * │                                                              │
   * │ Hedef 24 öğeye çıkarılmıştı (iki ekran boyu). 49'da      │
   * │ şerit içerik kadar uzun; hedef şeridin ölçülen boyundan   │
   * │ hesaplanıyor (aşağıda). Sütun HER AN dolu kalıyor.        │
   * └──────────────────────────────────────────────────────────────┘
   */
  /*
   * 49: dikeyde şerit içerik kadar uzun; bir yarı şeridin boyunu
   * doldurmalı (öğe: genişliğin 3/4'ü + 14 piksel aralık). Yatayda
   * eskisi gibi yarı başına 12 öğe.
   *
   * ⚠ KOPYA SAYISI ÇİFT. Akış yarıya kadar kayıp başa dönüyor; tek
   * sayıda kopyada yarı nokta bir reklamın ortasına düşüyor, her
   * turda şerit zıplıyordu.
   */
  const ogeBoyu = Math.round((olcu.w * 3) / 4) + 14;
  const yariOge = yatay ? 12 : Math.ceil(Math.max(olcu.h, 900) / ogeBoyu);
  const kopya = 2 * Math.max(1, Math.ceil(yariOge / liste.length));

  /*
   * ┌─ SAĞ ŞERİT TERS SIRADA ⚠️ ─────────────────────────────────┐
   * │ İki şerit de aynı listeyi aynı sırayla akıtıyordu: okur   │
   * │ ekranın iki yanında aynı anda aynı reklamı görüyordu.     │
   * │ Hem tekrar hissi veriyor hem de alttaki reklamların       │
   * │ görünme şansını azaltıyordu.                                │
   * │                                                              │
   * │ Sağ şerit sondan başlıyor; aynı anda iki farklı reklam   │
   * │ görünüyor ve tüm liste daha dengeli dönüyor.               │
   * └──────────────────────────────────────────────────────────────┘
   */

  const sirali = taraf === "sag" ? [...secilmis].reverse() : secilmis;

  const oge = Array.from({ length: kopya }, () => sirali).flat();

  /*
   * Hız içerik uzunluğuyla orantılı: kaç reklam olursa olsun
   * okuma hızı sabit.
   *
   * Reklam başına süre artık panelden ayarlanıyor (yama 169).
   * Buraya gelen değer yine de sınırlanıyor: ayar bozuksa,
   * eksikse ya da sayıya çevrilemiyorsa animasyon durmasın veya
   * uçmasın. Veritabanındaki `check` ile aynı aralık.
   */
  /*
   * ┌─ HIZ ARTIK PLATFORMA GÖRE ⚠️ ──────────────────────────────┐
   * │ Sunucudan gelen `hizSn` tek bir değerdi ve aynı HTML hem  │
   * │ masaüstüne hem telefona gidiyordu — sayfa önbelleğe       │
   * │ girdiği için sunucu ayrımı yapamıyor.                      │
   * │                                                              │
   * │ Sözleşme iki sürümü birden taşıyor; hangisinin geçerli    │
   * │ olduğuna `<html data-platform>` karar veriyor. Böylece     │
   * │ "uygulamada ve telefonda daha yavaş dönsün" gibi bir      │
   * │ ayar gerçekten uygulanabiliyor.                            │
   * │                                                              │
   * │ ⚠ PROP YEDEK OLARAK KALDI: sağlayıcının dışında çizilen  │
   * │   bir önizlemede sözleşme yok, o zaman sunucunun verdiği  │
   * │   değer kullanılıyor.                                       │
   * └──────────────────────────────────────────────────────────────┘
   */
  const hamHiz = sozlesme?.reklam.hiz_sn ?? hizSn;
  const hiz = Number.isFinite(hamHiz)
    ? Math.min(EN_YAVAS, Math.max(EN_HIZLI, hamHiz))
    : VARSAYILAN_HIZ;

  /*
   * ┌─ SÜRE İKİ KAT FAZLAYDI ⚠️ ─────────────────────────────────┐
   * │ Animasyon izin YARISINI kat ediyor:                        │
   * │   @keyframes kb-kg-kay { -50% → 0 }                    │
   * │ ama süre formülü izin TAMAMINI (liste × kopya) sayıyordu.  │
   * │                                                              │
   * │ Tarayıcıda ölçüldü — etiket tam 2 kat yalan söylüyordu:     │
   * │   ayar  1,5 sn/reklam → gerçek  3,01 sn  (44,5 px/sn)      │
   * │   ayar  5,5 sn/reklam → gerçek 11,05 sn  (12,1 px/sn)      │
   * │   ayar   20 sn/reklam → gerçek 40,17 sn  ( 3,3 px/sn)      │
   * │                                                              │
   * │ Bu yüzden "en hızlı" ayarda bile şerit sürünüyordu.        │
   * │ Yarım iz = (liste × kopya) / 2 öğe; süre de ona göre.      │
   * └──────────────────────────────────────────────────────────────┘
   */
  const sure = (liste.length * kopya * hiz) / 2;

  const tikla = (id: string) => {
    /* Sayaç beklenmiyor: tıklama gecikmemeli */
    void supabaseBrowser()
      .rpc("reklam_tiklandi", { p_id: id })
      .then(() => undefined, () => undefined);
  };

  if (yatay) {
    return (
      <div className="kb-kg-yatay" data-kg-serit="yatay" aria-label={d.common.ad}>
        <div
          className="kb-kg-yatay-akis"
          style={{
            animationDuration: `${sure}s`,
            animationPlayState: durdu ? "paused" : "running",
          }}
          onMouseEnter={() => setDurdu(true)}
          onMouseLeave={() => setDurdu(false)}
        >
          {oge.map((r, i) => (
            <a
              key={`${r.id}-${i}`}
              href={r.hedef_url}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="kb-kg-yatay-oge"
              onClick={() => tikla(r.id)}
            >
              {/*
                ⚠ `lazy` DEĞİL.
                Görseller zaten önceden indirildi ve önbellekte;
                `lazy` burada yalnızca gecikme yaratırdı.
              */}
              <img src={`${cdn}/${r.gorsel_key}`} alt="" decoding="async" />
            </a>
          ))}
        </div>
      </div>
    );
  }


  return (
    <aside
      ref={setKap}
      className={`kb-kg-serit kb-kg-${taraf}`}
      data-kg-serit={taraf}
      aria-label={d.common.ad}
      onMouseEnter={() => setDurdu(true)}
      onMouseLeave={() => setDurdu(false)}
    >
      <div
        className="kb-kg-akis"
        style={{
          animationDuration: `${sure}s`,
          /* İmleç üstteyken akış duruyor — okur inceleyebilsin */
          animationPlayState: durdu ? "paused" : "running",
        }}
      >
        {oge.map((r, i) => (
          <a
            key={`${r.id}-${i}`}
            href={r.hedef_url}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="kb-kg-oge"
            onClick={() => tikla(r.id)}
          >
            <img
              src={`${cdn}/${r.gorsel_key}`}
              alt=""
              decoding="async"
            />
          </a>
        ))}
      </div>
    </aside>
  );
}


/**
 * Bu yolda reklam gösterilir mi?
 *
 * ┌─ ELEME YÖNTEMİ ⚠️ ─────────────────────────────────────────┐
 * │ Önce izin listesi vardı: `/haber/`, `/kategori/`, `/sehir/`│
 * │ aranıyordu. Middleware yolları içeride İngilizceye         │
 * │ çevirdiği için `usePathname` bazen çevrilmiş hâli          │
 * │ döndürüyor ve eşleşme tutmuyordu.                          │
 * │                                                              │
 * │ Artık ters çalışıyor: reklamsız sayfalar listeli, geri     │
 * │ kalan her yerde reklam var. Bir yol adı değişse bile       │
 * │ reklam kaybolmuyor.                                          │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ DÖRT DİLİN KARŞILIĞI DA LİSTEDE.
 * Middleware hangi hâli verirse versin eşleşiyor.
 */
const REKLAMSIZ = new Set([
  /* arama */      "arama", "search", "bahth", "poisk",
  /* video */      "video",
  /* reels */      "reels",
  /* hesap */      "hesabim", "account", "hisabi", "akkaunt",
  /* giriş */      "giris", "login", "dukhul", "vhod",
  /* kayıt */      "kayit", "signup", "tasjil", "registraciya",
  /* sayfa */      "sayfa", "page", "safha", "stranica",
  /* politika */   "politikalar", "policies",
  /* yazarlar */   "yazarlar", "authors",
  /* hizmetler */  "hizmetler", "services", "khadamat", "servisy",
  /* eczane */     "nobetci-eczane", "pharmacy", "saydaliya", "apteka",
  /* deprem */     "deprem", "earthquake", "zilzal", "zemletryasenie",
  /* tarihte */    "tarihte-bugun", "on-this-day", "fi-hadha-alyawm", "v-etot-den",
  /* istatistik */ "istatistik", "stats", "ihsaiyat", "statistika",

  /*
   * Oturum akışları
   *
   * ┌─ YALNIZCA İNGİLİZCE KARŞILIK VARDI ⚠️ ────────────────────┐
   * │ Bu üç satırda sadece `verify-email`, `reset-password` ve  │
   * │ `complete-profile` yazıyordu. Ama middleware yolu DİLE     │
   * │ çeviriyor ve `usePathname` çevrilmiş hâli veriyor:         │
   * │                                                              │
   * │   /tr/reset-password → /sifre-sifirla                      │
   * │   /tr/verify-email   → /eposta-dogrula                     │
   * │                                                              │
   * │ Eşleşme kaybolduğu için şifre sıfırlama ve doğrulama       │
   * │ ekranlarında reklam çıkıyordu. Ölçüldü: iki sayfada da     │
   * │ `şerit=2`. (Giriş ve kayıt doğruydu, çünkü onların Türkçe  │
   * │ karşılıkları listede zaten vardı.)                          │
   * │                                                              │
   * │ Artık dördü de yazılı — `i18n/config.ts` içindeki          │
   * │ `segments` tablosuyla birebir aynı.                         │
   * └──────────────────────────────────────────────────────────────┘
   */
  "auth",
  /* doğrulama  */ "verify-email", "eposta-dogrula", "tawthiq-albarid", "podtverdit-pochtu",
  /* şifre      */ "reset-password", "sifre-sifirla", "istiadat-kalima", "sbros-parolya",
  /* profil     */ "complete-profile", "profil-tamamla", "ikmal-almilaf", "zapolnit-profil",

  /* Teknik yollar */
  "api", "q", "_next",
]);

function reklamliSayfa(yol: string): boolean {
  const sade = yol.replace(/^\/(tr|en|ar|ru)(?=\/|$)/, "") || "/";

  /* Ana sayfa */
  if (sade === "/") return true;

  const ilk = (sade.split("/")[1] ?? "").toLowerCase();
  return !REKLAMSIZ.has(ilk);
}
