"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CityPickerSheet, type CityOption } from "@/components/ui/CityPicker";
import KategoriSecici, { type KategoriSecenek } from "@/components/ui/KategoriSecici";
import Tabaka from "@/components/ui/Tabaka";
import Icon from "@/components/ui/Icon";
import { sehirSecildi, useCity } from "@/components/site/CityProvider";
import type { Dictionary } from "@/i18n/get-dictionary";
import { href, type Locale } from "@/i18n/config";

/* ══════════════════════════════════════════════════════════════
   BÜLTEN KAYDI

   Sayfada duran kısım TEK ŞEY: büyük bir çağrı ve bir düğme.
   Adres, şehir ve kategori düğmeye basılınca açılan pencerede.

   ┌─ PENCERE YENİDEN TASARLANDI ⚠️ ─────────────────────────────┐
   │ Okur: "pek sade değil; içinde tanıtım/bildirim animasyonu,  │
   │ şehir ve kategori seçimi sade, mobil uyumlu olsun".          │
   │  · Üstte VİTRİN: bültenin gelen kutusuna düşüşü — gerçek    │
   │    son dakika başlıklarıyla mail kartları yukarıdan iniyor, │
   │    öncekiler arkaya çekiliyor (bildirim davetiyle aynı dil).│
   │  · Altta tek sütun: e-posta, yan yana iki seçim kutusu      │
   │    (şehir · kategoriler; dar ekranda alt alta), tek düğme.  │
   │  · Başarı AYNI pencerede (iki pencere arka arkaya açılıp    │
   │    kapanmıyor, mobilde tabaka zıplamıyor).                  │
   │  · Okur şehrini seçmişse şehir kutusu o şehirle gelir.      │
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

function azHareket(): boolean {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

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

  const [ilAcik, setIlAcik] = useState(false);
  const [katAcik, setKatAcik] = useState(false);
  /* Vitrindeki gerçek başlıklar (son dakika ya da en yeniler) */
  const [basliklar, setBasliklar] = useState<string[] | null>(null);
  const epostaRef = useRef<HTMLInputElement>(null);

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
    void (async () => {
      const sb = supabaseBrowser();
      const [il, kat] = await Promise.all([
        ilVar ? null : sb.from("public_iller").select("id,slug,name,plate_code"),
        katVar ? null : sb.from("public_categories").select("id,slug,name").order("sort_order"),
      ]);
      if (iptal) return;
      if (il?.data) setIller(il.data as Il[]);
      if (kat?.data) setKategoriler(kat.data as Kategori[]);
    })();
    return () => { iptal = true; };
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
    /* Okur şehrini kendisi seçtiyse kutu o şehirle gelsin (temizlenebilir) */
    if (ilSlug === null && sehirSecildi() && okurSehri) setIlSlug(okurSehri);
    setFormAcik(true);
  }

  function kapat() {
    setFormAcik(false);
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
      {/* ──────────── SAYFADAKİ ÇAĞRI ──────────── */}
      {/*
        ⚠ GENİŞ EKRANDA İKİ SÜTUN.
          Tek sütunda blok 788×331 px oluyordu ve sağ yarısı
          tamamen boştu; düğme sağa alınınca 788×212'ye indi.
          Dar ekranda (≤700px) tek sütuna dönüyor ve düğme tam
          genişlik oluyor — başparmakla ıskalanmasın.
      */}
      <aside className="kb-bulten-cagri">
        <span className="kb-bulten-isik" aria-hidden="true" />
        <div className="kb-bulten-ic">
          <div className="kb-bulten-yazi">
            <span className="kb-bulten-rozet">
              <Icon name="mail" size={13} strokeWidth={2} />
              {dict.footer.newsletter}
            </span>
            <h3 className="kb-bulten-baslik">{t.widgetBaslik}</h3>
            <p className="kb-bulten-alt">{t.widgetAlt}</p>
          </div>
          <button type="button" onClick={formuAc} className="kb-bulten-dugme">
            {t.abonOl}
            <Icon name="chevronRight" size={17} strokeWidth={2.2} />
          </button>
        </div>
      </aside>

      {/* ──────────── PENCERE: vitrin + form / başarı ──────────── */}
      <Tabaka
        acik={formAcik}
        kapat={kapat}
        yukseklik="oto"
        genislik={500}
        etiket={asama === "basari" ? (onayBekliyor ? t.onayGonderildiBaslik : zatenVardi ? t.zatenAbone : t.basariBaslik) : t.formBaslik}
      >
        {(kapan) => (
        <div className="kb-bp" data-asama={asama}>
          {/*
            ⚠ VİTRİNİN ZEMİNİ YOK (okur: "koyu mavi arkaplan olmasın,
              pencereden ayrışmasın"): bildirim kartları pencerenin kendi
              yüzeyinde. "Gelen kutusu" etiketi de kalktı.
          */}
          <div className="kb-bp-vitrin">
            <BultenVitrini
              basliklar={basliklar}
              gonderen={dict.footer.newsletter}
              konu={t.vitrinKonu}
              yedek={t.widgetAlt}
              simdi={dict.common.notifPromptNow}
              durdu={asama === "basari"}
            />
          </div>

          {asama === "form" ? (
            <form className="kb-bp-govde kb-bp-form" onSubmit={gonder} noValidate>
              {/*
                ⚠ KAPAT DÜĞMESİ ETİKETLE AYNI SATIRDA: zeminsiz vitrinin
                  üstünde bir şerit ayırmasın, kartların üstüne binmesin.
                  Başarı ekranında "Tamam" kapatıyor.
              */}
              <div className="kb-bp-ust-satir">
                <span className="kb-bp-ust">
                  <Icon name="mail" size={13} strokeWidth={2} />
                  {dict.footer.newsletter}
                </span>
                <button type="button" className="kb-bp-kapat" onClick={kapan} aria-label={dict.common.close}>
                  <Icon name="close" size={15} strokeWidth={2} />
                </button>
              </div>
              <h2 className="kb-bp-baslik">{t.pencereBaslik}</h2>
              <p className="kb-bp-alt">{t.pencereAlt}</p>

              <label className="kb-bp-alan" data-hata={hataVar ? "" : undefined}>
                <span className="kb-bp-alan-ikon" aria-hidden><Icon name="mail" size={17} /></span>
                <input
                  ref={epostaRef}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); if (durum === "hata") { setDurum("bos"); setMesaj(""); } }}
                  placeholder={dict.footer.emailPlaceholder}
                  aria-label={dict.auth.email}
                  aria-invalid={hataVar || undefined}
                  aria-describedby={hataVar ? "kb-bp-hata" : undefined}
                />
              </label>

              <div className="kb-bp-secimler">
                <SecimKutusu
                  ikon="pin"
                  etiket={t.sehirEtiket}
                  deger={ilDeger}
                  dolu={ilDeger !== t.sehirHepsi}
                  ac={() => setIlAcik(true)}
                  temizle={ilDeger !== t.sehirHepsi ? () => setIlSlug(null) : undefined}
                  temizleEtiketi={t.secimiTemizle}
                />
                <SecimKutusu
                  ikon="grid"
                  etiket={t.kategoriSec}
                  deger={katDeger}
                  dolu={katIds.length > 0}
                  ac={() => setKatAcik(true)}
                  temizle={katIds.length > 0 ? () => setKatIds([]) : undefined}
                  temizleEtiketi={t.secimiTemizle}
                />
              </div>

              {hataVar && (
                <p id="kb-bp-hata" role="alert" className="kb-bp-hata">
                  <Icon name="warn" size={14} />
                  {mesaj}
                </p>
              )}

              <button
                type="submit"
                className="kb-bp-gonder"
                disabled={durum === "calisiyor"}
                aria-busy={durum === "calisiyor" || undefined}
              >
                {durum === "calisiyor" ? (
                  <><span className="kb-bp-donen" aria-hidden />{t.gonderiliyor}</>
                ) : (
                  <>{t.abonOl}<Icon name="chevronRight" size={17} strokeWidth={2.2} /></>
                )}
              </button>

              <p className="kb-bp-not">
                {t.pencereNot}{" "}
                <Link href={href(locale, "politikalar")} className="kb-bp-bag" onClick={kapan}>
                  {dict.footer.policies}
                </Link>
              </p>
            </form>
          ) : (
            <div className="kb-bp-govde kb-bp-basari" role="status">
              <span className="kb-bp-tik" aria-hidden><Icon name="check" size={26} strokeWidth={2.6} /></span>
              <h2 className="kb-bp-baslik">{onayBekliyor ? t.onayGonderildiBaslik : zatenVardi ? t.zatenAbone : t.basariBaslik}</h2>
              <p className="kb-bp-alt">{onayBekliyor ? t.onayGonderildiMetin : zatenVardi ? t.aboneBilgi : t.basariMetin}</p>
              <button type="button" className="kb-bp-gonder" onClick={kapan}>{t.tamam}</button>
            </div>
          )}
        </div>
        )}
      </Tabaka>

      {/* ──────────── ŞEHİR VE KATEGORİ ──────────── */}
      <CityPickerSheet
        open={ilAcik}
        onClose={() => setIlAcik(false)}
        cities={ilSecenekleri}
        current={ilSlug}
        onPick={(s) => setIlSlug(s === "" ? null : s)}
        title={t.sehirSec}
        searchPlaceholder={t.sehirAra}
        emptyText={dict.srv.noResult}
        temizlenebilir
      />
      <KategoriSecici
        acik={katAcik}
        kapat={() => setKatAcik(false)}
        kategoriler={katSecenekleri}
        secili={katIds}
        degistir={setKatIds}
        baslik={t.kategoriSec}
        aramaIpucu={t.kategoriAra}
        bosMetin={dict.srv.noResult}
        temizleEtiketi={t.secimiTemizle}
        bitirEtiketi={t.tamam}
      />

      <style>{`
        /*
          ⚠ ÇAĞRI BLOĞUNUN RENKLERİ SABİT, TEMAYA BAĞLI DEĞİL: her iki
            temada da koyu yüzey; sayfadan ayrılan tek "davet".
        */
        .kb-bulten-cagri {
          position: relative; overflow: hidden; isolation: isolate;
          border-radius: 26px;
          padding: clamp(26px, 5vw, 40px);
          background:
            radial-gradient(120% 140% at 85% 0%, #1d2a33 0%, transparent 55%),
            linear-gradient(155deg, #11181d 0%, #0a0e11 100%);
          border: 1px solid rgba(255,255,255,.07);
          color: #f3f6f7;
        }
        /* Köşedeki yumuşak ışık — gradyanın üstünde ince bir vurgu */
        .kb-bulten-isik {
          position: absolute; inset-inline-end: -70px; top: -90px;
          width: 260px; height: 260px; border-radius: 999px; z-index: -1;
          background: radial-gradient(circle, rgba(120,190,255,.20) 0%, transparent 68%);
          pointer-events: none;
        }
        .kb-bulten-ic {
          position: relative;
          display: flex; align-items: center; gap: 32px; flex-wrap: wrap;
        }
        .kb-bulten-yazi { flex: 1 1 320px; min-width: 0; }
        .kb-bulten-rozet {
          display: inline-flex; align-items: center; gap: 7px;
          margin-bottom: 14px;
          padding: 6px 12px 6px 10px; border-radius: 999px;
          background: rgba(255,255,255,.08);
          border: 1px solid rgba(255,255,255,.10);
          font-size: 12px; font-weight: 700; letter-spacing: .01em;
          color: #cfe0ea;
        }
        .kb-bulten-baslik {
          font-size: clamp(24px, 3.4vw, 34px); font-weight: 800;
          letter-spacing: -.03em; line-height: 1.1; margin: 0 0 10px;
        }
        .kb-bulten-alt {
          font-size: clamp(13.5px, 1.6vw, 15px); line-height: 1.6;
          margin: 0; max-width: 46ch; color: #a9bcc6;
        }
        .kb-bulten-dugme {
          display: inline-flex; align-items: center; gap: 8px;
          height: 54px; padding: 0 26px; border-radius: 999px;
          background: #fff; color: #0a0e11;
          font-size: 15.5px; font-weight: 700; letter-spacing: -.01em;
          cursor: pointer;
          transition: transform .18s cubic-bezier(.32,.72,0,1), box-shadow .18s ease;
          box-shadow: 0 1px 0 rgba(255,255,255,.4) inset, 0 8px 24px rgba(0,0,0,.28);
        }
        /* Dokunmatikte :hover yapışmasın: yalnız fareli cihazda */
        @media (hover: hover) {
          .kb-bulten-dugme:hover { transform: translateY(-1px); box-shadow: 0 12px 30px rgba(0,0,0,.34); }
          .kb-bp-kapat:hover { color: var(--tx); background: color-mix(in srgb, var(--tx) 12%, transparent); }
          .kb-bp-secim:hover { border-color: color-mix(in srgb, var(--tx) 30%, var(--bd)); }
          .kb-bp-secim-temizle:hover { color: var(--tx); }
          .kb-bp-gonder:hover { opacity: .92; }
        }
        .kb-bulten-dugme:active { transform: translateY(0); }
        @media (max-width: 700px) {
          .kb-bulten-ic { display: block; }
          .kb-bulten-alt { margin-bottom: 22px; }
          .kb-bulten-dugme { width: 100%; justify-content: center; }
        }

        /* ══════════ PENCERE ══════════ */
        .kb-bp { display: flex; flex-direction: column; }

        /*
          VİTRİN — bülten mailleri bildirim gibi yukarıdan düşüyor,
          öncekiler arkaya çekilip yığılıyor (iOS yığını).
          ⚠ ZEMİN YOK: kartlar pencerenin yüzeyinde, kart rengi temadan.
            Bulanıklık (backdrop-filter) da yok — zemin olmadan bir şey
            katmıyordu, yalnız çizim maliyetiydi.
          ⚠ KAPAT DÜĞMESİ GÖVDEDE, "Sabah Bülteni" etiketinin satırında.
        */
        .kb-bp-vitrin {
          --kb-bp-kart: #fff;
          --kb-bp-kart-yazi: #0b0b0f;
          --kb-bp-kart-metin: #3a3a3f;
          --kb-bp-kart-soluk: rgb(60 60 67 / .62);
          --kb-bp-kart-cizgi: rgb(0 0 0 / .07);
          position: relative; overflow: hidden;
          height: 140px; margin: 0;
        }
        [data-theme="dark"] .kb-bp-vitrin {
          --kb-bp-kart: #2c2c2e;
          --kb-bp-kart-yazi: #fff;
          --kb-bp-kart-metin: rgb(235 235 245 / .8);
          --kb-bp-kart-soluk: rgb(235 235 245 / .6);
          --kb-bp-kart-cizgi: rgb(255 255 255 / .06);
        }
        @media (prefers-color-scheme: dark) {
          :root:not([data-theme]) .kb-bp-vitrin {
            --kb-bp-kart: #2c2c2e;
            --kb-bp-kart-yazi: #fff;
            --kb-bp-kart-metin: rgb(235 235 245 / .8);
            --kb-bp-kart-soluk: rgb(235 235 245 / .6);
            --kb-bp-kart-cizgi: rgb(255 255 255 / .06);
          }
        }
        .kb-bp-ust-satir {
          display: flex; align-items: center; justify-content: space-between; gap: 12px;
          margin-bottom: 8px;
        }
        /* Etiket çarpıyla aynı eksende (tek başınayken üste yaslı) */
        .kb-bp-ust-satir .kb-bp-ust { margin-bottom: 0; align-self: center; }
        .kb-bp-kapat {
          flex: none; margin-inline-end: -6px;
          display: grid; place-items: center; width: 32px; height: 32px; border-radius: 999px;
          color: var(--mu); background: color-mix(in srgb, var(--tx) 7%, transparent);
          border: 0; cursor: pointer; transition: background-color .18s ease, color .18s ease;
        }
        .kb-bp-kapat:focus-visible { outline: 2px solid var(--tx); outline-offset: 2px; }

        .kb-bp-yigin {
          position: absolute; left: 50%; top: 16px;
          width: min(392px, calc(100% - 64px)); transform: translateX(-50%);
        }
        .kb-bp-kart {
          position: absolute; inset-inline: 0; top: 0;
          display: grid; grid-template-columns: 38px minmax(0,1fr); gap: 11px; align-items: start;
          padding: 11px 14px 12px 11px; border-radius: 18px;
          color: var(--kb-bp-kart-yazi); text-align: start;
          background: var(--kb-bp-kart);
          border: 1px solid var(--kb-bp-kart-cizgi);
          box-shadow: 0 1px 2px rgb(0 0 0 / .05), 0 10px 24px -14px rgb(0 0 0 / .35);
          transform-origin: 50% 100%;
          transition: transform .55s cubic-bezier(.3,.85,.3,1), opacity .45s ease;
        }
        .kb-bp-kart--on   { z-index: 4; }
        .kb-bp-kart--arka { z-index: 3; transform: translate3d(0, 11px, 0) scale(.94); opacity: .78; }
        .kb-bp-kart--dip  { z-index: 2; transform: translate3d(0, 21px, 0) scale(.88); opacity: .5; }
        .kb-bp-kart--son  { z-index: 1; transform: translate3d(0, 28px, 0) scale(.82); opacity: 0; }
        .kb-bp-kart--arka .kb-bp-kart-ic, .kb-bp-kart--dip .kb-bp-kart-ic, .kb-bp-kart--son .kb-bp-kart-ic,
        .kb-bp-kart--arka .kb-bp-simge, .kb-bp-kart--dip .kb-bp-simge, .kb-bp-kart--son .kb-bp-simge { opacity: 0; }
        .kb-bp-kart--gelis { animation: kbBpGelis .75s cubic-bezier(.18,.9,.3,1.12) both; }
        @keyframes kbBpGelis {
          0%   { opacity: 0; transform: translate3d(0, -64px, 0) scale(.96); }
          55%  { opacity: 1; }
          100% { opacity: 1; transform: none; }
        }
        .kb-bp-simge {
          display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px;
          color: #fff; background: linear-gradient(160deg, #e2473b, #b71f22);
          box-shadow: inset 0 0 0 .5px rgba(0,0,0,.08); transition: opacity .3s ease;
        }
        .kb-bp-kart-ic { display: grid; min-width: 0; gap: 1px; transition: opacity .3s ease; }
        .kb-bp-kart-ust { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
        .kb-bp-kart-kimden { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 700; }
        .kb-bp-kart-zaman { flex: none; font-size: 11.5px; color: var(--kb-bp-kart-soluk); }
        .kb-bp-kart-konu { font-size: 12.5px; font-weight: 600; color: var(--kb-bp-kart-yazi); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .kb-bp-kart-metin {
          display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
          font-size: 12.5px; line-height: 1.3; color: var(--kb-bp-kart-metin); overflow-wrap: anywhere;
        }
        .kb-bp-iskelet {
          display: block; height: 9px; border-radius: 99px; margin-top: 6px;
          background: color-mix(in srgb, var(--kb-bp-kart-yazi) 10%, transparent);
        }

        /* Gövde — ferah: yatay iç boşluk geniş (okur: "kenarlar çok yakın") */
        .kb-bp-govde { display: flex; flex-direction: column; padding: 18px 32px 28px; }
        .kb-bp-ust {
          display: inline-flex; align-items: center; gap: 6px; align-self: flex-start;
          margin-bottom: 8px; font-size: 12.5px; font-weight: 700; color: var(--ac);
        }
        [data-theme="dark"] .kb-bp-ust { color: #ff7a6e; }
        @media (prefers-color-scheme: dark) { :root:not([data-theme]) .kb-bp-ust { color: #ff7a6e; } }
        .kb-bp-baslik { margin: 0; font-size: 24px; line-height: 1.16; font-weight: 800; letter-spacing: -.025em; text-wrap: balance; }
        .kb-bp-alt { margin: 8px 0 0; font-size: 14.5px; line-height: 1.55; color: var(--mu); }

        .kb-bp-alan {
          display: flex; align-items: center; gap: 10px; height: 54px; margin-top: 18px; padding: 0 16px;
          border-radius: 16px; background: var(--bg); border: 1.5px solid var(--bd);
          transition: border-color .15s ease, box-shadow .15s ease; cursor: text;
        }
        .kb-bp-alan:focus-within { border-color: var(--tx); box-shadow: 0 0 0 4px color-mix(in srgb, var(--tx) 10%, transparent); }
        .kb-bp-alan[data-hata] { border-color: var(--dn); }
        .kb-bp-alan[data-hata]:focus-within { box-shadow: 0 0 0 4px color-mix(in srgb, var(--dn) 14%, transparent); }
        .kb-bp-alan-ikon { display: flex; color: var(--mu); flex: none; }
        .kb-bp-alan input {
          flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent;
          font: inherit; font-size: 16px; color: var(--tx);
        }
        .kb-bp-alan input::placeholder { color: var(--mu); opacity: .8; }

        .kb-bp-secimler { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
        @media (max-width: 420px) { .kb-bp-secimler { grid-template-columns: 1fr; } }
        .kb-bp-secim {
          position: relative; display: flex; align-items: stretch; min-width: 0; height: 58px;
          border-radius: 16px; background: var(--bg); border: 1.5px solid var(--bd); overflow: hidden;
          transition: border-color .15s ease;
        }
        .kb-bp-secim[data-dolu] { border-color: color-mix(in srgb, var(--tx) 55%, var(--bd)); }
        .kb-bp-secim-ac {
          flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px;
          padding: 0 12px 0 14px; border: 0; background: transparent; color: var(--tx);
          font: inherit; text-align: start; cursor: pointer;
        }
        .kb-bp-secim-ac:focus-visible { outline: 2px solid var(--tx); outline-offset: -3px; border-radius: 14px; }
        .kb-bp-secim-ikon { display: flex; flex: none; color: var(--mu); }
        .kb-bp-secim[data-dolu] .kb-bp-secim-ikon { color: var(--tx); }
        .kb-bp-secim-yazi { display: grid; min-width: 0; flex: 1; }
        .kb-bp-secim-etiket { font-size: 11.5px; font-weight: 600; color: var(--mu); line-height: 1.25; }
        .kb-bp-secim-deger { font-size: 14.5px; font-weight: 600; line-height: 1.3; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .kb-bp-secim-ok { display: flex; flex: none; color: var(--mu); }
        .kb-bp-secim-temizle {
          display: grid; place-items: center; width: 42px; flex: none; border: 0; background: transparent;
          color: var(--mu); cursor: pointer; border-inline-start: 1px solid var(--bd);
        }
        .kb-bp-secim-temizle:focus-visible { outline: 2px solid var(--tx); outline-offset: -3px; }

        .kb-bp-hata {
          display: flex; align-items: center; gap: 7px; margin: 10px 2px 0;
          font-size: 13px; line-height: 1.45; color: var(--dn);
        }
        .kb-bp-gonder {
          display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          height: 52px; margin-top: 16px; border: 0; border-radius: 999px; cursor: pointer;
          background: var(--tx); color: var(--bg); font: inherit; font-size: 16px; font-weight: 700;
          transition: opacity .15s ease, transform .15s ease;
        }
        .kb-bp-gonder:active { transform: scale(.99); }
        .kb-bp-gonder[disabled] { opacity: .7; cursor: progress; }
        .kb-bp-gonder:focus-visible { outline: 2px solid var(--tx); outline-offset: 3px; }
        [dir="rtl"] .kb-bp-gonder svg, [dir="rtl"] .kb-bulten-dugme svg { transform: scaleX(-1); }
        .kb-bp-donen {
          width: 16px; height: 16px; border-radius: 50%; box-sizing: border-box;
          border: 2px solid currentColor; border-right-color: transparent; animation: kbBpDon .7s linear infinite;
        }
        @keyframes kbBpDon { to { transform: rotate(360deg); } }
        .kb-bp-not { margin: 12px 0 0; font-size: 12px; line-height: 1.5; color: var(--mu); text-align: center; }
        .kb-bp-bag { color: var(--tx); text-decoration: underline; text-underline-offset: 2px; }

        /* Başarı */
        .kb-bp-basari { align-items: center; text-align: center; padding-top: 22px; }
        .kb-bp-basari .kb-bp-gonder { align-self: stretch; }
        .kb-bp-tik {
          display: inline-grid; place-items: center; width: 60px; height: 60px; margin-bottom: 14px;
          border-radius: 999px; background: color-mix(in srgb, var(--ac2) 16%, transparent); color: var(--ac2);
          animation: kbTik .4s cubic-bezier(.32,.72,0,1);
        }
        @keyframes kbTik { from { transform: scale(.7); opacity: 0 } to { transform: scale(1); opacity: 1 } }

        /* Telefon: kartlar ve metin kenardan 26 px içeride */
        @media (max-width: 860px) {
          .kb-bp-vitrin { height: 130px; }
          .kb-bp-yigin { top: 8px; width: calc(100% - 52px); }
          .kb-bp-govde { padding: 16px 26px 26px; }
          .kb-bp-baslik { font-size: 21px; }
          .kb-bp-alt { font-size: 14px; }
        }
        @media (max-width: 359px) {
          .kb-bp-yigin { width: calc(100% - 40px); }
          .kb-bp-govde { padding-inline: 20px; }
        }
        /*
          ⚠ KISA EKRAN (320×640 ölçüldü): düğme kaydırmanın altında kalıyordu.
            Vitrin kısalıyor, gönder düğmesi pencerenin altına yapışıyor.
        */
        @media (max-height: 720px) {
          .kb-bp-vitrin { height: 124px; }
          .kb-bp-yigin { top: 6px; }
          .kb-bp-form .kb-bp-gonder {
            position: sticky; bottom: 10px; z-index: 2;
            box-shadow: 0 0 0 10px var(--s1);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .kb-bulten-dugme, .kb-bp-tik, .kb-bp-kart--gelis { transition: none; animation: none; }
          .kb-bp-kart { transition: none; }
        }
      `}</style>
    </>
  );
}

/* ══════════════════════════════════════════════════════════════
   VİTRİN — bülten gelen kutusuna düşüyor
   ⚠ Başlıklar gerçek (son dakika ya da en yeniler); yüklenirken
     sönük çizgiler. Altı gelişten sonra duruyor; hareket azaltılmışsa
     sabit yığın. Pencere kapanınca zamanlayıcı da kapanıyor.
   ══════════════════════════════════════════════════════════════ */
const VITRIN_MS = 2600;
const VITRIN_EN_COK = 6;
const ROL = ["on", "arka", "dip", "son"] as const;

function BultenVitrini({
  basliklar, gonderen, konu, yedek, simdi, durdu,
}: {
  basliklar: string[] | null;
  gonderen: string;
  konu: string;
  /** Başlık hiç gelmezse kartın metni */
  yedek: string;
  simdi: string;
  durdu: boolean;
}) {
  const [hareketsiz] = useState(azHareket);
  const [sira, setSira] = useState(0);
  const metinler = basliklar === null ? [] : basliklar.length ? basliklar : [yedek];
  const n = metinler.length;
  const sabit = hareketsiz || durdu;

  useEffect(() => {
    setSira(0);
    if (sabit || n === 0) return;
    let k = 0;
    const z = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      k += 1;
      setSira(k);
      if (k >= VITRIN_EN_COK) window.clearInterval(z);
    }, VITRIN_MS);
    return () => window.clearInterval(z);
  }, [sabit, n]);

  if (n === 0) {
    return (
      <div className="kb-bp-yigin" aria-hidden>
        <div className="kb-bp-kart kb-bp-kart--on">
          <span className="kb-bp-simge"><Icon name="mail" size={18} /></span>
          <span className="kb-bp-kart-ic">
            <span className="kb-bp-kart-ust">
              <span className="kb-bp-kart-kimden">{gonderen}</span>
              <span className="kb-bp-kart-zaman">{simdi}</span>
            </span>
            <span className="kb-bp-iskelet" style={{ width: "62%" }} />
            <span className="kb-bp-iskelet" style={{ width: "88%" }} />
          </span>
        </div>
      </div>
    );
  }

  /*
   * Geliş k'nin kartı: en yeni geliş önde. Sabit görünümde en yeni
   * başlık önde, ikisi arkada. Akışta başlıklar eskiden yeniye geliyor,
   * en son en yenisi düşüyor; sonra baştan.
   */
  const gelisler: number[] = [];
  if (sabit) for (let k = Math.min(n, 3) - 1; k >= 0; k--) gelisler.push(k);
  else for (let k = Math.max(0, sira - 3); k <= sira; k++) gelisler.push(k);

  return (
    <div className="kb-bp-yigin" aria-hidden>
      {gelisler.map((k) => {
        const konum = sabit ? k : sira - k;
        const rol = ROL[Math.min(konum, 3)];
        const metin = sabit ? metinler[k] : metinler[(n - 1 - (k % n) + n) % n];
        return (
          <div
            key={k}
            className={`kb-bp-kart kb-bp-kart--${rol}${!sabit && konum === 0 ? " kb-bp-kart--gelis" : ""}`}
          >
            <span className="kb-bp-simge"><Icon name="mail" size={18} /></span>
            <span className="kb-bp-kart-ic">
              <span className="kb-bp-kart-ust">
                <span className="kb-bp-kart-kimden">{gonderen}</span>
                <span className="kb-bp-kart-zaman">{simdi}</span>
              </span>
              <span className="kb-bp-kart-konu" dir="auto">{konu}</span>
              <span className="kb-bp-kart-metin" dir="auto">{metin}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Pencere açan seçim kutusu: üstte küçük etiket, altta seçilen değer.
 * ⚠ TEMİZLE AYRI DÜĞME, iç içe değil (düğme içinde düğme olmaz).
 */
function SecimKutusu({
  ikon, etiket, deger, dolu, ac, temizle, temizleEtiketi,
}: {
  ikon: "pin" | "grid";
  etiket: string;
  deger: string;
  dolu: boolean;
  ac: () => void;
  temizle?: () => void;
  temizleEtiketi: string;
}) {
  return (
    <div className="kb-bp-secim" data-dolu={dolu ? "" : undefined}>
      <button type="button" className="kb-bp-secim-ac" onClick={ac}>
        <span className="kb-bp-secim-ikon" aria-hidden><Icon name={ikon} size={17} /></span>
        <span className="kb-bp-secim-yazi">
          <span className="kb-bp-secim-etiket">{etiket}</span>
          <span className="kb-bp-secim-deger">{deger}</span>
        </span>
        {!temizle && <span className="kb-bp-secim-ok" aria-hidden><Icon name="chevronDown" size={15} /></span>}
      </button>
      {temizle && (
        <button type="button" className="kb-bp-secim-temizle" onClick={temizle} aria-label={temizleEtiketi}>
          <Icon name="close" size={14} strokeWidth={1.9} />
        </button>
      )}
    </div>
  );
}
