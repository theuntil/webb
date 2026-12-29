"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/get-dictionary";
import { kelimeleriSarmala, vurgula, vurguyuTemizle, type Kelime } from "./tts-vurgu";

/**
 * SESLİ ANLATIM — tarayıcının kendi konuşma sentezi (Web Speech API)
 *
 * Desteklemeyen tarayıcıda kutu hiç görünmez; çalışmayan bir düğme
 * göstermek kullanıcıyı yanıltır.
 *
 *
 * ══ DÖRT SORUN, DÖRT ÇÖZÜM ══
 *
 * ┌─ 1. OKUMA 10-15 SANİYE SONRA BAŞLIYORDU ⚠️ ───────────────┐
 * │ Önce bir giriş jeneriği (`/voice/giris.mp3`) çalıyor ve    │
 * │ konuşma SADECE o sesin `onended` olayında başlıyordu.      │
 * │ Dosya yavaş iniyorsa, takılırsa ya da tarayıcı otomatik    │
 * │ oynatmayı geciktiriyorsa `onended` gecikiyor — ve HİÇBİR   │
 * │ ZAMAN AŞIMI YOKTU. Okur sessizliğe bakıyordu.              │
 * │                                                              │
 * │ Üç değişiklik:                                               │
 * │  · jenerik bileşen YÜKLENİRKEN önceden indiriliyor          │
 * │    (tıklandığında hazır olsun)                              │
 * │  · 700 ms zaman aşımı: jenerik o süre içinde başlamadıysa  │
 * │    okuma beklemeden başlıyor                                 │
 * │  · "başlatıldı" bayrağı: `onended`, `onerror` ve            │
 * │    `play().catch()` üçü birden tetiklenebiliyordu ve okuma  │
 * │    İKİ KEZ kuyruğa giriyordu (haber iki kez okunuyordu)    │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ 2. İLERLEME ÇUBUĞU ZIPLIYORDU ⚠️ ────────────────────────┐
 * │ Çubuk yalnızca `onboundary` olayında güncelleniyordu; o    │
 * │ olay kelime başına bir kez geliyor. Arada çubuk donuyor,   │
 * │ sonra bir adım atlıyordu.                                   │
 * │                                                              │
 * │ Artık çubuk `requestAnimationFrame` ile her karede          │
 * │ ZAMANA göre ilerliyor. `onboundary` geldiğinde ise gerçek  │
 * │ konuma oturtuluyor ve okuma hızı yeniden ölçülüyor —       │
 * │ böylece ne zıplıyor ne de kayıyor.                         │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ 3. İLERİ/GERİ ALINAMIYORDU ⚠️ ───────────────────────────┐
 * │ Web Speech API'de "atlama" YOK: bir konuşmayı ortasından   │
 * │ sürdüremezsiniz. Tek yol, konuşmayı iptal edip metnin      │
 * │ İSTENEN KARAKTERİNDEN yeni bir konuşma başlatmak.          │
 * │                                                              │
 * │ Bileşen bu yüzden `bas` (başlangıç karakteri) tutuyor ve   │
 * │ atlama şöyle yapılıyor:                                      │
 * │    yeni karakter = şimdiki + (saniye × karakter/saniye)     │
 * │    cancel() → speak(metin.slice(yeni))                       │
 * │ `onboundary.charIndex` yeni konuşmaya GÖRE geldiği için     │
 * │ mutlak konum `bas + charIndex` olarak hesaplanıyor.         │
 * │                                                              │
 * │ Çubuğun kendisi de tıklanabilir/sürüklenebilir (range).    │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ 5. HAYALET OLAYLAR HER ŞEYİ BOZUYORDU ⚠️⚠️ ──────────────┐
 * │ Yayında "durduramıyorum, ileri alamıyorum, çubuktan        │
 * │ seçtiğim yere gelmiyor" diye bildirildi. Üçünün de kök      │
 * │ nedeni AYNI ve yukarıdaki üç çözümün hiçbiri değil:         │
 * │                                                              │
 * │ `speechSynthesis.cancel()` GERÇEK tarayıcılarda o an        │
 * │ konuşan utterance'ın `onend`'ini (Chrome'da ayrıca          │
 * │ `onerror: "canceled"`) TETİKLİYOR — ve olay ASENKRON        │
 * │ geliyor. Atlama `cancel()` → `speak(yeni)` yaptığı için     │
 * │ eski `onend` YENİ konuşma kurulduktan SONRA düşüyordu ve   │
 * │ içindeki sıfırlama çalışıyordu:                              │
 * │       setKarakter(0) · bas = 0 · setPlaying(false)          │
 * │ Yani her atlama imleci başa atıyordu.                       │
 * │                                                              │
 * │ Ölçüm: ileri al → %0,41'den %0,19'a GERİ gitti;            │
 * │ çubuktan %60'a sürükle → %1,2'de kaldı.                     │
 * │                                                              │
 * │ ÇÖZÜM: iptalden önce eski utterance'ın işleyicileri         │
 * │ SÖKÜLÜYOR (`sustur`) ve ayrıca bir NESİL sayacı var —      │
 * │ kuyruğa girmiş bir olay yine düşse bile nesli eski         │
 * │ olduğu için yok sayılıyor.                                   │
 * │                                                              │
 * │ ⚠ BU HATA TESTTEN GEÇMİŞTİ: taklit motor `cancel()`'da     │
 * │   hiç olay üretmiyordu. Taklit artık gerçeğe sadık          │
 * │   (`tts-motor.mjs`), yoksa aynı hata tekrar görünmez olur.  │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ 6. DURAKLATMA `pause()` İLE GÜVENİLİR DEĞİL ⚠️ ──────────┐
 * │ `speechSynthesis.pause()` bazı platformlarda sessizce        │
 * │ çalışmıyor: arayüz "duraklatıldı" derken ses sürüyor.       │
 * │ Artık duraklatma da `sustur()` (sök + iptal) ile yapılıyor, │
 * │ konum saklanıyor; sürdürmek o konumdan yeni bir konuşma.    │
 * │ `cancel()` her yerde çalışıyor, `pause()` çalışmıyor.       │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ 7. ÇUBUĞU SÜRÜKLEMEK ONLARCA KEZ YENİDEN BAŞLATIYORDU ⚠️ ┐
 * │ `range` girdisinin `onChange`'i sürükleme boyunca HER       │
 * │ harekette tetikleniyor. Her tetikte `cancel()`+`speak()`   │
 * │ çağrıldığı için sürükleme sırasında konuşma onlarca kez     │
 * │ yeniden kuruluyordu.                                         │
 * │                                                              │
 * │ Artık sürükleme sırasında yalnızca ÖNİZLEME yapılıyor       │
 * │ (`suruklenen`), konuşma BIRAKILDIĞINDA bir kez              │
 * │ konumlandırılıyor. Sürüklerken ilerleme döngüsü de          │
 * │ imleci ezmiyor.                                              │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ 4. OKUNAN KELİME VURGULANMIYORDU ⚠️ ─────────────────────┐
 * │ `onboundary` karakter konumu veriyor; o konum gövdedeki    │
 * │ kelimeye çevrilip sarı boyanıyor, geçen kelimenin sarısı   │
 * │ yumuşak sönüyor. Ayrıntılar `tts-vurgu.ts` içinde.          │
 * │                                                              │
 * │ ⚠ Vurgu hizalanamazsa SESSİZCE KAPANIYOR; yanlış kelimeyi  │
 * │   boyamak hiç boyamamaktan kötü.                             │
 * └──────────────────────────────────────────────────────────────┘
 */

/** Konuşma hızı tahmini — ölçüm gelene kadar kullanılıyor (karakter/sn) */
const TAHMIN_KARAKTER_SN = 15;
/**
 * Jenerik hiç bitmezse okuma en fazla bu kadar bekler.
 *
 * ┌─ JENERİK ÖNCE BİTER, SONRA OKUMA BAŞLAR ⚠️ ───────────────┐
 * │ Bir ara okuma jeneriği BEKLEMEDEN başlıyordu (700 ms üst  │
 * │ sınır): ikisi üst üste biniyor ve jenerik konuşmanın       │
 * │ altında kalıyordu. İstenen davranış sıralı olması.         │
 * │                                                              │
 * │ Ama süresiz beklemek de olmaz: dosya yoksa, ağ takılırsa  │
 * │ ya da tarayıcı otomatik oynatmayı reddederse okur          │
 * │ sessizliğe bakar (eski 10-15 sn hatası). Bu yüzden:        │
 * │   · jeneriğin `ended` olayı → okuma başlar                  │
 * │   · `error` / `play()` reddi → okuma HEMEN başlar          │
 * │   · süre biliniyorsa süre + 1 sn, bilinmiyorsa bu sabit    │
 * │     kadar sonra güvenlik ağı devreye girer                  │
 * │ `baslatildi` bayrağı hangisi önce gelirse diğerlerini      │
 * │ yutuyor — okuma asla iki kez başlamıyor.                    │
 * └──────────────────────────────────────────────────────────────┘
 */
const JENERIK_EN_FAZLA_MS = 6000;
/** Web Speech API uzun metinde tutarsız; güvenli üst sınır */
const EN_UZUN = 30000;

export default function ListenBar({
  text, onsoz, dict, enabled, jenerikVar = false,
}: {
  /**
   * `public/voice/giris.mp3` sunucuda var mı (sayfa bakıyor).
   * ⚠ Yoksa hiç istenmiyor: her haber açılışında 404 ve konsol
   *   hatası üretiyordu (dosya isteğe bağlı).
   */
  jenerikVar?: boolean;
  /** Haber gövdesi — vurgulama BUNA göre hizalanıyor */
  text: string;
  /**
   * Gövdeden ÖNCE okunan giriş: başlık ve özet.
   *
   * ⚠ VURGULAMA GÖVDEYE HİZALI KALMALI.
   * Önsöz konuşulan metnin başına ekleniyor, yani gövdedeki
   * karakter konumları `onsoz.length` kadar kayıyor. Vurgu
   * fonksiyonuna konum verilirken bu kayma çıkarılıyor;
   * çıkarılmasaydı sarı vurgu yanlış kelimeye düşer ve
   * hizalama denetimi vurguyu tamamen kapatırdı.
   */
  onsoz?: string;
  dict: Dictionary;
  enabled: boolean;
}) {
  // Sunucuda da basılır: kutu sonradan "belirip" düzeni kaydırmasın.
  const [supported, setSupported] = useState(true);
  const [playing, setPlaying] = useState(false);
  /** Okunan mutlak karakter konumu */
  const [karakter, setKarakter] = useState(0);
  /**
   * Çubuk sürüklenirken parmağın/imlecin olduğu yüzde.
   *
   * `null` = sürükleme yok, çubuk oynatmayı gösteriyor.
   * Sürükleme boyunca ilerleme döngüsü imleci EZMİYOR; değer
   * yalnızca bırakıldığında uygulanıyor.
   */
  const [suruklenen, setSuruklenen] = useState<number | null>(null);
  const surukleniyor = useRef(false);

  /*
   * Okunan metin: önsöz (başlık + özet) + gövde.
   * `govdeBasi` gövdenin konuşulan metindeki başlangıcı;
   * vurgulama bu kadar geri kaydırılıyor.
   */
  const onsozMetni = (onsoz ?? "").trim();
  const govdeBasi = onsozMetni ? onsozMetni.length + 1 : 0;
  const metin = (onsozMetni ? `${onsozMetni} ${text}` : text).slice(0, EN_UZUN);
  const toplamKarakter = Math.max(1, metin.length);

  /* ── Konuşma durumu ── */
  const utter = useRef<SpeechSynthesisUtterance | null>(null);
  /** Şu anki konuşmanın metindeki başlangıcı */
  const bas = useRef(0);
  /** Son `onboundary` anındaki mutlak konum ve zaman */
  const olcum = useRef({ karakter: 0, zaman: 0 });
  /** Ölçülen okuma hızı (karakter/sn) */
  const hiz = useRef(TAHMIN_KARAKTER_SN);
  const kare = useRef<number | null>(null);
  const kelimeler = useRef<Kelime[]>([]);
  /**
   * NESİL SAYACI — hayalet olay kalkanı.
   *
   * Her yeni konuşma nesli bir artırıyor. `onboundary`/`onend`/
   * `onerror` işleyicileri kendi nesillerini kapanışta tutuyor
   * ve güncel nesille eşleşmiyorsa hiçbir şey yapmıyor. İşleyici
   * sökülse bile kuyruğa girmiş bir olay bu sayede zarar vermiyor.
   */
  const nesil = useRef(0);

  /* ── Jenerik ── */
  const jenerik = useRef<HTMLAudioElement | null>(null);
  const jenerikCalindi = useRef(false);
  /*
   * 73: jeneriğin güvenlik ağı (süre + 1 sn). Jenerik çalarken duraklatılınca ağ sökülmüyordu: birkaç saniye sonra
   *     okuma kendiliğinden başlıyordu. Duraklatma, bitiş ve sayfadan çıkış ağı söker.
   */
  const jenerikAgi = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jenerikAginiSok = () => {
    if (jenerikAgi.current) { clearTimeout(jenerikAgi.current); jenerikAgi.current = null; }
  };
  /** Okuma bu basışta başlatıldı mı — çift başlatmayı önlüyor */
  const baslatildi = useRef(false);

  /*
   * ⚠ JENERİK ÖNCEDEN İNDİRİLİYOR.
   * Tıklandığı anda indirmeye başlamak, okumayı ağ hızına bağlı
   * hale getiriyordu. `preload="auto"` ile ses bileşen
   * yüklenirken hazırlanıyor; dosya yoksa sessizce atlanıyor.
   */
  useEffect(() => {
    setSupported("speechSynthesis" in window);

    if (jenerikVar) {
      try {
        const a = new Audio();
        a.preload = "auto";
        a.src = "/voice/giris.mp3";
        jenerik.current = a;
      } catch { /* ses kurulamadıysa jenerik olmadan devam */ }
    }

    /*
     * ⚠ SESLER GEÇ YÜKLENİYOR.
     * Chrome'da `getVoices()` ilk çağrıda boş dönüyor ve sesler
     * hazır olmadan `speak()` çağrılırsa konuşma gecikebiliyor.
     * Burada sadece tetikleniyor; sonucu beklenmiyor.
     */
    try { window.speechSynthesis?.getVoices(); } catch { /* yok sayılır */ }

    return () => {
      jenerikAginiSok();
      try { window.speechSynthesis?.cancel(); } catch { /* yok sayılır */ }
      try { jenerik.current?.pause(); } catch { /* yok sayılır */ }
      if (kare.current) cancelAnimationFrame(kare.current);
      vurguyuTemizle();
    };
  }, [jenerikVar]);

  /**
   * Vurguyu konumlandırır.
   *
   * ⚠ KONUM GÖVDEYE ÇEVRİLİYOR. Konuşulan metin önsözle
   *   başlıyor; gövdedeki karşılığı `konum - govdeBasi`.
   *   Önsöz okunurken (negatif) hiçbir kelime vurgulanmıyor —
   *   o metin sayfada yok, boyanacak bir şey de yok.
   */
  const vurguKonumla = useCallback((konum: number) => {
    if (!kelimeler.current.length) return;
    const govdede = konum - govdeBasi;
    if (govdede < 0) { vurguyuTemizle(); return; }
    vurgula(kelimeler.current, govdede);
  }, [govdeBasi]);

  /* ── Akıcı ilerleme: her karede zamana göre ── */
  const kareDongusu = useCallback(() => {
    /*
     * ⚠ SÜRÜKLERKEN İMLECE DOKUNULMUYOR.
     * Aksi hâlde oynatma değeri ile parmağın yeri çarpışıyor ve
     * çubuk elden kaçıyordu.
     */
    if (surukleniyor.current) {
      kare.current = requestAnimationFrame(kareDongusu);
      return;
    }
    const gecen = (performance.now() - olcum.current.zaman) / 1000;
    const tahmin = olcum.current.karakter + gecen * hiz.current;
    const k = Math.min(toplamKarakter, Math.max(0, tahmin));
    setKarakter(k);
    vurguKonumla(k);
    kare.current = requestAnimationFrame(kareDongusu);
  }, [toplamKarakter, vurguKonumla]);

  const donguyuBaslat = useCallback(() => {
    if (kare.current) cancelAnimationFrame(kare.current);
    kare.current = requestAnimationFrame(kareDongusu);
  }, [kareDongusu]);

  const donguyuDurdur = useCallback(() => {
    if (kare.current) { cancelAnimationFrame(kare.current); kare.current = null; }
  }, []);

  if (!enabled || !supported || !metin) return null;

  /*
   * Sürüklerken çubuk PARMAĞI gösteriyor, oynatmayı değil.
   * Böylece el çubuğu çekerken imleç geri kaçmıyor.
   */
  const oynatmaOrani = Math.min(100, (karakter / toplamKarakter) * 100);
  const oran = suruklenen ?? oynatmaOrani;
  const toplamSn = Math.max(1, Math.round(toplamKarakter / hiz.current));
  const gecenSn = Math.min(toplamSn, Math.round((oran / 100) * toplamKarakter / hiz.current));
  const mmss = (s: number) =>
    `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s)) % 60).padStart(2, "0")}`;

  /**
   * Konuşmayı SESSİZCE keser.
   *
   * ⚠ İŞLEYİCİLER İPTALDEN ÖNCE SÖKÜLÜYOR.
   * `cancel()` eski utterance'ın `onend`/`onerror`'unu tetikliyor;
   * işleyici bağlı kalırsa o olay yeni durumu siliyor (bkz. 5).
   * Nesil de artırılıyor: kuyruğa girmiş olaylar yok sayılsın.
   */
  function sustur() {
    nesil.current += 1;
    const u = utter.current;
    if (u) {
      u.onboundary = null;
      u.onend = null;
      u.onerror = null;
    }
    utter.current = null;
    try { window.speechSynthesis.cancel(); } catch { /* yok sayılır */ }
  }

  /** Belirtilen karakterden konuşmayı başlatır */
  function konus(baslangic: number) {
    const synth = window.speechSynthesis;
    const nokta = Math.min(Math.max(0, Math.round(baslangic)), toplamKarakter - 1);

    sustur();
    const benimNesil = nesil.current;

    const u = new SpeechSynthesisUtterance(metin.slice(nokta));
    u.lang = "tr-TR";
    u.rate = 1;

    bas.current = nokta;
    olcum.current = { karakter: nokta, zaman: performance.now() };

    u.onboundary = (e) => {
      if (benimNesil !== nesil.current) return;   // hayalet olay
      /*
       * ⚠ MUTLAK KONUM = BAŞLANGIÇ + OLAYDAKİ KONUM.
       * `charIndex` ŞU ANKİ konuşmaya göre geliyor. Atlama
       * yapıldığında konuşma metnin ortasından başladığı için
       * başlangıç eklenmezse çubuk başa dönerdi.
       */
      const mutlak = bas.current + (e.charIndex ?? 0);

      /*
       * Gerçek hızı ölç: tahminle başlıyoruz, ilk saniyelerden
       * sonra cihazın gerçek hızına oturuyor. Böylece kalan süre
       * ve atlama adımı doğru oluyor.
       */
      const gecen = (performance.now() - olcum.current.zaman) / 1000;
      if (gecen > 0.35) {
        const olculen = (mutlak - olcum.current.karakter) / gecen;
        if (olculen > 3 && olculen < 60) {
          /* Yumuşatma: tek bir olay hızı uçurmasın */
          hiz.current = hiz.current * 0.7 + olculen * 0.3;
        }
      }

      olcum.current = { karakter: mutlak, zaman: performance.now() };
      if (!surukleniyor.current) {
        setKarakter(mutlak);
        vurguKonumla(mutlak);
      }
    };

    /*
     * Okuma GERÇEKTEN bitti: metnin sonuna gelindi.
     *
     * ⚠ İptalden gelen `onend` buraya ULAŞMIYOR — `sustur()`
     *   işleyiciyi söküyor, nesil de eşleşmiyor. Bu yüzden
     *   sıfırlama yalnızca gerçek bitişte çalışıyor.
     */
    u.onend = () => {
      if (benimNesil !== nesil.current) return;
      donguyuDurdur();
      vurguyuTemizle();
      jenerikCalindi.current = false;
      baslatildi.current = false;
      utter.current = null;
      setPlaying(false);
      /* Ses oynatıcı alışkanlığı: parça bitince imleç SONDA kalır */
      setKarakter(toplamKarakter);
      bas.current = 0;
    };

    u.onerror = () => {
      if (benimNesil !== nesil.current) return;
      donguyuDurdur();
      setPlaying(false);
    };

    utter.current = u;
    synth.speak(u);
    setPlaying(true);
    donguyuBaslat();
  }

  /** Jenerikten sonra ya da doğrudan — YALNIZCA BİR KEZ */
  function konusmayiBaslat() {
    if (baslatildi.current) return;
    baslatildi.current = true;

    /*
     * Vurgu için kelimeler ilk başlatmada sarmalanıyor. Pahalı
     * ama yalnızca bir kez; sonuç saklanıyor.
     */
    if (kelimeler.current.length === 0) {
      /* ⚠ Gövde metni sarmalanıyor; önsöz sayfada yok. */
      try { kelimeler.current = kelimeleriSarmala(text); } catch { kelimeler.current = []; }
    }

    /*
     * ┌─ SONA VARDIKTAN SONRA OYNAT ÇALIŞMIYORDU ⚠️ ──────────────┐
     * │ Okuma bitince (ya da sona kaydırılınca) imleç %100'de     │
     * │ kalıyor. Eski kod oynata basınca O KONUMDAN başlatıyordu: │
     * │ okunacak kelime kalmadığı için konuşma anında bitiyor ve  │
     * │ düğme hiçbir şey yapmıyormuş gibi görünüyordu.             │
     * │                                                              │
     * │ Ses oynatıcılarının alışılmış davranışı: parça bittikten  │
     * │ sonra oynat BAŞTAN çalar. Aynısı yapılıyor.                │
     * └──────────────────────────────────────────────────────────────┘
     */
    const nokta = karakter >= toplamKarakter - 2 ? 0 : karakter;
    if (nokta === 0 && karakter !== 0) setKarakter(0);
    konus(nokta);
  }

  /**
   * Duraklat.
   *
   * ⚠ `pause()` KULLANILMIYOR — bkz. 6. Bazı platformlarda
   *   sessizce çalışmıyor ve ses sürerken arayüz durmuş
   *   görünüyordu. `cancel()` her yerde çalışıyor; konum
   *   `karakter`de saklı, sürdürmek o konumdan yeni konuşma.
   */
  function duraklat() {
    jenerikAginiSok();
    if (jenerik.current && !jenerik.current.paused) {
      try { jenerik.current.pause(); } catch { /* yok sayılır */ }
    }
    sustur();
    donguyuDurdur();
    setPlaying(false);
    olcum.current = { karakter, zaman: performance.now() };
  }

  function toggle() {
    if (playing) { duraklat(); return; }

    /*
     * Duraklatılmış okuma: kaldığı yerden sürüyor.
     * Jenerik tekrar çalmasın diye `baslatildi` işaretleniyor.
     */
    if (karakter > 0 && karakter < toplamKarakter - 2) {
      baslatildi.current = true;
      if (kelimeler.current.length === 0) {
        /* ⚠ Gövde metni sarmalanıyor; önsöz sayfada yok. */
      try { kelimeler.current = kelimeleriSarmala(text); } catch { kelimeler.current = []; }
      }
      konus(karakter);
      return;
    }

    /* İlk başlatma: ÖNCE jenerik biter, SONRA okuma başlar */
    if (!jenerikCalindi.current) {
      jenerikCalindi.current = true;
      baslatildi.current = false;

      const a = jenerik.current;
      if (!a) { konusmayiBaslat(); return; }

      /*
       * ⚠ ÜÇ YOL DA AYNI YERE ÇIKIYOR ve `baslatildi` bayrağı
       *   ikinci çağrıyı yutuyor. Eskiden `onerror` ile
       *   `play().catch()` birlikte tetiklenip haber İKİ KEZ
       *   okunuyordu.
       */
      a.onended = () => konusmayiBaslat();
      a.onerror = () => konusmayiBaslat();

      /*
       * GÜVENLİK AĞI — jenerik hiç bitmezse.
       *
       * Süre biliniyorsa ona göre (+1 sn pay), bilinmiyorsa
       * sabit üst sınır. Dosya yoksa `onerror` zaten çok daha
       * önce tetikleniyor; bu ağ yalnızca "çalıyor ama bitmiyor"
       * durumu için.
       */
      const sure = Number.isFinite(a.duration) && a.duration > 0
        ? Math.min((a.duration + 1) * 1000, JENERIK_EN_FAZLA_MS * 2)
        : JENERIK_EN_FAZLA_MS;
      jenerikAginiSok();
      jenerikAgi.current = setTimeout(() => { jenerikAgi.current = null; konusmayiBaslat(); }, sure);
      a.addEventListener("ended", jenerikAginiSok, { once: true });
      a.addEventListener("error", jenerikAginiSok, { once: true });

      setPlaying(true);
      /* jenerik her ilk başlatmada baştan (yarıda duraklatılmış olabilir) */
      try { a.currentTime = 0; } catch { /* yok sayılır */ }
      void a.play().catch(() => konusmayiBaslat());
      return;
    }

    konusmayiBaslat();
  }

  /**
   * Okumayı temiz bitirir.
   *
   * ┌─ SONA KAYDIRINCA ÇUBUK SIFIRLANIYORDU ⚠️ ─────────────────┐
   * │ Klavyeyle `End` tuşuna basmak çubuğu %100'e götürüyor.     │
   * │ Eski kod o konumdan yeni bir konuşma başlatıyordu: metnin │
   * │ son karakterinden sonra okunacak kelime kalmadığı için     │
   * │ `onend` anında tetikleniyor ve her şey SIFIRA dönüyordu.   │
   * │ Kullanıcı sona gitmek isterken başa atılıyordu.             │
   * │                                                              │
   * │ Artık sona (ya da ötesine) kaydırmak okumayı DÜZGÜN        │
   * │ bitiriyor: çubuk sonda kalıyor, vurgu temizleniyor, yeni   │
   * │ konuşma başlatılmıyor.                                      │
   * └──────────────────────────────────────────────────────────────┘
   */
  function bitir() {
    jenerikAginiSok();
    sustur();
    donguyuDurdur();
    vurguyuTemizle();
    jenerikCalindi.current = false;
    baslatildi.current = false;
    setPlaying(false);
    setKarakter(toplamKarakter);
    bas.current = 0;
  }

  /**
   * Konumu uygular: oynatılıyorsa yeni yerden konuşur,
   * duruyorsa yalnızca imleci taşır.
   *
   * ⚠ SONA GELİNDİYSE KONUŞMA BAŞLATILMIYOR (bkz. `bitir`).
   *   Eşiğin bir kelime payı var: son kelimenin ortasına
   *   kaydırmak da bitiş sayılıyor, yoksa yarım kelime
   *   okunmaya çalışılıyor.
   */
  function konumaGit(hedef: number, oynatiliyorMu = playing) {
    const yeni = Math.max(0, hedef);
    if (yeni >= toplamKarakter - 2) { bitir(); return; }

    setKarakter(yeni);
    vurguKonumla(yeni);

    if (oynatiliyorMu) {
      baslatildi.current = true;   // yeniden jenerik çalmasın
      konus(yeni);
    } else {
      olcum.current = { karakter: yeni, zaman: performance.now() };
    }
  }

  /**
   * Çubuk bırakıldı — konumu BİR KEZ uygula.
   *
   * ⚠ `onChange` SIRASINDA UYGULANMIYOR (bkz. 7): o olay
   *   sürükleme boyunca her harekette geliyor ve konuşmayı
   *   onlarca kez yeniden kurardı.
   */
  function surukleBitti() {
    const y = suruklenen;
    surukleniyor.current = false;
    setSuruklenen(null);
    if (y === null) return;
    konumaGit((y / 100) * toplamKarakter);
  }

  const yuvarlak = (ikon: "play" | "pause", tiklama: () => void, etiket: string) => (
    <button
      onClick={tiklama}
      aria-label={etiket}
      style={{
        width: 44, height: 44, borderRadius: 999,
        background: "var(--tx)", color: "var(--bg)",
        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}
    >
      <Icon name={ikon} size={15} strokeWidth={2.2} />
    </button>
  );

  /*
   * ⚠ ±5 SN DÜĞMELERİ KALDIRILDI — GERİ EKLEMEYİN.
   * Kullanıcı isteği: oynat/duraklat dışında düğme olmasın.
   * İleri/geri alma ihtiyacı ilerleme çubuğundan karşılanıyor
   * (çubuk tıklanabilir ve sürüklenebilir).
   */

  return (
    <div style={{ marginTop: 16, display: "flex", alignItems: "stretch", gap: 10 }}>
      {/*
        54 · ZEMİN SINIFTA (globals.css › .kb-dinle-kutu): telefonda haber gövdesi sayfa zemininde,
        kutu beyaz; masaüstünde gövde beyaz kart, kutu bir ton koyu (sayfa zemini) — beyaz üstünde
        beyaz kalıp görünmüyordu.
      */}
      <div
        className="kb-dinle-kutu"
        style={{
          flex: 1, minWidth: 0,
          border: "1px solid var(--bd-kart)", borderRadius: 20,
          padding: "14px 16px", display: "flex", alignItems: "center", gap: 12,
        }}
      >
        {/* Tek denetim: oynat / duraklat */}
        {yuvarlak(playing ? "pause" : "play", toggle,
          playing ? dict.article.stop : dict.article.listen)}

        <div style={{ flex: "1 1 180px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{dict.article.listen}</div>
          </div>

          {/*
            ── İLERLEME ÇUBUĞU — TIKLANABİLİR VE SÜRÜKLENEBİLİR ──

            ⚠ GÖRSEL ÇUBUK `range` GİRDİSİNİN ÜSTÜNDE.
            Yerel `range` girdisi dokunma, klavye ve ekran okuyucu
            desteğini kendiliğinden getiriyor — bunları elle yazmak
            hem uzun hem eksik olurdu. Girdi saydam, görünen çubuk
            onun altında çiziliyor.

            ⚠ `transition` YOK: ilerleme her karede güncelleniyor,
            üstüne CSS geçişi binerse gecikmeli ve salınımlı
            görünüyor.
          */}
          {/*
            ⚠ SAYDAM GİRDİNİN ODAĞI GÖRÜNMEZ.
            `range` girdisi `opacity: 0` olduğu için klavyeyle
            odaklandığında hiçbir iz kalmıyordu — Tab ile gelen
            kişi nerede olduğunu göremiyordu. `:focus-visible`
            ile ray çevresinde halka çiziliyor (CSS'te
            `.kb-ses-cubuk`).
          */}
          <div className="kb-ses-cubuk" style={{ position: "relative", marginTop: 10, height: 18 }}>
            <div
              style={{
                position: "absolute", inset: "7px 0 auto 0",
                height: 4, borderRadius: 99, background: "var(--s3)", overflow: "hidden",
              }}
            >
              {/*
                `data-ses-dolum` bir kanca: ilerlemenin akıcı
                olduğunu ölçmek (ve hata ararken bakmak) için.
                `aria-hidden` çubuk zaten `range` girdisiyle
                duyuruluyor; ikinci kez okutmanın anlamı yok.
              */}
              <div
                data-ses-dolum
                data-oran={oran.toFixed(3)}
                aria-hidden
                style={{ height: 4, width: `${oran}%`, background: "var(--tx)", borderRadius: 99 }}
              />
            </div>
            {/*
              ⚠ KONUM BIRAKILDIĞINDA UYGULANIYOR, SÜRÜKLERKEN DEĞİL.
              `onChange` sürükleme boyunca her harekette geliyor;
              her tetikte konuşmayı yeniden kurmak çubuğu
              kullanılmaz hale getiriyordu (bkz. 7).

              Fare, dokunma ve klavye üç ayrı bitiş olayı veriyor;
              üçü de aynı yere bağlı. `onBlur` emniyet kemeri:
              işaretçi kutu dışında bırakılırsa sürükleme açık
              kalmasın.
            */}
            <input
              type="range"
              min={0}
              max={100}
              step={0.1}
              value={oran}
              onChange={(e) => {
                const y = Number(e.target.value);
                surukleniyor.current = true;
                setSuruklenen(y);
              }}
              onPointerUp={surukleBitti}
              onPointerCancel={surukleBitti}
              onKeyUp={surukleBitti}
              onBlur={surukleBitti}
              aria-label={dict.article.listen}
              aria-valuetext={`${mmss(gecenSn)} / ${mmss(toplamSn)}`}
              style={{
                position: "absolute", inset: 0, width: "100%", height: 18,
                opacity: 0, cursor: "pointer", margin: 0,
              }}
            />
          </div>

          <div
            style={{
              display: "flex", justifyContent: "space-between", marginTop: 7,
              fontSize: 11.5, color: "var(--mu)", fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span>{mmss(gecenSn)}</span>
            <span>−{mmss(Math.max(0, toplamSn - gecenSn))}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
