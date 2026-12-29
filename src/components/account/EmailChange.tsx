"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/get-dictionary";
import { useToast } from "@/components/ui/Toast";
import Sheet from "@/components/ui/Sheet";
import CodeInput from "./CodeInput";

/**
 * E-POSTA DEĞİŞTİRME
 *
 * Ayrı bir pencerede: masaüstünde ortada, mobilde alttan kayan
 * tabaka. İşlem bitince aşağı doğru kapanır.
 *
 * İki adım: yeni adres → o adrese gelen 6 haneli kod.
 * Kod YENİ adrese gidiyor; böylece adresin gerçekten kullanıcıya
 * ait olduğu doğrulanmış oluyor.
 */
export default function EmailChange({
  current, dict, onChanged, dugmeSinifi, dugmeMetni,
}: {
  current: string | null;
  dict: Dictionary;
  onChanged: (email: string) => void;
  /** 43: hesap ayarlarındaki satır düğmesi görünümü (verilirse satır içi stil uygulanmaz) */
  dugmeSinifi?: string;
  /** 43: satırda kısa metin ("Değiştir"); pencere başlığı yine "E-postayı değiştir" */
  dugmeMetni?: string;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const t = useToast();
  const router = useRouter();

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  function close() {
    setOpen(false);
    setStep(0); setCode(""); setEmail("");
  }

  async function requestCode() {
    if (!email.includes("@")) { t.error(dict.profile.emailInvalid); return; }
    setBusy(true);
    const sb = supabaseBrowser();
    /*
     * ⚠ KOD İSTEMCİYE GELMİYOR (yama 214).
     *   Eskiden `request_email_change` kodu yanıtta döndürüyor,
     *   burası da onu `/api/eposta-degistir`e "gönder" diye
     *   veriyordu — herkes kodu doğrudan alıp sahibi olmadığı
     *   adresi doğrulayabiliyordu. Şimdi kod veritabanında üretilip
     *   doğrudan posta kuyruğuna yazılıyor.
     */
    const { data, error } = await sb.rpc("eposta_degisimi_iste", {
      p_yeni: email.trim(),
      p_locale: document.documentElement.lang || null,
    });
    setBusy(false);

    if (error) { t.error(dict.profile.codeSendFailed); return; }

    const j = (data ?? {}) as { ok?: boolean; sebep?: string; bekle?: number };
    if (!j.ok) {
      if (j.sebep === "bekle") { setStep(1); setWait(j.bekle ?? 120); return; }
      const metin: Record<string, string> = {
        gecersiz: dict.profile.emailInvalid,
        ayni: dict.profile.emailInvalid,
        kullaniliyor: dict.auth.alreadyRegistered,
        mail_kapali: dict.profile.mailClosed,
        sinir: dict.profile.codeSendFailed,
      };
      t.error(metin[j.sebep ?? ""] ?? dict.profile.codeSendFailed);
      return;
    }

    setStep(1);
    setWait(120);
  }

  async function verify(c: string) {
    setBusy(true);
    const sb = supabaseBrowser();
    const { data, error } = await sb.rpc("verify_email_change", { p_code: c });
    setBusy(false);

    /* 43: veritabanı iletisi okura gösterilmiyor (İngilizce/ASCII) — oturum düştüyse onu, değilse "kod hatalı" */
    if (error) { t.error(error.code === "42501" ? dict.profile.sessionExpired : dict.profile.codeWrong); setCode(""); return; }
    if (!data) { t.error(dict.profile.codeWrong); setCode(""); return; }

    t.success(dict.profile.emailChanged);
    onChanged(String(data));
    close();
    /*
     * ⚠ SUNUCU VERİSİ DE TAZELENİYOR.
     *   Bu sayfa bir sunucu bileşeni: e-posta, doğrulama tarihi
     *   ve bunlara bakan diğer kartlar ilk yüklemede gelen
     *   değerlerle çizilmişti. Yalnızca `onChanged` çağırmak bu
     *   kartı düzeltiyor ama sayfanın geri kalanı eski adresle
     *   kalıyordu (okur ancak F5 ile görüyordu). `refresh`
     *   sunucuyu yeniden çalıştırıyor, sayfa yeniden
     *   yüklenmeden güncel değerler iniyor.
     */
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={dugmeSinifi}
        style={dugmeSinifi ? undefined : {display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, textAlign: "center",
          height: 40, padding: "0 16px", borderRadius: 18,
          background: "var(--s2)", color: "var(--tx)",
          fontSize: 13.5, fontWeight: 700,
        }}
      >
        {dugmeMetni ?? dict.profile.changeEmail}
      </button>

      {/* 44: öbür ayar pencereleriyle aynı kabuk, alan ve düğmeler */}
      <Sheet
        open={open}
        onClose={close}
        title={dict.profile.changeEmail}
        footer={(kapan) => (
          <div className="kb-pencere-alt">
            <button type="button" className="kb-pencere-vazgec" onClick={kapan} disabled={busy}>{dict.common.cancel}</button>
            {step === 0 ? (
              <button type="submit" form="kb-eposta-form" className="kb-pencere-ana" disabled={busy || !email.includes("@")}>
                {busy ? <span className="kb-akis-donen" aria-hidden /> : null}
                {dict.profile.sendCode}
              </button>
            ) : (
              <button type="button" className="kb-pencere-ana" onClick={() => void verify(code)} disabled={busy || code.length !== 6}>
                {busy ? <span className="kb-akis-donen" aria-hidden /> : null}
                {dict.auth.save}
              </button>
            )}
          </div>
        )}
      >
        {step === 0 ? (
          <form
            id="kb-eposta-form"
            className="kb-pencere-dizi"
            style={{ gap: 18 }}
            noValidate
            onSubmit={(e) => { e.preventDefault(); if (!busy && email.includes("@")) void requestCode(); }}
          >
            <p className="kb-pencere-metin">
              {dict.profile.currentEmail}: <strong>{current}</strong>
            </p>
            <div className="kb-akis-alan">
              <label className="kb-akis-etiket" htmlFor="kb-eposta-yeni">{dict.profile.newEmail}</label>
              <input
                id="kb-eposta-yeni"
                className="field kb-akis-girdi"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </form>
        ) : (
          <div key="kod" className="kb-pencere-dizi kb-pencere-adim" style={{ gap: 18 }}>
            <p className="kb-pencere-metin">
              {dict.profile.codeSentTo} <strong>{email}</strong>
            </p>
            <CodeInput value={code} onChange={setCode} disabled={busy} onComplete={(c) => void verify(c)} />
            <button type="button" className="kb-pencere-bag" onClick={() => void requestCode()} disabled={busy || wait > 0}>
              {wait > 0 ? `${dict.profile.resend} (${wait})` : dict.profile.resend}
            </button>
          </div>
        )}
      </Sheet>
    </>
  );
}