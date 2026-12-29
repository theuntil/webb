"use client";
import { useEffect, useState, type FormEvent } from "react";
import { href, type Locale } from "@/i18n/config";
import { useSozluk } from "@/i18n/SozlukBaglami";
import CodeInput from "@/components/account/CodeInput";
import { epostaSorunu, yeniSifreSorunu } from "@/lib/giris-akisi";
import AkisKabugu, { AkisAlan, AkisHata, AkisSifre } from "./AkisKabugu";
import { SIFIRLAMA_EPOSTA_ANAHTARI } from "./GirisAkisi";

/**
 * ŞİFRE SIFIRLAMA — DÖRT ADIM (panelin kurulum ekranı düzeninde)
 *
 *   1. E-posta       → kod gönderilir, kendiliğinden kod adımına geçilir
 *   2. Kod           ← sunucuda doğrulanır; yanlışsa ilerlenmez (6 hane dolunca kendiliğinden denenir)
 *   3. Yeni şifre    ← iki kez (geri dönüşü olmayan işlem; yazım hatası hesabı kilitlemesin)
 *   4. Hazır         → giriş ya da ana sayfa
 *
 * Kod tek kullanımlık: doğrulanınca sunucu bilet verir, şifre o biletle yazılır.
 * 3. adımdan geri dönüş kod adımına değil e-posta adımına (kod harcandı).
 */
export default function ResetPassword({ locale }: { locale: Locale }) {
  const d = useSozluk();
  const [adim, setAdim] = useState(0);
  const [eposta, setEposta] = useState("");
  const [kod, setKod] = useState("");
  /** Kod doğrulandığında sunucudan gelen tek kullanımlık bilet */
  const [bilet, setBilet] = useState("");
  const [sifre, setSifre] = useState("");
  const [sifre2, setSifre2] = useState("");
  const [gorunur, setGorunur] = useState(false);
  /** Yeniden gönderme sayacı — iki dakika */
  const [bekle, setBekle] = useState(0);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [epostaHatali, setEpostaHatali] = useState(false);

  /* Girişteki "Şifremi unuttum"dan gelen adres (URL'ye yazılmadan) */
  useEffect(() => {
    try {
      const e = sessionStorage.getItem(SIFIRLAMA_EPOSTA_ANAHTARI);
      if (e) setEposta(e);
    } catch { /* gizli sekme */ }
  }, []);

  useEffect(() => {
    if (bekle <= 0) return;
    const id = setTimeout(() => setBekle((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [bekle]);

  async function kodIste() {
    const s = epostaSorunu(eposta);
    if (s) {
      setEpostaHatali(true);
      setHata(s === "bos" ? d.auth.needEmail : s === "at" ? d.auth.emailNeedsAt
        : s === "turkce" ? d.auth.emailNoTurkish : s === "bosluk" ? d.auth.emailNoSpace : d.profile.emailInvalid);
      return;
    }
    setMesgul(true);
    setHata(null);
    try {
      const res = await fetch("/api/sifre-sifirla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "request", email: eposta.trim() }),
      });
      /* ⚠ 429 için yorum sınırı iletisi ("Saatlik yorum sınırı") gösteriliyordu */
      if (res.status === 429) throw new Error(d.profile.tooManyTriesRetry);
      if (res.status === 404) throw new Error(d.profile.emailNotRegistered);
      if (!res.ok) throw new Error(d.profile.codeSendFailed);
      setEposta(eposta.trim());
      setKod("");
      setAdim(1);
      setBekle(120);
    } catch (err) {
      setHata(err instanceof Error && err.message ? err.message : d.profile.codeSendFailed);
    } finally {
      setMesgul(false);
    }
  }

  async function kodDogrula(deger = kod) {
    if (deger.replace(/\D/g, "").length !== 6 || mesgul) return;
    setMesgul(true);
    setHata(null);
    try {
      const res = await fetch("/api/sifre-sifirla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "verify", email: eposta.trim(), code: deger.replace(/\D/g, "") }),
      });
      const j = (await res.json().catch(() => ({}))) as { ticket?: unknown };
      if (!res.ok || !j.ticket) {
        setKod("");
        throw new Error(res.status === 429 ? d.profile.tooManyTriesRetry : d.profile.codeWrong);
      }
      setBilet(String(j.ticket));
      setAdim(2);
    } catch (err) {
      setHata(err instanceof Error && err.message ? err.message : d.common.error);
    } finally {
      setMesgul(false);
    }
  }

  async function bitir() {
    const s = yeniSifreSorunu(sifre);
    if (s) { setHata(s === "kisa" ? d.auth.weakPassword : d.akis.sifreUzun); return; }
    if (sifre !== sifre2) { setHata(d.profile.passwordMismatch); return; }
    setMesgul(true);
    setHata(null);
    try {
      const res = await fetch("/api/sifre-sifirla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "confirm", email: eposta.trim(), ticket: bilet, password: sifre }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: unknown };
      if (!res.ok) {
        /* Bilet süresi dolduysa baştan kod alınmalı */
        if (j.error === "invalid_ticket") {
          setAdim(0); setKod(""); setBilet(""); setSifre2("");
          throw new Error(d.profile.ticketExpired);
        }
        if (j.error === "weak_password") throw new Error(d.auth.weakPassword);
        if (res.status === 429) throw new Error(d.profile.tooManyTries);
        throw new Error(d.common.error);
      }
      /* girişte adres hazır gelsin */
      try { sessionStorage.setItem(SIFIRLAMA_EPOSTA_ANAHTARI, eposta.trim()); } catch { /* gizli sekme */ }
      setAdim(3);
    } catch (err) {
      setHata(err instanceof Error && err.message ? err.message : d.common.error);
    } finally {
      setMesgul(false);
    }
  }

  function gonder(e: FormEvent) {
    e.preventDefault();
    if (mesgul) return;
    if (adim === 0) void kodIste();
    else if (adim === 1) void kodDogrula();
    else if (adim === 2) void bitir();
  }

  const formId = "kb-akis-sifirla";
  const etiketler = [d.akis.adimEposta, d.akis.adimKod, d.akis.adimSifre, d.akis.adimHazir];
  const ortak = {
    kip: "sayfa" as const,
    kapat: { metin: d.common.close, href: href(locale, "login") },
    etiket: d.profile.resetTitle,
    adimlar: etiketler,
  };
  const hataKutusu = hata ? <AkisHata>{hata}</AkisHata> : null;

  if (adim === 3) {
    return (
      <AkisKabugu
        {...ortak} aktif={3} simge="target" baslik={d.akis.sifreTamamBaslik} alt={d.akis.sifreTamamAlt} anahtar="s-3"
        geri={{ metin: d.common.goHome, tikla: () => { window.location.href = href(locale, "home"); } }}
        birincil={{ metin: d.auth.login, tikla: () => { window.location.href = href(locale, "login"); } }}
      >
        <span className="kb-akis-onay" aria-hidden>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
      </AkisKabugu>
    );
  }

  if (adim === 2) {
    const uyusmuyor = sifre2.length > 0 && sifre !== sifre2;
    return (
      <AkisKabugu
        {...ortak} aktif={2} simge="account" baslik={d.profile.newPasswordTitle} anahtar="s-2"
        geri={{ metin: d.common.back, tikla: () => { setAdim(0); setKod(""); setBilet(""); setSifre2(""); setHata(null); } }}
        birincil={{ metin: d.auth.save, form: formId, mesgul, kapali: sifre.length < 8 || sifre !== sifre2 }}
      >
        <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form">
          <input type="email" name="username" autoComplete="username" value={eposta} readOnly hidden />
          <AkisSifre
            id={`${formId}-sifre`} etiket={d.profile.newPassword} deger={sifre} degistir={setSifre}
            otomatik="new-password" ilk gorunur={gorunur} gorunurlukDegistir={() => setGorunur((v) => !v)}
            goster={d.akis.sifreGoster} gizle={d.akis.sifreGizle}
            ipucu={<span className="kb-akis-kosul" data-tamam={sifre.length >= 8 ? "1" : "0"}>{d.auth.passwordHint}</span>}
          />
          {/* ⚠ Tekrar alanında göz düğmesi bilerek yok: görmeden doğru yazabildiğini kanıtlıyor */}
          <div className="kb-akis-alan">
            <label className="kb-akis-etiket" htmlFor={`${formId}-sifre2`}>{d.profile.newPasswordAgain}</label>
            <input
              id={`${formId}-sifre2`} className="field kb-akis-girdi" type="password" value={sifre2}
              onChange={(e) => setSifre2(e.target.value)} autoComplete="new-password" maxLength={200}
              aria-invalid={uyusmuyor || undefined}
            />
            {uyusmuyor ? <span className="kb-akis-ipucu" data-hata="1" role="alert">{d.profile.passwordMismatch}</span> : null}
          </div>
        </form>
        {hataKutusu}
      </AkisKabugu>
    );
  }

  if (adim === 1) {
    return (
      <AkisKabugu
        {...ortak} aktif={1} simge="plane" baslik={d.profile.enterCode}
        alt={d.profile.codeSentToAddress.replace("{email}", eposta)} anahtar="s-1"
        geri={{ metin: d.common.back, tikla: () => { setAdim(0); setKod(""); setHata(null); } }}
        birincil={{ metin: d.common.next, form: formId, mesgul, kapali: kod.replace(/\D/g, "").length !== 6 }}
      >
        <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form kb-akis-kod">
          <CodeInput value={kod} onChange={(v) => { setKod(v); if (hata) setHata(null); }} disabled={mesgul} onComplete={(k) => void kodDogrula(k)} />
        </form>
        <p className="kb-akis-not">{d.dogrulama.spam}</p>
        <button type="button" className="kb-akis-yeniden" disabled={mesgul || bekle > 0} onClick={() => void kodIste()}>
          {bekle > 0 ? d.auth.codeResendIn.replace("{n}", String(bekle)) : d.profile.resend}
        </button>
        {hataKutusu}
      </AkisKabugu>
    );
  }

  return (
    <AkisKabugu
      {...ortak} aktif={0} simge="lock" baslik={d.profile.resetTitle} alt={d.profile.resetSub} anahtar="s-0"
      birincil={{ metin: d.profile.sendCode, form: formId, mesgul }}
    >
      <form id={formId} onSubmit={gonder} noValidate className="kb-akis-form">
        <AkisAlan
          id={`${formId}-eposta`} etiket={d.auth.email} deger={eposta}
          degistir={(v) => { setEposta(v); if (epostaHatali) { setEpostaHatali(false); setHata(null); } }}
          tur="email" otomatik="email" girdiKipi="email" ilk hatali={epostaHatali} enCok={254}
        />
      </form>
      {hataKutusu}
      <p className="kb-akis-gecis">
        <a href={href(locale, "login")}>{d.akis.giriseDon}</a>
      </p>
    </AkisKabugu>
  );
}
