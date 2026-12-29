"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { href, type Locale } from "@/i18n/config";
import { useSozluk } from "@/i18n/SozlukBaglami";
import { authError } from "@/lib/auth-errors";
import { useOzellik } from "@/components/site/SozlesmeSaglayici";
import CityField, { type CityOption } from "@/components/ui/CityPicker";
import { basHarf, epostaSorunu, kayitliHesapMi, yeniSifreSorunu, type EpostaSorunu } from "@/lib/giris-akisi";
import { kullaniciAdiOner } from "@/lib/hesap-ayar";
import KullaniciAdiAlani, { kullaniciAdiKaydet, useKullaniciAdiDurumu } from "./KullaniciAdiAlani";
import AkisKabugu, {
  AkisAlan, AkisAyrac, AkisHata, AkisSifre, SosyalDugmeler, type AkisSimgesi,
} from "./AkisKabugu";

/**
 * GİRİŞ VE KAYIT AKIŞI — tek bileşen, iki yerde:
 *   • /giris ve /kayit sayfaları (kip "sayfa")
 *   • haber sayfasında beğen/kaydet/yorum/takip için açılan giriş (kip "pencere")
 *
 * Eskiden iki ayrı uygulama vardı (sayfa formu ve pencere); kurallar ayrışmıştı:
 * pencerede şehir listesi koda gömülü sekiz il ADIYDI (profil `city_slug`
 * beklediği için şehir hiç kaydedilmiyordu), şifre sınırı 6, sayfada 8 idi.
 * Artık tek akış, tek kural.
 *
 * Giriş: E-posta → Şifre.   Kayıt: E-posta → Şifre → Profil (ad, soyad, il) → Kullanıcı adı → Hazır.
 *
 * ┌─ 53 · HESAP, KULLANICI ADI SEÇİLDİKTEN SONRA AÇILIYOR ⚠️ ─────────────────┐
 * │ Eskiden hesap profil adımında açılıyor, il ve kullanıcı adı ancak oturum   │
 * │ gelince yazılıyordu. Sunucuda e-posta onayı açıksa oturum gelmiyor, okur    │
 * │ kullanıcı adı adımını hiç görmeden "Hesap açıldı" ekranına düşüyor, ilk     │
 * │ girişte ad/soyad/il yeniden soruluyordu. Artık her şey kayıtla birlikte     │
 * │ (`signUp` → `tg_handle_new_user`): oturum gelse de gelmese de profil tam.   │
 * │ Kullanıcı adı aynı anda başkasına geçerse (yarış) hesap adsız açılır ve     │
 * │ okur aynı ekranda yeni ad seçer.                                            │
 * └──────────────────────────────────────────────────────────────────────────────┘
 */

type Mod = "giris" | "kayit";
type Mesgul = null | "eposta" | "google" | "apple";
interface Hata { metin: string; eylem?: { metin: string; tikla: () => void } | null }

/** Şifremi unuttum → sıfırlama ekranı adresi URL'ye yazmadan alsın (sunucu günlüklerine düşmesin) */
export const SIFIRLAMA_EPOSTA_ANAHTARI = "kb-akis-eposta";

function cerezSehir(slug: string) {
  document.cookie = `kb-city=${encodeURIComponent(slug)}; path=/; max-age=31536000; samesite=lax`;
}

export default function GirisAkisi({
  kip, ilkMod, locale, sehirler, kayitAcik, kayitMesaji, ilkEposta, sonraki, kapat, kapaniyor,
}: {
  kip: "sayfa" | "pencere";
  ilkMod: Mod;
  locale: Locale;
  sehirler: CityOption[];
  kayitAcik: boolean;
  kayitMesaji?: string | null;
  ilkEposta?: string;
  /** girişten/kayıttan sonra dönülecek site içi yol (doğrulanmış) */
  sonraki?: string | null;
  /** pencere kipinde kapatma */
  kapat?: () => void;
  kapaniyor?: boolean;
}) {
  const d = useSozluk();
  const [mod, setMod] = useState<Mod>(ilkMod);
  const [adim, setAdim] = useState(0);
  const [eposta, setEposta] = useState(ilkEposta ?? "");
  const [sifre, setSifre] = useState("");
  const [gorunur, setGorunur] = useState(false);
  const [ad, setAd] = useState("");
  const [soyad, setSoyad] = useState("");
  /* ⚠ İl seçimi zorunlu, öntanımlı yok: dokunulmayan alan İstanbul diye kaydediliyordu */
  const [sehir, setSehir] = useState("");
  const [mesgul, setMesgul] = useState<Mesgul>(null);
  const [hata, setHata] = useState<Hata | null>(null);
  const [epostaHatali, setEpostaHatali] = useState(false);
  const [oturumVar, setOturumVar] = useState(false);
  /* 44: kayıtta kullanıcı adı zorunlu adım · 53: hesap bu adımdan sonra açılıyor */
  const [kadi, setKadi] = useState("");
  const [kayitliKadi, setKayitliKadi] = useState("");
  /* hesap açıldı ama kullanıcı adı yazılamadı (yarış): adım 3 artık adı hesaba kaydeder */
  const [hesapAcildi, setHesapAcildi] = useState(false);
  const kadiDurumu = useKullaniciAdiDurumu(kadi, kayitliKadi, mod === "kayit" && adim === 3);
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* panel › Üyelik ve etkileşim › giriş yöntemleri (sunucu da reddediyor) */
  const girisAcik = useOzellik("giris");
  const epostaAcik = useOzellik("giris_eposta");
  const googleAcik = useOzellik("giris_google");
  const appleAcik = useOzellik("giris_apple");

  useEffect(() => () => { if (zamanlayici.current) clearTimeout(zamanlayici.current); }, []);

  /* Şifre sıfırlamadan dönünce adres hazır gelsin (URL'ye yazılmadan, oturum deposundan) */
  useEffect(() => {
    if (kip !== "sayfa" || ilkEposta) return;
    try {
      const e = sessionStorage.getItem(SIFIRLAMA_EPOSTA_ANAHTARI);
      if (e) { setEposta(e); sessionStorage.removeItem(SIFIRLAMA_EPOSTA_ANAHTARI); }
    } catch { /* gizli sekme */ }
  }, [kip, ilkEposta]);

  const formId = `kb-akis-${kip}`;
  const hedef = sonraki ?? href(locale, "account");

  function sifirla(yeniMod: Mod, yeniAdim = 0) {
    setHata(null);
    setEpostaHatali(false);
    setMod(yeniMod);
    setAdim(yeniAdim);
    setGorunur(false);
    /* sayfa kipinde adres de değişsin (yenileyince aynı ekran gelsin) */
    if (kip === "sayfa" && yeniMod !== mod) {
      const yol = href(locale, yeniMod === "giris" ? "login" : "signup");
      window.history.replaceState(window.history.state, "", `${yol}${window.location.search}`);
    }
  }

  function epostaIletisi(s: EpostaSorunu): string {
    return s === "bos" ? d.auth.needEmail
      : s === "at" ? d.auth.emailNeedsAt
      : s === "turkce" ? d.auth.emailNoTurkish
      : s === "bosluk" ? d.auth.emailNoSpace
      : d.profile.emailInvalid;
  }

  function epostaDenetle(): boolean {
    const s = epostaSorunu(eposta);
    if (s) { setHata({ metin: epostaIletisi(s) }); setEpostaHatali(true); return false; }
    setEposta(eposta.trim());
    setEpostaHatali(false);
    return true;
  }

  async function sosyal(saglayici: "google" | "apple") {
    setHata(null);
    setMesgul(saglayici);
    const donus = kip === "pencere"
      ? `${window.location.pathname}${window.location.search}`
      : sonraki ?? null;
    const geri = `${window.location.origin}/auth/callback${donus ? `?next=${encodeURIComponent(donus)}` : ""}`;
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: saglayici, options: { redirectTo: geri } });
    if (error) { setHata({ metin: authError(error, d) }); setMesgul(null); }
  }

  /** Girişten sonra: anahtar şehir profilden (başka cihazda değişmiş olabilir), sonra yönlendir */
  async function girisSonrasi() {
    try {
      const { data } = await supabaseBrowser().from("my_profile").select("city_slug").maybeSingle();
      const slug = (data as { city_slug?: string | null } | null)?.city_slug;
      if (slug) cerezSehir(slug);
    } catch { /* şehir eşitlenemedi — giriş yine geçerli */ }
    if (kip === "pencere") window.location.reload();
    else window.location.href = hedef;
  }

  async function girisYap() {
    if (!sifre) { setHata({ metin: d.auth.needPassword }); return; }
    setHata(null);
    setMesgul("eposta");
    const sb = supabaseBrowser();
    let { error } = await sb.auth.signInWithPassword({ email: eposta.trim(), password: sifre });
    /*
     * "Email not confirmed": hesap yeni açılmış ve onay bekliyorsa (son 10 dk) onay geçilip
     * bir kez daha deneniyor — sitenin kendi kodlu doğrulaması ayrı. Eski hesapta işe yaramaz.
     */
    if (error && /confirm/i.test(error.message)) {
      await sb.rpc("kayit_onayla", { p_email: eposta.trim() }).then(undefined, () => null);
      ({ error } = await sb.auth.signInWithPassword({ email: eposta.trim(), password: sifre }));
    }
    if (error) {
      setMesgul(null);
      setHata({ metin: authError(error, d) });
      return;
    }
    /* 74: başarılı giriş panelin giriş geçmişine (platform web; kimlik servisinin kancası yazdıysa yeni satır açılmaz) */
    await sb.rpc("giris_kaydet", { p: { kaynak: "web", olay: "giris", yontem: "password" } }).then(undefined, () => null);
    await girisSonrasi();
  }

  /** Kayıt 3. adım: ad ve il zorunlu; kullanıcı adı önerisi addan */
  function profilBitti() {
    if (!ad.trim()) { setHata({ metin: d.auth.needFirstName }); return; }
    if (!sehir) { setHata({ metin: d.auth.cityRequired }); return; }
    setHata(null);
    if (!kadi) setKadi(kullaniciAdiOner(ad, soyad));
    setAdim(3);
  }

  /** Kullanıcı adı uygunsa hesap açılır; ad, soyad, il ve kullanıcı adı kayıtla birlikte gider */
  async function kayitOl() {
    if (kadiDurumu !== "uygun") {
      if (kadiDurumu !== "bakiliyor") setHata({ metin: kadiDurumu === "alinmis" ? d.profile.usernameTaken : d.profile.usernameRules });
      return;
    }
    setHata(null);
    setMesgul("eposta");
    const sb = supabaseBrowser();
    const e = eposta.trim();
    const v = kadi.trim().toLowerCase();
    /* ⚠ anahtar adları `tg_handle_new_user` tetikleyicisiyle aynı: first_name, last_name, city_slug, username */
    const { data, error } = await sb.auth.signUp({
      email: e,
      password: sifre,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: { first_name: ad.trim(), last_name: soyad.trim() || null, city_slug: sehir, username: v, locale },
      },
    });

    /*
     * "Confirm email" açıkken var olan adres hata vermez; oturumsuz ve kimliği olmayan kullanıcı döner.
     * Oturum geldiyse kayıt kesin başarılıdır (kimlik listesine bakılmaz).
     */
    const zatenVar = kayitliHesapMi(error?.message ?? null, error || data.session ? null : (data.user?.identities?.length ?? null));
    if (zatenVar || error) {
      setMesgul(null);
      setHata(zatenVar
        ? { metin: d.auth.errAlreadyRegistered, eylem: { metin: d.auth.login, tikla: () => { setSifre(""); sifirla("giris", 1); } } }
        : { metin: authError(error, d) });
      return;
    }

    /* Seçilen şehir hemen geçerli: site ilk istekte çerezden okuyor */
    cerezSehir(sehir);

    /*
     * "Confirm email" açıkken signUp oturum vermez. Hesap yeni açıldığı için veritabanı
     * onayı geçer (son 10 dakika kuralı) ve aynı bilgilerle giriş yapılır; okur giriş
     * ekranına atılmaz. Onay yansıması gecikebildiği için bir kez daha denenir.
     */
    let oturum = Boolean(data.session);
    if (!oturum) {
      await sb.rpc("kayit_onayla", { p_email: e }).then(undefined, () => null);
      await fetch("/api/kayit-onay", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: e }),
      }).catch(() => null);
      let g = await sb.auth.signInWithPassword({ email: e, password: sifre });
      if (g.error) {
        await new Promise((r) => setTimeout(r, 800));
        g = await sb.auth.signInWithPassword({ email: e, password: sifre });
      }
      oturum = Boolean(g.data.session);
    }
    setOturumVar(oturum);
    setHesapAcildi(true);
    /* 74: kayıt panelin giriş geçmişine (platform web) */
    if (oturum) await sb.rpc("giris_kaydet", { p: { kaynak: "web", olay: "kayit", yontem: "password" } }).then(undefined, () => null);
    /* oturum yoksa profil yine tam (tetikleyici); okur giriş yapınca doğrudan hesabına gider */
    if (!oturum) { setMesgul(null); setAdim(4); return; }

    /* Kullanıcı adı aynı anda başkasına geçtiyse hesap adsız açıldı: aynı ekranda yenisi seçilir */
    const { data: p, error: pHata } = await sb.from("my_profile").select("username").maybeSingle();
    const yazilan = pHata ? v : String((p as { username?: string | null } | null)?.username ?? "");
    setMesgul(null);
    if (!yazilan) { setHata({ metin: d.profile.usernameTaken }); return; }
    setKayitliKadi(yazilan);
    setAdim(4);
    /* kısa bir "hazır" ekranından sonra kendiliğinden devam (düğme hemen geçirir) */
    zamanlayici.current = setTimeout(() => bitir(true), 2600);
  }

  /** Hesap açıldı ama kullanıcı adı yazılamadı (yarış): adı kaydet, profili tamamla */
  async function kadiKaydet() {
    if (kadiDurumu !== "uygun" && kadiDurumu !== "ayni") {
      if (kadiDurumu !== "bakiliyor") setHata({ metin: kadiDurumu === "alinmis" ? d.profile.usernameTaken : d.profile.usernameRules });
      return;
    }
    setHata(null);
    setMesgul("eposta");
    const v = kadi.trim().toLowerCase();
    const sorun = await kullaniciAdiKaydet(v, kayitliKadi, d);
    if (sorun) { setMesgul(null); setHata({ metin: sorun }); return; }
    setKayitliKadi(v);

    const profil = { first_name: ad.trim(), last_name: soyad.trim() || null, city_slug: sehir };
    const { error } = await supabaseBrowser().rpc("profil_tamamla", { p: profil });
    setMesgul(null);
    if (error) { setHata({ metin: d.auth.errGeneric }); return; }
    setAdim(4);
    /* kısa bir "hazır" ekranından sonra kendiliğinden devam (düğme hemen geçirir) */
    zamanlayici.current = setTimeout(() => bitir(true), 2600);
  }

  function bitir(oturum: boolean) {
    if (zamanlayici.current) { clearTimeout(zamanlayici.current); zamanlayici.current = null; }
    if (!oturum) { sifirla("giris", 1); return; }
    if (kip === "pencere") window.location.reload();
    else window.location.href = hedef;
  }

  function gonder(ev: FormEvent) {
    ev.preventDefault();
    if (mesgul) return;
    setHata(null);
    if (adim === 0) { if (epostaDenetle()) setAdim(1); return; }
    if (mod === "giris") { void girisYap(); return; }
    if (adim === 1) {
      const s = yeniSifreSorunu(sifre);
      if (s) { setHata({ metin: s === "kisa" ? d.auth.weakPassword : d.akis.sifreUzun }); return; }
      setAdim(2);
      return;
    }
    if (adim === 2) { profilBitti(); return; }
    if (adim === 3) void (hesapAcildi ? kadiKaydet() : kayitOl());
  }

  function sifremiUnuttum() {
    try { sessionStorage.setItem(SIFIRLAMA_EPOSTA_ANAHTARI, eposta.trim()); } catch { /* gizli sekme */ }
  }

  /* ── ekranlar ─────────────────────────────────────────────── */

  const etiketler = mod === "giris"
    ? [d.akis.adimEposta, d.akis.adimSifre]
    : [d.akis.adimEposta, d.akis.adimSifre, d.akis.adimProfil, d.akis.adimKullaniciAdi, d.akis.adimHazir];

  const ortak = {
    kip,
    kapat: kip === "pencere"
      ? { metin: d.common.close, tikla: kapat }
      : { metin: d.common.close, href: sonraki ?? href(locale, "home") },
    etiket: mod === "giris" ? d.auth.login : d.auth.signup,
    kapaniyor,
  };

  const gecisSatiri = (
    <p className="kb-akis-gecis">
      {mod === "giris" ? d.auth.noAccount : d.auth.hasAccount}{" "}
      <button type="button" onClick={() => sifirla(mod === "giris" ? "kayit" : "giris")}>
        {mod === "giris" ? d.auth.signup : d.auth.login}
      </button>
    </p>
  );
  const yasal = <p className="kb-akis-yasal">{d.auth.legal}</p>;
  const hataKutusu = hata ? <AkisHata eylem={hata.eylem}>{hata.metin}</AkisHata> : null;

  /* Site girişi kapalı */
  if (!girisAcik) {
    return (
      <AkisKabugu {...ortak} adimlar={[]} aktif={0} simge="account" baslik={d.auth.login} anahtar="kapali">
        <p className="kb-akis-not" role="status">{d.etkilesim.loginClosed}</p>
      </AkisKabugu>
    );
  }

  /* Kayıt kapalı */
  if (mod === "kayit" && !kayitAcik) {
    return (
      <AkisKabugu
        {...ortak} adimlar={[]} aktif={0} simge="account" baslik={d.auth.signupTitle} anahtar="kayit-kapali"
        birincil={{ metin: d.auth.login, tikla: () => sifirla("giris") }}
      >
        <p className="kb-akis-not" role="status">{kayitMesaji?.trim() || d.auth.registrationClosed}</p>
      </AkisKabugu>
    );
  }

  const sosyalVar = googleAcik || appleAcik;
  const sosyalBlok = (
    <>
      <SosyalDugmeler
        google={googleAcik} apple={appleAcik} mesgul={mesgul} tikla={(s) => void sosyal(s)}
        googleMetin={d.auth.withGoogle} appleMetin={d.auth.withApple} beklemeMetni={d.common.loading}
      />
      {sosyalVar && epostaAcik ? <AkisAyrac metin={d.auth.orEmail} /> : null}
    </>
  );

  /* E-postayla giriş/kayıt kapalı: yalnız açık sosyal yöntemler */
  if (!epostaAcik) {
    return (
      <AkisKabugu
        {...ortak} adimlar={[]} aktif={0} simge="account"
        baslik={mod === "giris" ? d.auth.loginTitle : d.auth.signupTitle} anahtar={`${mod}-sosyal`}
      >
        {sosyalBlok}
        {sosyalVar ? null : <p className="kb-akis-not" role="status">{d.etkilesim.loginClosed}</p>}
        {hataKutusu}
        {kayitAcik ? gecisSatiri : null}
        {yasal}
      </AkisKabugu>
    );
  }

  /* 1. adım: e-posta (giriş ve kayıt) */
  if (adim === 0) {
    return (
      <AkisKabugu
        {...ortak} adimlar={etiketler} aktif={0} simge="account"
        baslik={mod === "giris" ? d.auth.loginTitle : d.auth.signupTitle}
        alt={mod === "giris" ? d.akis.girisAlt : d.akis.kayitAlt}
        anahtar={`${mod}-0`}
        birincil={{ metin: d.common.next, form: formId, mesgul: mesgul === "eposta" }}
      >
        {sosyalBlok}
        <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form">
          <AkisAlan
            id={`${formId}-eposta`} etiket={d.auth.email} deger={eposta}
            degistir={(v) => { setEposta(v); if (epostaHatali) { setEpostaHatali(false); setHata(null); } }}
            tur="email" otomatik="email" girdiKipi="email" ilk hatali={epostaHatali} enCok={254}
          />
        </form>
        {hataKutusu}
        {kayitAcik ? gecisSatiri : null}
        {yasal}
      </AkisKabugu>
    );
  }

  /* Giriş 2. adım: şifre */
  if (mod === "giris") {
    return (
      <AkisKabugu
        {...ortak} adimlar={etiketler} aktif={1} simge="lock" baslik={d.akis.girisSifreBaslik}
        anahtar="giris-1"
        geri={{ metin: d.common.back, tikla: () => { setHata(null); setAdim(0); } }}
        birincil={{ metin: d.auth.login, form: formId, mesgul: mesgul === "eposta" }}
      >
        <EpostaCipi eposta={eposta} dil={locale} degistir={d.akis.degistir} tikla={() => { setHata(null); setAdim(0); }} />
        <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form">
          {/* şifre yöneticileri hangi hesabın şifresi olduğunu bilsin */}
          <input type="email" name="username" autoComplete="username" value={eposta} readOnly hidden />
          <AkisSifre
            id={`${formId}-sifre`} etiket={d.auth.password} deger={sifre} degistir={setSifre}
            otomatik="current-password" ilk gorunur={gorunur} gorunurlukDegistir={() => setGorunur((v) => !v)}
            goster={d.akis.sifreGoster} gizle={d.akis.sifreGizle}
          />
        </form>
        <a className="kb-akis-unuttum" href={href(locale, "reset-password")} onClick={sifremiUnuttum}>
          {d.profile.forgotPassword}
        </a>
        {hataKutusu}
      </AkisKabugu>
    );
  }

  /* Kayıt 2. adım: şifre */
  if (adim === 1) {
    const yeterli = sifre.length >= 8;
    return (
      <AkisKabugu
        {...ortak} adimlar={etiketler} aktif={1} simge="lock" baslik={d.akis.kayitSifreBaslik}
        alt={d.akis.kayitSifreAlt}
        anahtar="kayit-1"
        geri={{ metin: d.common.back, tikla: () => { setHata(null); setAdim(0); } }}
        birincil={{ metin: d.common.next, form: formId }}
      >
        <EpostaCipi eposta={eposta} dil={locale} degistir={d.akis.degistir} tikla={() => { setHata(null); setAdim(0); }} />
        <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form">
          <input type="email" name="username" autoComplete="username" value={eposta} readOnly hidden />
          <AkisSifre
            id={`${formId}-sifre`} etiket={d.auth.password} deger={sifre} degistir={setSifre}
            otomatik="new-password" ilk gorunur={gorunur} gorunurlukDegistir={() => setGorunur((v) => !v)}
            goster={d.akis.sifreGoster} gizle={d.akis.sifreGizle}
            ipucu={<span className="kb-akis-kosul" data-tamam={yeterli ? "1" : "0"}>{d.auth.passwordHint}</span>}
          />
        </form>
        {hataKutusu}
      </AkisKabugu>
    );
  }

  /* Kayıt 3. adım: profil */
  if (adim === 2) {
    return (
      <AkisKabugu
        {...ortak} adimlar={etiketler} aktif={2} simge="search" baslik={d.akis.profilBaslik}
        alt={d.akis.profilAlt}
        anahtar="kayit-2"
        geri={{ metin: d.common.back, tikla: () => { setHata(null); setAdim(1); } }}
        birincil={{ metin: d.common.next, form: formId }}
      >
        <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form">
          <div className="kb-akis-ikili">
            <AkisAlan id={`${formId}-ad`} etiket={d.auth.firstName} deger={ad} degistir={setAd} otomatik="given-name" ilk enCok={40} />
            <AkisAlan id={`${formId}-soyad`} etiket={d.auth.lastName} deger={soyad} degistir={setSoyad} otomatik="family-name" enCok={40} />
          </div>
          <CityField
            label={d.srv.province} value={sehir} cities={sehirler} onChange={setSehir}
            title={d.srv.pickCity} searchPlaceholder={d.srv.searchCity} emptyText={d.search.noResults} gorunum="akis"
          />
        </form>
        {hataKutusu}
      </AkisKabugu>
    );
  }

  /* Kayıt 4. adım: kullanıcı adı (zorunlu) — hesap bu adımda açılıyor; açıldıysa geri dönülmez */
  if (adim === 3) {
    return (
      <AkisKabugu
        {...ortak} adimlar={etiketler} aktif={3} simge="account" baslik={d.akis.kadiBaslik}
        alt={d.akis.kadiAlt}
        anahtar="kayit-3"
        geri={hesapAcildi ? null : { metin: d.common.back, tikla: () => { setHata(null); setAdim(2); } }}
        birincil={{ metin: hesapAcildi ? d.common.next : d.auth.signup, form: formId, mesgul: mesgul === "eposta" }}
      >
        <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form">
          <KullaniciAdiAlani id={`${formId}-kadi`} deger={kadi} degistir={(v) => { setKadi(v); setHata(null); }}
            durum={kadiDurumu} dict={d} ilk not={d.akis.kadiNot} />
        </form>
        {hataKutusu}
      </AkisKabugu>
    );
  }

  /* Kayıt bitti: kalp ve "Hesabın hazır" (53: onay simgesi ve alt satır kaldırıldı) */
  const simge: AkisSimgesi = "heart";
  return (
    <AkisKabugu
      {...ortak} adimlar={etiketler} aktif={4} simge={simge} baslik={d.auth.signupDone}
      anahtar="kayit-4"
      birincil={{ metin: oturumVar ? d.common.next : d.auth.login, tikla: () => bitir(oturumVar) }}
    >
      {null}
    </AkisKabugu>
  );
}

function EpostaCipi({ eposta, dil, degistir, tikla }: { eposta: string; dil: string; degistir: string; tikla: () => void }) {
  return (
    <div className="kb-akis-cip">
      <span className="kb-akis-cip-harf" aria-hidden>{basHarf(eposta, dil)}</span>
      <span className="kb-akis-cip-metin">{eposta}</span>
      <button type="button" onClick={tikla}>{degistir}</button>
    </div>
  );
}
