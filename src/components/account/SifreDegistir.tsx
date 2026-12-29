"use client";
import { useEffect, useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSozluk } from "@/i18n/SozlukBaglami";
import Tabaka from "@/components/ui/Tabaka";
import CodeInput from "./CodeInput";

/* ══════════════════════════════════════════════════════════════
   ŞİFRE DEĞİŞTİRME — ÜÇ ADIM

   1. Doğrulama kodu gönder
   2. Kodu gir  (10 yanlış deneme / gün)
   3. Yeni şifreyi iki kez yaz

   ┌─ NEDEN KOD ⚠️ ────────────────────────────────────────────┐
   │ Oturum açık bir cihaz başkasının eline geçerse şifre      │
   │ anında değiştirilebilirdi. E-postaya giden kod, cihazı    │
   │ ele geçirenin hesabı da kaçırmasını engelliyor.           │
   └──────────────────────────────────────────────────────────────┘

   ┌─ `/api/sifre-sifirla` KULLANILIYOR — KENDİ SİSTEMİM DEĞİL ⚠️ ┐
   │ Önce burada kendi Supabase RPC'lerim vardı (sifre_kod_iste  │
   │ vb.) ve mail için AYRI, yanlış isimli env değişkenleri      │
   │ (`MAIL_SERVICE_URL/KEY`) kullanan bir uç.                    │
   │                                                                │
   │ Oysa `/api/sifre-sifirla` zaten hazır ve doğru duruyordu:    │
   │ hız sınırı, kayıtlı adres kontrolü, üç adımlı akış, doğru    │
   │ env değişkenleri (`MAIL_API_URL/KEY`, `lib/mail.ts` ile      │
   │ paylaşımlı). Şifre değişimi de mail servisinde yapılıyor —   │
   │ `service_role` anahtarı yalnızca orada, siteye hiç girmiyor.│
   │                                                                │
   │ Kendi paralel sistemim silinip bu kullanılmaya başlandı.     │
   └──────────────────────────────────────────────────────────────┘
   44: kendi kabuğu kalktı — öbür ayar pencereleriyle aynı `Tabaka`
   (aynı genişlik, başlık, iç boşluk, alt düğmeler). Kod kutusu
   e-posta doğrulamasındaki altı haneli kutuyla aynı.
   ══════════════════════════════════════════════════════════════ */

/** Başarı ekranı birazdan kendiliğinden, kayarak kapanır */
function KendiligindenKapan({ kapan, ms }: { kapan: () => void; ms: number }) {
  useEffect(() => {
    const z = window.setTimeout(kapan, ms);
    return () => window.clearTimeout(z);
  }, [kapan, ms]);
  return null;
}

export default function SifreDegistir({
  acik, onKapat,
}: {
  acik: boolean;
  onKapat: () => void;
}) {
  const sb = supabaseBrowser();
  const d = useSozluk();
  const [adim, setAdim] = useState<1 | 2 | 3 | 4>(1);
  const [kod, setKod] = useState("");
  const [sifre, setSifre] = useState("");
  const [sifre2, setSifre2] = useState("");
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  /* Adım 1'de kendi adresimiz alınıyor, adım 3'te ticket kullanılıyor */
  const [eposta, setEposta] = useState<string | null>(null);
  const [bilet, setBilet] = useState<string | null>(null);

  /* Pencere kapanınca her şey sıfırlanıyor */
  useEffect(() => {
    if (acik) return;
    const z = setTimeout(() => {
      setAdim(1); setKod(""); setSifre(""); setSifre2("");
      setHata(null); setBilgi(null); setBilet(null);
    }, 300);
    return () => clearTimeout(z);
  }, [acik]);

  /* Arka plan kilidi, Esc ve odak `Tabaka`da; başarı ekranı 3 sn sonra kendiliğinden kapanıyor */

  /**
   * Sunucudan gelen hata KODUNU okunur metne çevirir.
   *
   * ⚠ ANAHTARLAR ÇEVRİLMİYOR (`mail_disabled` vb.): onlar
   *   `/api/sifre-sifirla` yanıtındaki kodlar, veri değeri.
   *   Çevrilen yalnızca karşılık gelen metin.
   */
  function hataMetni(kodStr: string, status: number): string {
    const bilinen: Record<string, string> = {
      mail_not_configured: d.profile.mailClosed,
      mail_disabled: d.profile.mailClosed,
      unreachable: d.profile.mailUnreachableRetry,
      timeout: d.profile.mailTimeoutRetry,
      send_failed: d.profile.codeSendFailed,
      not_registered: d.profile.emailNotFound,
      rate_limited: d.profile.tooManyTriesRetry,
      invalid_code: d.profile.codeWrongShort,
      expired: d.profile.codeExpired,
      invalid_ticket: d.profile.ticketInvalid,
      weak_password: d.profile.weakPasswordRule,
    };
    return bilinen[kodStr]
      ?? (status >= 500 ? d.common.serverUnreachable : d.common.errorTitle);
  }

  /*
   * 74 — GİRİŞLİYKEN OTURUMLA. Kod ve doğrulama artık adres aramadan, oturumun sahibi için veritabanında
   * (`sifre_degisim_kodu_iste` / `sifre_degisim_kodu_dogrula`): profil e-postası giriş adresinden kopsa da ya da
   * ağın IP'si engelli olsa da "bu adresle hesap yok" çıkmaz. Son adım (şifreyi yazmak) yine kimlik servisinde.
   * Veritabanı eskiyse (işlev yok) eski yol: `/api/sifre-sifirla`.
   */
  function sebepMetni(sebep: string | undefined): string {
    switch (sebep) {
      case "eposta_yok": return d.profile.ownEmailMissing;
      case "mail_kapali": return d.profile.mailClosed;
      case "bekle": case "sinir": case "deneme": return d.profile.tooManyTriesRetry;
      case "gecersiz": return d.profile.codeWrongShort;
      case "sure": return d.profile.codeExpired;
      default: return d.common.errorTitle;
    }
  }

  async function kodGonder() {
    setHata(null); setBekliyor(true);
    const { data, error } = await sb.rpc("sifre_degisim_kodu_iste", { p_locale: document.documentElement.lang || null });
    if (!error) {
      setBekliyor(false);
      const j = (data ?? {}) as { ok?: boolean; sebep?: string; email?: string };
      if (j.ok && j.email) {
        setEposta(j.email);
        setBilgi(d.profile.codeSentToAddress.replace("{email}", j.email));
        setAdim(2);
        return;
      }
      /* kod az önce gönderildiyse kod adımına geçilir (önceki kod geçerli) */
      if (j.sebep === "bekle" && j.email) {
        setEposta(j.email);
        setBilgi(d.profile.codeSentToAddress.replace("{email}", j.email));
        setAdim(2);
        return;
      }
      setHata(sebepMetni(j.sebep));
      return;
    }
    if (error.code !== "PGRST202") {
      setBekliyor(false);
      setHata(d.common.serverUnreachable);
      return;
    }

    /* Kendi adresimiz — kullanıcıya sormaya gerek yok */
    let adres = eposta;
    if (!adres) {
      const { data: u } = await sb.auth.getUser();
      adres = u.user?.email ?? null;
      setEposta(adres);
    }
    if (!adres) {
      setBekliyor(false);
      setHata(d.profile.ownEmailMissing);
      return;
    }

    try {
      const yanit = await fetch("/api/sifre-sifirla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "request", email: adres }),
      });
      setBekliyor(false);

      if (!yanit.ok) {
        const j = (await yanit.json().catch(() => ({}))) as { error?: string };
        setHata(hataMetni(j.error ?? "", yanit.status));
        return;
      }

      setBilgi(d.profile.codeSentToAddress.replace("{email}", adres));
      setAdim(2);
    } catch {
      setBekliyor(false);
      setHata(d.common.connectionFailed);
    }
  }

  async function kodDogrula(girilen: string = kod) {
    setHata(null);
    const kodTam = girilen.replace(/\D/g, "");
    if (kodTam.length !== 6) { setHata(d.profile.code6); return; }
    if (!eposta) { setHata(d.profile.requestCodeFirst); return; }
    setBekliyor(true);

    const { data, error } = await sb.rpc("sifre_degisim_kodu_dogrula", { p_kod: kodTam });
    if (!error) {
      setBekliyor(false);
      const j = (data ?? {}) as { ok?: boolean; sebep?: string; bilet?: string; email?: string };
      if (j.ok && j.bilet) {
        if (j.email) setEposta(j.email);
        setBilet(j.bilet);
        setAdim(3);
        return;
      }
      setHata(sebepMetni(j.sebep));
      return;
    }
    if (error.code !== "PGRST202") {
      setBekliyor(false);
      setHata(d.common.serverUnreachable);
      return;
    }

    try {
      const yanit = await fetch("/api/sifre-sifirla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "verify", email: eposta, code: kodTam }),
      });
      setBekliyor(false);

      const j = (await yanit.json().catch(() => ({}))) as { error?: string; ticket?: string };
      if (!yanit.ok || !j.ticket) {
        setHata(hataMetni(j.error ?? "", yanit.status));
        return;
      }

      setBilet(j.ticket);
      setAdim(3);
    } catch {
      setBekliyor(false);
      setHata(d.common.connectionFailed);
    }
  }

  async function sifreKaydet() {
    setHata(null);

    if (sifre.length < 8) { setHata(d.auth.weakPassword); return; }
    if (!/[a-zA-Z]/.test(sifre) || !/[0-9]/.test(sifre)) {
      setHata(d.profile.passwordNeedsLetterDigit); return;
    }
    if (sifre !== sifre2) { setHata(d.profile.passwordMismatch); return; }
    if (!eposta || !bilet) { setHata(d.profile.ticketInvalid); return; }

    setBekliyor(true);

    try {
      const yanit = await fetch("/api/sifre-sifirla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "confirm", email: eposta, ticket: bilet, password: sifre,
        }),
      });
      setBekliyor(false);

      if (!yanit.ok) {
        const j = (await yanit.json().catch(() => ({}))) as { error?: string };
        setHata(hataMetni(j.error ?? "", yanit.status));
        return;
      }

      setAdim(4);
    } catch {
      setBekliyor(false);
      setHata(d.common.connectionFailed);
    }
  }

  const donen = <span className="kb-akis-donen" aria-hidden />;
  const adimMetni = adim === 1 ? d.profile.sendCode : adim === 2 ? d.profile.verifyAction : d.profile.changePassword;
  const ileri = () => {
    if (bekliyor) return;
    if (adim === 1) void kodGonder();
    else if (adim === 2) void kodDogrula();
    else void sifreKaydet();
  };

  return (
    <Tabaka
      acik={acik}
      kapat={onKapat}
      baslik={d.profile.changePasswordTitle}
      yukseklik="oto"
      altlik={adim < 4 ? (kapan) => (
        <div className="kb-pencere-alt">
          <button type="button" className="kb-pencere-vazgec" onClick={kapan}>{d.common.cancel}</button>
          <button type="submit" form="kb-sifre-form" className="kb-pencere-ana" disabled={bekliyor}>
            {bekliyor ? donen : null}{adimMetni}
          </button>
        </div>
      ) : undefined}
    >
      {(kapan) => adim === 4 ? (
        <div className="kb-pencere-govde">
          <KendiligindenKapan kapan={kapan} ms={3000} />
          <div className="kb-pencere-tamam" role="status">
            <img src="/posta/ikon/lock.png" alt="" width={112} height={112} />
            <strong>{d.profile.passwordChanged}</strong>
            <span>{d.profile.dialogClosingSoon}</span>
          </div>
        </div>
      ) : (
        <form
          id="kb-sifre-form"
          className="kb-pencere-form"
          noValidate
          onSubmit={(e: FormEvent) => { e.preventDefault(); ileri(); }}
        >
          {/* Adım noktaları: üç adımın hangisinde olunduğu */}
          <div className="kb-pencere-noktalar" style={{ padding: 0 }} aria-hidden>
            {[1, 2, 3].map((n) => <span key={n} data-aktif={n === adim ? "" : undefined} />)}
          </div>

          {/*
            ⚠ ADIM GEÇİŞİ: düğmeye basılır basılmaz "bekliyor" durumuna
            geçiliyor (sunucu yanıtı 1-2 sn sürebiliyor) ve yeni adım
            yatay kayarak geliyor.
          */}
          <div key={adim} className="kb-pencere-adim kb-pencere-dizi" style={{ gap: 18 }}>
            {adim === 1 ? (
              <p className="kb-pencere-metin">{d.profile.changePasswordIntro}</p>
            ) : null}

            {adim === 2 ? (
              <>
                <p className="kb-pencere-metin">{bilgi ?? d.profile.enterCode}</p>
                <div className="kb-akis-alan">
                  <span className="kb-akis-etiket">{d.profile.code6Label}</span>
                  <CodeInput
                    value={kod}
                    onChange={(v) => { setKod(v); setHata(null); }}
                    disabled={bekliyor}
                    onComplete={(c) => void kodDogrula(c)}
                  />
                </div>
                <button type="button" className="kb-pencere-bag" disabled={bekliyor} onClick={() => void kodGonder()}>
                  {d.profile.resend}
                </button>
              </>
            ) : null}

            {adim === 3 ? (
              <>
                <div className="kb-akis-alan">
                  <label className="kb-akis-etiket" htmlFor="kb-sifre-yeni">{d.profile.newPassword}</label>
                  <input id="kb-sifre-yeni" className="field kb-akis-girdi" type="password" value={sifre}
                    autoComplete="new-password" autoFocus
                    onChange={(e) => { setSifre(e.target.value); setHata(null); }} />
                </div>
                <div className="kb-akis-alan">
                  <label className="kb-akis-etiket" htmlFor="kb-sifre-yeni2">{d.profile.newPasswordAgain}</label>
                  <input id="kb-sifre-yeni2" className="field kb-akis-girdi" type="password" value={sifre2}
                    autoComplete="new-password"
                    aria-invalid={sifre2 && sifre2 !== sifre ? true : undefined}
                    onChange={(e) => { setSifre2(e.target.value); setHata(null); }} />
                </div>
                <p className="kb-pencere-metin" style={{ fontSize: 14 }}>{d.profile.passwordRuleHint}</p>
              </>
            ) : null}

            {hata ? <p className="kb-pencere-hata" role="alert">{hata}</p> : null}
          </div>
        </form>
      )}
    </Tabaka>
  );
}
