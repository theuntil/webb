"use client";
import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { SehirListesi, type CityOption } from "@/components/ui/CityPicker";
import { KategoriListesi, type KategoriSecenek } from "@/components/ui/KategoriSecici";
import Tabaka from "@/components/ui/Tabaka";
import Icon from "@/components/ui/Icon";
import BildirimOnizleme from "@/components/site/BildirimOnizleme";
import { sehirSecildi, useCity } from "@/components/site/CityProvider";
import type { Dictionary } from "@/i18n/get-dictionary";
import { href, type Locale } from "@/i18n/config";

/* ══════════════════════════════════════════════════════════════
   BÜLTEN KAYDI

   Sayfada duran kısım TEK ŞEY: büyük bir çağrı ve bir düğme.
   Adres, şehir ve kategori düğmeye basılınca açılan pencerede.

   ┌─ 42: BAŞTAN, SADE VE FERAH (Wise) ⚠️ ────────────────────────┐
   │ Okur: "abonelik pencere ve widget'ı Wise'sal, ferah, kolay;  │
   │ animasyonu bozuk olmasın".                                    │
   │  · Çağrı: 3B kâğıt uçak, başlık, tek cümle, tek düğme. Dar    │
   │    sütunda alt alta, genişte yan yana (kapsayıcı sorgusu).    │
   │  · Pencere: üstte tek önizleme kartı (BildirimOnizleme: kart  │
   │    bir kez iniyor; değişimde eskisi çıkmadan yenisi gelmiyor, │
   │    yazılar üst üste binmiyor), başlık, e-posta alanı, tek     │
   │    kutuda iki tercih satırı (şehir, kategoriler), tek düğme.  │
   │  · Başarı aynı pencerede; onay işareti çizilerek geliyor.     │
   │  · Okur şehrini seçmişse şehir satırı o şehirle gelir.        │
   │  · Şehir ve kategori listesi AYNI PENCEREDE ikinci sayfa:     │
   │    pencere boyu sabit kalıyor, sayfa yandan kayıyor, "Geri"   │
   │    ve Esc forma döndürüyor. Önceden seçici pencerenin üstünde │
   │    ikinci bir pencere olarak açılıyordu; alttaki pencerenin   │
   │    kenarları ve çarpısı seçicinin çevresinden görünüyordu.    │
   └──────────────────────────────────────────────────────────────┘

   ┌─ ÇİFT ONAY YOK ⚠️ ────────────────────────────────────────┐
   │ Okur adresini yazdığı an abone oluyor; kötüye kullanımın    │
   │ karşılığı dört katman: sunucuda iz başına saatlik VE günlük │
   │ sınır (YAMA 270), site geneli saatlik kapak, aynı adrese    │
   │ saatte tek hoş geldin maili ve her bültenin altında tek     │
   │ tıkla çıkış.                                                 │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

interface Il { id: string; slug: string; name: string; plate_code: number | null }
interface Kategori { id: string; slug: string; name: string }
interface Cevap { ok?: boolean; already?: boolean; message?: string }

export default function Newsletter({
  locale, dict, source = "footer",
}: {
  locale: Locale;
  dict: Dictionary;
  source?: string;
}) {
  const t = dict.bulten;
  const { slug: okurSehri, name: okurSehirAdi } = useCity();

  const [formAcik, setFormAcik] = useState(false);
  const [asama, setAsama] = useState<"form" | "basari">("form");
  const [zatenVardi, setZatenVardi] = useState(false);
  /* yama 277: anonim kayıt onay bağlantısı bekliyor ("e-postanı kontrol et") */
  const [onayBekliyor, setOnayBekliyor] = useState(false);

  const [email, setEmail] = useState("");
  const [durum, setDurum] = useState<"bos" | "calisiyor" | "hata">("bos");
  const [mesaj, setMesaj] = useState("");

  const [iller, setIller] = useState<Il[]>([]);
  const [kategoriler, setKategoriler] = useState<Kategori[]>([]);
  /** ⚠ TEK İL. Seçilmemesi "tüm Türkiye" demek. */
  const [ilSlug, setIlSlug] = useState<string | null>(null);
  const [katIds, setKatIds] = useState<string[]>([]);

  /** Pencerenin içindeki sayfa: form ya da şehir/kategori listesi */
  const [panel, setPanel] = useState<"form" | "sehir" | "kategori">("form");
  /** Liste sayfası formun boyunda açılıyor: pencere zıplamasın */
  const [panelBoy, setPanelBoy] = useState<number | null>(null);
  /** Listeden forma dönüldü: form ters yönden kayarak geliyor */
  const [donus, setDonus] = useState(false);
  /** Geniş ekranda odak arama kutusuna; telefonda Geri düğmesine (klavye açılmasın) */
  const [aramaOdak, setAramaOdak] = useState(false);
  const [listeYukleniyor, setListeYukleniyor] = useState(false);
  /* Vitrindeki gerçek başlıklar (son dakika ya da en yeniler) */
  const [basliklar, setBasliklar] = useState<string[] | null>(null);
  const epostaRef = useRef<HTMLInputElement>(null);
  const kokRef = useRef<HTMLDivElement>(null);
  const geriRef = useRef<HTMLButtonElement>(null);
  const sehirDugmeRef = useRef<HTMLButtonElement>(null);
  const katDugmeRef = useRef<HTMLButtonElement>(null);
  /** Forma dönülünce odak, listeyi açan satıra */
  const donusOdakRef = useRef<"sehir" | "kategori" | null>(null);

  /*
   * ⚠ LİSTELER PENCERE AÇILINCA ÇEKİLİYOR: okurların çoğu bu pencereyi
   *   hiç açmıyor; her sayfa görüntülemesinde fazladan istek olmasın.
   */
  /*
   * ⚠ BİRİ GELMEZSE yalnız eksik olan sonraki açılışta yeniden
   *   çekiliyor (önceden il listesi gelince kategoriler bir daha hiç
   *   denenmiyordu; seçici boş kalıyordu).
   */
  const ilVar = iller.length > 0;
  const katVar = kategoriler.length > 0;
  useEffect(() => {
    if (!formAcik || (ilVar && katVar)) return;
    let iptal = false;
    /* Liste gelene dek listede "sonuç yok" değil bekleme işareti */
    setListeYukleniyor(true);
    void (async () => {
      try {
        const sb = supabaseBrowser();
        const [il, kat] = await Promise.all([
          ilVar ? null : sb.from("public_iller").select("id,slug,name,plate_code"),
          katVar ? null : sb.from("public_categories").select("id,slug,name").order("sort_order"),
        ]);
        if (iptal) return;
        if (il?.data) setIller(il.data as Il[]);
        if (kat?.data) setKategoriler(kat.data as Kategori[]);
      } catch {
        /* ağ hatası: eksik liste sonraki açılışta yeniden çekiliyor */
      } finally {
        if (!iptal) setListeYukleniyor(false);
      }
    })();
    return () => { iptal = true; setListeYukleniyor(false); };
  }, [formAcik, ilVar, katVar]);

  /*
   * Vitrinin başlıkları: seçilen ilin (yoksa Türkiye'nin) son dakikası.
   * ⚠ Önceki başlıklar yenisi gelene dek kalıyor; il değişince vitrin
   *   boşalıp yeniden dolmuyor. Yanıt önbellekli (60 sn).
   */
  useEffect(() => {
    if (!formAcik) return;
    const ac = new AbortController();
    const q = new URLSearchParams({ dil: locale });
    if (ilSlug) q.set("sehir", ilSlug);
    void (async () => {
      try {
        const r = await fetch(`/api/bildirim-onizleme?${q.toString()}`, { signal: ac.signal });
        const j = (r.ok ? await r.json() : {}) as { ogeler?: { baslik?: string }[] };
        const liste = (j.ogeler ?? []).map((o) => (o.baslik ?? "").trim()).filter(Boolean);
        setBasliklar((onceki) => (liste.length ? liste : (onceki ?? [])));
      } catch {
        if (!ac.signal.aborted) setBasliklar((onceki) => onceki ?? []);
      }
    })();
    return () => ac.abort();
  }, [formAcik, ilSlug, locale]);

  /*
   * ⚠ ODAK YALNIZ GENİŞ EKRANDA adres kutusuna: telefonda klavye
   *   açılıp vitrini ve seçimleri örtmesin; okur kutuya kendisi dokunsun.
   */
  useEffect(() => {
    if (!formAcik || asama !== "form") return;
    let genis = false;
    try { genis = window.matchMedia("(min-width: 861px) and (pointer: fine)").matches; } catch { /* eski tarayıcı */ }
    if (!genis) return;
    const z = window.setTimeout(() => epostaRef.current?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(z);
  }, [formAcik, asama]);

  /*
   * ⚠ ODAK SAYFAYLA GİDİYOR: liste açılınca içine (geniş ekranda
   *   arama kutusu kendi alıyor, telefonda Geri), forma dönünce
   *   listeyi açan satıra. Yoksa odak gizlenen satırda kalıp
   *   sayfanın gövdesine düşüyordu.
   */
  useEffect(() => {
    if (panel !== "form") {
      if (!aramaOdak) geriRef.current?.focus({ preventScroll: true });
      return;
    }
    const nereden = donusOdakRef.current;
    donusOdakRef.current = null;
    if (nereden === "sehir") sehirDugmeRef.current?.focus({ preventScroll: true });
    else if (nereden === "kategori") katDugmeRef.current?.focus({ preventScroll: true });
  }, [panel, aramaOdak]);

  const ilSecenekleri: CityOption[] = iller.map((i) => ({
    slug: i.slug, name: i.name, plate: i.plate_code,
  }));
  const katSecenekleri: KategoriSecenek[] = kategoriler.map((k) => ({
    id: k.id, slug: k.slug, ad: k.name,
  }));
  const secilenIl = iller.find((i) => i.slug === ilSlug) ?? null;

  function formuAc() {
    setDurum("bos");
    setMesaj("");
    setAsama("form");
    setPanel("form");
    setDonus(false);
    /* Okur şehrini kendisi seçtiyse kutu o şehirle gelsin (temizlenebilir) */
    if (ilSlug === null && sehirSecildi() && okurSehri) setIlSlug(okurSehri);
    setFormAcik(true);
  }

  function kapat() {
    setFormAcik(false);
    setPanel("form");
    setDonus(false);
    donusOdakRef.current = null;
  }

  /*
   * Liste sayfası: pencerenin o anki boyunda (ekrana sığan kadarı)
   * açılıyor; liste kendi içinde kayıyor, pencere büyüyüp küçülmüyor.
   *
   * ⚠ GEÇİŞ: eski sayfa anında gizleniyor, yenisi kayarak ve hızla
   *   belirerek geliyor. İki sayfa üst üste çizilmiyor (yazılar
   *   binmesin); yeni sayfa ilk karede de görünür (boş kare yok).
   */
  function panelAc(p: "sehir" | "kategori") {
    if (panel !== "form") return;
    const kok = kokRef.current;
    if (kok) {
      const kap = kok.parentElement;
      const gorunen = kap && kap.clientHeight > 0 ? kap.clientHeight : kok.offsetHeight;
      setPanelBoy(Math.min(kok.offsetHeight, gorunen));
    }
    let ince = false;
    try { ince = window.matchMedia("(pointer: fine)").matches; } catch { /* eski tarayıcı */ }
    setAramaOdak(ince);
    setDonus(false);
    setPanel(p);
  }

  function formaDon() {
    if (panel === "form") return;
    donusOdakRef.current = panel;
    setDonus(true);
    setPanel("form");
  }

  /*
   * ┌─ KAYIT `/api/bulten` ÜZERİNDEN ⚠️ ─────────────────────────┐
   * │ İz (IP özeti) yalnız sunucuda güvenilir hesaplanıyor; doğrudan│
   * │ RPC çağrısında iz başına sınır hiç çalışmıyordu.              │
   * └──────────────────────────────────────────────────────────────┘
   */
  async function gonder(e: FormEvent) {
    e.preventDefault();
    if (durum === "calisiyor") return;
    const adres = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(adres)) {
      setDurum("hata");
      setMesaj(t.gecersizEposta);
      epostaRef.current?.focus();
      return;
    }
    setDurum("calisiyor");
    setMesaj("");

    /*
     * Sunucu kimlik bekliyor; seçici slug ile çalışıyor.
     * ⚠ Liste henüz gelmeden gönderilirse (okurun şehri dolu açıldı)
     *   kimlik tek satırla bulunuyor; kutuda yazan il kaydediliyor.
     */
    let ilId = secilenIl?.id ?? null;
    if (!ilId && ilSlug) {
      try {
        const { data } = await supabaseBrowser()
          .from("public_iller").select("id").eq("slug", ilSlug).maybeSingle();
        ilId = (data as { id?: string } | null)?.id ?? null;
      } catch { /* bulunamadı: tüm Türkiye */ }
    }
    const sehirIds = ilId ? [ilId] : [];

    let satir: Cevap | null = null;
    try {
      const cevap = await fetch("/api/bulten", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: adres, locale, source, sehirIds, kategoriIds: katIds }),
      });
      satir = (await cevap.json()) as Cevap;
    } catch {
      satir = null;
    }

    if (!satir?.ok) {
      setDurum("hata");
      setMesaj(
        satir?.message === "gecersiz_eposta" ? t.gecersizEposta
          : satir?.message === "cok_fazla_deneme" ? t.cokFazla
            : t.hata,
      );
      return;
    }

    setDurum("bos");
    setZatenVardi(Boolean(satir.already));
    setOnayBekliyor(satir.message === "onay_gonderildi");
    setEmail("");
    setKatIds([]);
    setAsama("basari");
  }

  /* Liste gelene dek okurun kendi şehri adıyla görünüyor */
  const ilDeger = secilenIl?.name
    ?? (ilSlug && ilSlug === okurSehri && okurSehirAdi ? okurSehirAdi : t.sehirHepsi);
  const katDeger = katIds.length === 0
    ? t.kategoriHepsi
    : katIds.length === 1
      ? (kategoriler.find((k) => k.id === katIds[0])?.name ?? t.kategoriAdet.replace("{n}", "1"))
      : t.kategoriAdet.replace("{n}", String(katIds.length));
  const hataVar = durum === "hata" && Boolean(mesaj);

  return (
    <>
      {/* ──────────── SAYFADAKİ ÇAĞRI (42: sade, ferah; dar sütunda alt alta, genişte yan yana) ──────────── */}
      <aside className="kb-bulten-cagri" aria-label={dict.footer.newsletter}>
        <div className="kb-bulten-ic">
          <img className="kb-bulten-simge" src="/posta/ikon/plane.png" alt="" width={56} height={56} loading="lazy" decoding="async" />
          <div className="kb-bulten-yazi">
            <h3 className="kb-bulten-baslik">{t.widgetBaslik}</h3>
            <p className="kb-bulten-alt">{t.widgetAlt}</p>
          </div>
          <button type="button" onClick={formuAc} className="kb-bulten-dugme">{t.abonOl}</button>
        </div>
      </aside>

      {/* ──────────── PENCERE: önizleme + form / başarı ──────────── */}
      <Tabaka
        acik={formAcik}
        kapat={kapat}
        yukseklik="oto"
        genislik={460}
        etiket={asama === "basari" ? (onayBekliyor ? t.onayGonderildiBaslik : zatenVardi ? t.zatenAbone : t.basariBaslik) : t.formBaslik}
        kacis={() => {
          /* Listedeyken Esc forma döndürüyor; formdayken pencereyi kapatıyor */
          if (panel === "form") return false;
          formaDon();
          return true;
        }}
      >
        {(kapan) => (
        <div
          ref={kokRef}
          className="kb-bp"
          data-asama={asama}
          data-panel={asama === "form" && panel !== "form" ? panel : undefined}
          style={asama === "form" && panel !== "form" && panelBoy ? { height: panelBoy } : undefined}
        >
          <button type="button" className="kb-bp-kapat" onClick={kapan} aria-label={dict.common.close}>
            <Icon name="close" size={16} strokeWidth={2} />
          </button>

          {asama === "form" ? (
            <>
            <form
              className="kb-bp-form"
              onSubmit={gonder}
              noValidate
              /*
                ⚠ LİSTEDEYKEN FORM GİZLİ AMA YERİNDE (görünmez, odak almaz):
                  `hidden` ile kaldırılınca dönüşte içindeki önizleme kartı
                  baştan iniyordu (form kayarken kart ikinci kez düşüyordu).
              */
              data-gizli={panel !== "form" ? "" : undefined}
              data-donus={panel === "form" && donus ? "" : undefined}
            >
              {/*
                ⚠ ÖNİZLEMENİN ZEMİNİ YOK (okur: "koyu arkaplan olmasın, pencereden ayrışmasın"):
                  kart pencerenin kendi yüzeyinde. Tek kart; başlıklar gerçek (son dakika ya da en yeniler).
              */}
              <div className="kb-bp-sahne">
                <BildirimOnizleme
                  metinler={basliklar}
                  gonderen={dict.footer.newsletter}
                  konu={t.vitrinKonu}
                  zaman={dict.common.notifPromptNow}
                  ornek={t.widgetAlt}
                  simge={<span className="kb-bp-posta-simge"><Icon name="mail" size={19} /></span>}
                  gecikmeMs={220}
                />
              </div>

              <h2 className="kb-bp-baslik">{t.pencereBaslik}</h2>
              <p className="kb-bp-alt">{t.pencereAlt}</p>

              <label className="kb-bp-etiket" htmlFor="kb-bp-eposta">{dict.auth.email}</label>
              <input
                id="kb-bp-eposta"
                ref={epostaRef}
                className="kb-bp-girdi"
                data-hata={hataVar ? "" : undefined}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (durum === "hata") { setDurum("bos"); setMesaj(""); } }}
                placeholder={dict.footer.emailPlaceholder}
                aria-invalid={hataVar || undefined}
                aria-describedby={hataVar ? "kb-bp-hata" : undefined}
              />
              {hataVar && (
                <p id="kb-bp-hata" role="alert" className="kb-bp-hata">
                  <Icon name="warn" size={14} />
                  {mesaj}
                </p>
              )}

              {/* Tercihler: tek kutuda iki satır (Wise listesi); seçilen değer ve temizle */}
              <div className="kb-bp-tercih" role="group" aria-label={t.tercihBaslik}>
                <SecimKutusu
                  ikon="pin"
                  etiket={t.sehirEtiket}
                  deger={ilDeger}
                  dolu={ilDeger !== t.sehirHepsi}
                  ac={() => panelAc("sehir")}
                  dugmeRef={sehirDugmeRef}
                  temizle={ilDeger !== t.sehirHepsi ? () => setIlSlug(null) : undefined}
                  temizleEtiketi={t.secimiTemizle}
                />
                <SecimKutusu
                  ikon="grid"
                  etiket={t.kategoriSec}
                  deger={katDeger}
                  dolu={katIds.length > 0}
                  ac={() => panelAc("kategori")}
                  dugmeRef={katDugmeRef}
                  temizle={katIds.length > 0 ? () => setKatIds([]) : undefined}
                  temizleEtiketi={t.secimiTemizle}
                />
              </div>

              <button
                type="submit"
                className="kb-bp-gonder"
                disabled={durum === "calisiyor"}
                aria-busy={durum === "calisiyor" || undefined}
              >
                {durum === "calisiyor" ? (
                  <><span className="kb-bp-donen" aria-hidden />{t.gonderiliyor}</>
                ) : t.abonOl}
              </button>

              <p className="kb-bp-not">
                {t.pencereNot}{" "}
                <Link href={href(locale, "politikalar")} className="kb-bp-bag" onClick={kapan}>
                  {dict.footer.policies}
                </Link>
              </p>
            </form>

            {/* ── İkinci sayfa: şehir ya da kategori listesi (aynı pencerede) ── */}
            {panel !== "form" && (
              <div className="kb-bp-panel" role="group" aria-labelledby="kb-bp-panel-baslik">
                <div className="kb-bp-panel-ust">
                  <button ref={geriRef} type="button" className="kb-bp-geri" onClick={formaDon} aria-label={dict.common.back}>
                    <Icon name="chevronLeft" size={18} strokeWidth={2} />
                  </button>
                  <h2 id="kb-bp-panel-baslik" className="kb-bp-panel-baslik">
                    {panel === "sehir" ? t.sehirSec : t.kategoriSec}
                  </h2>
                  {panel === "kategori" && katIds.length > 0 && (
                    <span className="kb-bp-rozet">{katIds.length}</span>
                  )}
                </div>
                <div className="kb-bp-panel-govde" data-hide-sb>
                  {panel === "sehir" ? (
                    <SehirListesi
                      cities={ilSecenekleri}
                      current={ilSlug}
                      onPick={(s) => { setIlSlug(s === "" ? null : s); formaDon(); }}
                      searchPlaceholder={t.sehirAra}
                      emptyText={dict.srv.noResult}
                      temizlenebilir
                      aramaOdak={aramaOdak}
                      yukleniyor={listeYukleniyor}
                    />
                  ) : (
                    <KategoriListesi
                      kategoriler={katSecenekleri}
                      secili={katIds}
                      degistir={setKatIds}
                      aramaIpucu={t.kategoriAra}
                      bosMetin={dict.srv.noResult}
                      aramaOdak={aramaOdak}
                      yukleniyor={listeYukleniyor}
                    />
                  )}
                </div>
                {panel === "kategori" && (
                  <div className="kb-bp-panel-alt">
                    {/* "Temizle" yalnız seçim varken: boşken basılamayan düğme çalışmıyor gibi okunuyordu */}
                    {katIds.length > 0 && (
                      <button type="button" className="kb-bp-temizle" onClick={() => setKatIds([])}>
                        {t.secimiTemizle}
                      </button>
                    )}
                    <button type="button" className="kb-bp-gonder" onClick={formaDon}>{t.tamam}</button>
                  </div>
                )}
              </div>
            )}
            </>
          ) : (
            <div className="kb-bp-basari" role="status">
              <span className="kb-bp-tik" aria-hidden>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path className="kb-bp-tik-yol" d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <h2 className="kb-bp-baslik">{onayBekliyor ? t.onayGonderildiBaslik : zatenVardi ? t.zatenAbone : t.basariBaslik}</h2>
              <p className="kb-bp-alt">{onayBekliyor ? t.onayGonderildiMetin : zatenVardi ? t.aboneBilgi : t.basariMetin}</p>
              <button type="button" className="kb-bp-gonder" onClick={kapan}>{t.tamam}</button>
            </div>
          )}
        </div>
        )}
      </Tabaka>
    </>
  );
}

/**
 * Tercih satırı: solda simge, üstte küçük etiket, altta seçilen değer; sağda ok ya da temizle.
 * ⚠ TEMİZLE AYRI DÜĞME, iç içe değil (düğme içinde düğme olmaz).
 */
function SecimKutusu({
  ikon, etiket, deger, dolu, ac, temizle, temizleEtiketi, dugmeRef,
}: {
  ikon: "pin" | "grid";
  etiket: string;
  deger: string;
  dolu: boolean;
  ac: () => void;
  temizle?: () => void;
  temizleEtiketi: string;
  /** Listeden dönülünce odak bu düğmeye */
  dugmeRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <div className="kb-bp-secim" data-dolu={dolu ? "" : undefined}>
      <button ref={dugmeRef} type="button" className="kb-bp-secim-ac" onClick={ac}>
        <span className="kb-bp-secim-ikon" aria-hidden><Icon name={ikon} size={17} /></span>
        <span className="kb-bp-secim-yazi">
          <span className="kb-bp-secim-etiket">{etiket}</span>
          <span className="kb-bp-secim-deger">{deger}</span>
        </span>
        {!temizle && <span className="kb-bp-secim-ok" aria-hidden><Icon name="chevronRight" size={16} /></span>}
      </button>
      {temizle && (
        <button type="button" className="kb-bp-secim-temizle" onClick={temizle} aria-label={temizleEtiketi}>
          <Icon name="close" size={14} strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
