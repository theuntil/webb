"use client";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useSozlesme } from "@/components/site/SozlesmeSaglayici";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSozluk } from "@/i18n/SozlukBaglami";
import { seritSirala, type SeritReklami, type SeritSirasi } from "@/lib/reklam-turleri";

/* ══════════════════════════════════════════════════════════════
   REKLAM ŞERİDİ

   Masaüstünde içerik kabının iki yanında dikey sütun (49: yalnız
   ana sayfa ve haber sayfası, ReklamRaylari çiziyor; sabit değil,
   sayfayla kayar, içeriğin üstüne binmez). Sütun içerik kadar
   uzun; kaç reklam varsa döngü hâlinde yukarıdan aşağı akıyor.
   Dar ekranda aynı reklamlar sayfanın üstünde yatay şeritte akıyor.

   ┌─ VERİ SUNUCUDAN, İSKELET YOK (50) ⚠️ ──────────────────────┐
   │ Şerit listesini tarayıcıda kendisi istiyor, istek ve      │
   │ görseller bitene kadar iskelet gösteriyordu. Reklam yoksa │
   │ iskelet kapanıyor, varsa yerini şerit alıyordu: telefonda │
   │ sayfanın en üstündeki 120 piksellik blok gelip gidiyor,   │
   │ tüm sayfa aşağı yukarı zıplıyordu.                          │
   │                                                              │
   │ Liste artık sayfayla birlikte sunucudan geliyor           │
   │ (lib/reklam-paketi.ts). Reklam yoksa bileşen hiç çizilmiyor,│
   │ varsa ilk çizimde yerinde. Görseller genel yumuşak geliş   │
   │ betiğiyle soluyor.                                           │
   └──────────────────────────────────────────────────────────────┘

   ┌─ MOBİLDE DİKEY ŞERİDİN GÖRSELİ İNMİYOR ⚠️ ─────────────────┐
   │ İki sürüm de HTML'de; hangisinin görüneceğine CSS karar   │
   │ veriyor (1300 piksel). Gizli sürümün görselleri yine de   │
   │ inseydi mobil veri boşa giderdi. Görseller `<picture>`     │
   │ içinde, kaynak yalnız kendi ekran aralığında seçiliyor:     │
   │ dikey şeridin görseli 1300 ve üstünde, yatayınki altında   │
   │ iniyor. Ölçüm için JavaScript beklenmiyor, hidrasyonda     │
   │ uyuşmazlık da yok.                                           │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/*
 * ┌─ EŞİK CSS İLE AYNI OLMALI ⚠️ ──────────────────────────────┐
 * │ `globals.css` iki şeridi 1300 pikselde değiştiriyor:       │
 * │   .kb-kg-serit  → 1299px altında display:none              │
 * │   .kb-kg-yatay  → yalnızca 1299px altında görünür          │
 * │ Görsellerin `<source media>` sorguları da aynı sınırda.    │
 * │ Değiştirmek gerekirse üç yer birlikte değişmeli.           │
 * └──────────────────────────────────────────────────────────────┘
 */
const ESIK = 1300;
const DIKEY_SORGU = `(min-width: ${ESIK}px)`;
const YATAY_SORGU = `(max-width: ${ESIK - 1}px)`;

/*
 * Hız ayarı okunamazsa bu değer kullanılıyor — eskiden kaynakta
 * sabit kodlanmış olan sayının aynısı, yani yedek yol davranışı
 * değiştirmiyor.
 */
const VARSAYILAN_HIZ = 5.5;

/*
 * Veritabanındaki `check` ile aynı aralık (yama 178); bozuk bir
 * değer animasyonu durdurmasın ya da uçurmasın.
 */
const EN_HIZLI = 0.4;
const EN_YAVAS = 20;

export default function ReklamSeridi({
  taraf, cdnBase, liste, tohum, aktif = true, yatay = false,
  hizSn = VARSAYILAN_HIZ, siralama = "sira",
}: {
  taraf: "sol" | "sag";
  cdnBase: string;
  /** Sunucunun okuduğu şerit reklamları (lib/reklam-paketi.ts) */
  liste: SeritReklami[];
  /** "Rastgele" sıranın tohumu — sunucu ve tarayıcı aynı karışımı üretsin */
  tohum: number;
  /** Panelden şerit anahtarı (sunucudan) */
  aktif?: boolean;
  /**
   * ⚠ YATAY MOD.
   * Dar ekranda dikey sütun yok; aynı reklamlar sayfanın
   * üstünde soldan sağa akan tek bir şeritte gösteriliyor.
   * Bu modda `taraf` yok sayılıyor.
   */
  yatay?: boolean;
  /**
   * ⚠ BİR REKLAM BAŞINA SÜRE, TOPLAM SÜRE DEĞİL.
   * Toplam animasyon süresi bu değerle reklam sayısının çarpımı;
   * listeye reklam eklenince şerit hızlanmıyor.
   */
  hizSn?: number;
  /**
   * Şeridin sırası (yama 177): sira · ters · yeni · rastgele.
   * Platform sözleşmesi varsa o geçerli; bu değer yedek.
   */
  siralama?: SeritSirasi;
}) {
  const sozlesme = useSozlesme();
  const d = useSozluk();
  const yol = usePathname() ?? "/";

  const [durdu, setDurdu] = useState(false);

  /*
   * 49: dikey şerit içerik kadar uzun. Akışın iki yarısı şeridi baştan
   * sona dolduracak kadar öğe içermeli; bu yüzden şeridin ölçüsü
   * izleniyor. Yükseklik 1200 pikselin katına yuvarlanıyor: içerik
   * yüklendikçe akış her seferinde yeniden kurulmasın.
   *
   * ⚠ AKIŞ ÖLÇÜMDEN SONRA BAŞLIYOR (50). İlk çizimde (sunucu) şeridin
   *   boyu bilinmiyor; öğe sayısı ölçümle değişince yüzde ile kayan
   *   akış yerinden sıçrardı. Ölçüm gelene kadar akış duruyor
   *   (`data-akis` yok); iki yarı birebir aynı olduğundan akış
   *   başladığında görüntü değişmiyor.
   */
  const [kap, setKap] = useState<HTMLElement | null>(null);
  const [olcu, setOlcu] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    if (!kap || typeof ResizeObserver === "undefined") return;
    const gozlem = new ResizeObserver((girdiler) => {
      const r = girdiler[0]?.contentRect;
      if (!r || r.width === 0) return;
      const w = Math.round(r.width);
      const h = Math.ceil(r.height / 1200) * 1200;
      setOlcu((o) => (o && o.w === w && o.h === h ? o : { w, h }));
    });
    gozlem.observe(kap);
    return () => gozlem.disconnect();
  }, [kap]);

  /*
   * ── PANELDEN SEÇİLEN SIRA ──
   * ⚠ ÖNCE SEÇİLEN SIRA, SONRA SAĞ RAY TERSLEMESİ.
   * ⚠ RASTGELE TOHUMLU (50): tohum sunucudan geliyor; sunucu çizimi
   *   ile tarayıcının ilk çizimi aynı karışımı üretiyor.
   */
  const sira = (sozlesme?.reklam.sira ?? siralama) as SeritSirasi;
  const secilmis = useMemo(() => seritSirala(liste, sira, tohum), [liste, sira, tohum]);

  /*
   * ┌─ YALNIZCA REKLAMLI SAYFALAR ⚠️ ────────────────────────────┐
   * │ Okurun işlem yaptığı ekranlarda (giriş, hesap, arama…)    │
   * │ reklam dikkat dağıtıyor.                                    │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (!reklamliSayfa(yol) || !aktif || liste.length === 0) return null;

  /*
   * ┌─ SÜTUN HER AN DOLU ⚠️ ─────────────────────────────────────┐
   * │ Dikeyde bir yarı şeridin boyunu doldurmalı (öğe:           │
   * │ genişliğin 3/4'ü + 14 piksel aralık). Yatayda yarı başına │
   * │ 12 öğe.                                                      │
   * │ ⚠ KOPYA SAYISI ÇİFT. Akış yarıya kadar kayıp başa dönüyor; │
   * │ tek sayıda kopyada yarı nokta bir reklamın ortasına        │
   * │ düşüyor, her turda şerit zıplıyordu.                        │
   * └──────────────────────────────────────────────────────────────┘
   */
  const w = olcu?.w ?? 160;
  const ogeBoyu = Math.round((w * 3) / 4) + 14;
  const yariOge = yatay ? 12 : Math.ceil(Math.max(olcu?.h ?? 0, 1200) / ogeBoyu);
  const kopya = 2 * Math.max(1, Math.ceil(yariOge / liste.length));

  /*
   * ┌─ SAĞ ŞERİT TERS SIRADA ⚠️ ─────────────────────────────────┐
   * │ İki şerit aynı anda aynı reklamı göstermesin; tüm liste    │
   * │ daha dengeli dönsün.                                         │
   * └──────────────────────────────────────────────────────────────┘
   */
  const sirali = taraf === "sag" && !yatay ? [...secilmis].reverse() : secilmis;
  const oge = Array.from({ length: kopya }, () => sirali).flat();

  /*
   * Reklam başına süre panelden (yama 169), sınırlanarak. Platform
   * sözleşmesi varsa o (telefonda farklı hız verilebiliyor).
   */
  const hamHiz = sozlesme?.reklam.hiz_sn ?? hizSn;
  const hiz = Number.isFinite(hamHiz)
    ? Math.min(EN_YAVAS, Math.max(EN_HIZLI, hamHiz))
    : VARSAYILAN_HIZ;

  /* Akış izin YARISINI kat ediyor (@keyframes -50% → 0); süre de yarım ize göre */
  const sure = (liste.length * kopya * hiz) / 2;

  const tikla = (id: string) => {
    /* Sayaç beklenmiyor: tıklama gecikmemeli */
    void supabaseBrowser()
      .rpc("reklam_tiklandi", { p_id: id })
      .then(() => undefined, () => undefined);
  };

  const cdn = cdnBase.replace(/\/+$/, "");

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
              <picture>
                <source media={YATAY_SORGU} srcSet={`${cdn}/${r.gorsel_key}`} />
                <img alt="" decoding="async" />
              </picture>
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
      data-akis={olcu ? "" : undefined}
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
            <picture>
              <source media={DIKEY_SORGU} srcSet={`${cdn}/${r.gorsel_key}`} />
              <img alt="" decoding="async" />
            </picture>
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
