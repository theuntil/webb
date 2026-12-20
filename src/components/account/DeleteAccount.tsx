"use client";
import { useOzellik } from "@/components/site/SozlesmeSaglayici";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser, oturumTazele } from "@/lib/supabase/client";
import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import Tabaka from "@/components/ui/Tabaka";

/* ══════════════════════════════════════════════════════════════
   HESAP SİLME

   ┌─ ESKİ HÂLİ HİÇ ÇALIŞMIYORDU ⚠️ ───────────────────────────┐
   │ Kullanıcı adını yazdırıp onu `p_confirm` olarak            │
   │ gönderiyordu. Veritabanı ise 'HESABIMI SİL' bekliyordu.    │
   │ İkisi hiçbir zaman eşleşmedi: düğme her seferinde          │
   │ "Onay metni hatalı" ile düşüyordu, hesap silinmiyordu.     │
   └──────────────────────────────────────────────────────────────┘

   ┌─ NEDEN KULLANICI ADI DEĞİL, PAROLA ⚠️ ────────────────────┐
   │ Kullanıcı adı gizli bilgi değil: profil sayfasında,       │
   │ yorumların altında, adres çubuğunda yazıyor. Yani         │
   │ "kullanıcı adını yaz" adımı yalnızca KAZAYI önlüyordu,    │
   │ kötü niyeti hiç önlemiyordu.                                │
   │                                                              │
   │ Açık kalmış bir oturumu bulan kişi hesabı tek tıkla       │
   │ silebiliyordu. Parola sorulduğunda bu kapanıyor.           │
   │                                                              │
   │ ⚠ DOĞRULAMA BURADA DEĞİL, VERİTABANINDA.                   │
   │ Parolayı burada kontrol edip sonra silme çağrısı yapmak   │
   │ hiçbir şey korumaz: RPC oturum sahibine açık, isteyen      │
   │ doğrudan çağırıp bu dosyayı atlayabilir. O yüzden parola  │
   │ `hesabimi_sil` fonksiyonunun İÇİNDE doğrulanıyor.          │
   └──────────────────────────────────────────────────────────────┘

   Yorumlar SİLİNMEZ, anonimleşir — 5651 sayılı kanun kayıt
   tutmayı zorunlu kılıyor. Kullanıcıya açıkça yazılıyor.
   ══════════════════════════════════════════════════════════════ */

/** `hesap_silme_bilgi()` dönüşü */
type SilmeBilgi = {
  /** true → parola sor · false → onay metni iste (Google/Apple) */
  parolali: boolean;
  /** Silinmesi sakıncalı hesap: 'rol' | 'haber' | null */
  engel: "rol" | "haber" | null;
  haber_sayisi: number;
};

/** `hesabimi_sil()` dönüşü */
type SilmeSonuc = {
  ok: boolean;
  sebep?: "parola" | "onay" | "cok_deneme" | "rol" | "haber";
  kalan_sn?: number;
  haber_sayisi?: number;
};

export default function DeleteAccount({
  locale, dict,
}: {
  locale: Locale;
  dict: Dictionary;
}) {
  const silmeAcik = useOzellik("hesap_silme");
  const [acik, setAcik] = useState(false);

  /* yama 312: panel › Üyelik ve etkileşim › "Hesap silme" kapalı (sunucu da reddediyor) */
  if (!silmeAcik) {
    return (
      <section style={{ marginTop: 28 }}>
        <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.55 }}>{dict.etkilesim.deleteClosedNoMail}</p>
      </section>
    );
  }

  return (
    <section style={{
      background: "var(--s1)",
      border: "1px solid rgba(229,72,77,.35)",
      borderRadius: 20, padding: 18,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 8 }}>
        <Icon name="warn" size={16} color="#E5484D" />
        <h2 style={{ fontSize: 15, fontWeight: 800, color: "#E5484D" }}>
          {dict.profile.deleteAccount}
        </h2>
      </div>

      <p style={{ fontSize: 13, color: "var(--mu)", lineHeight: 1.6, marginBottom: 14 }}>
        {dict.profile.deleteNote}
      </p>

      <button
        type="button"
        onClick={() => setAcik(true)}
        style={{
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          gap: 7, height: 42, padding: "0 18px", borderRadius: 18,
          background: "rgba(229,72,77,.12)", color: "#E5484D",
          fontSize: 14, fontWeight: 700, cursor: "pointer", border: "none",
        }}
      >
        {dict.profile.deleteAccount}
      </button>

      {acik && (
        <SilmePenceresi
          locale={locale}
          dict={dict}
          onKapat={() => setAcik(false)}
        />
      )}
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────
   PENCERE
   ────────────────────────────────────────────────────────────── */
/* 43: hesap ayarlarındaki "Hesabımı sil" satırı da bu pencereyi açıyor */
export function SilmePenceresi({
  locale, dict, onKapat,
}: {
  locale: Locale;
  dict: Dictionary;
  onKapat: () => void;
}) {
  const [bilgi, setBilgi] = useState<SilmeBilgi | null>(null);
  const [deger, setDeger] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bitti, setBitti] = useState(false);
  const girdiRef = useRef<HTMLInputElement>(null);

  /*
   * ⚠ HANGİ KUTU AÇILACAĞI SUNUCUDAN SORULUYOR.
   * Google/Apple ile açılan hesabın parolası yok; ona parola
   * sormak hiç geçilemeyen bir kapı olurdu. `parolali` bilgisi
   * tarayıcıda bilinemiyor, `hesap_silme_bilgi()` söylüyor.
   */
  useEffect(() => {
    let iptal = false;
    (async () => {
      /*
       * ⚠ ÖNCE OTURUM TAZELENİYOR.
       * Süresi geçmiş jetonla bu çağrı 401 "JWT expired" dönüyor
       * ve kutu "bir hata oluştu" diye açılıyordu — oysa sorun
       * hesapta değil, jetondaydı (bkz. `oturumTazele`).
       */
      if (!(await oturumTazele())) {
        if (!iptal) {
          setHata(dict.profile.sessionExpired);
          setBilgi({ parolali: false, engel: null, haber_sayisi: 0 });
        }
        return;
      }
      const sb = supabaseBrowser();
      const { data, error } = await sb.rpc("hesap_silme_bilgi");
      if (iptal) return;
      if (error || !data) {
        /*
         * ⚠ 401 BURADA DA AYRI.
         * Jeton ölmüşse "bir hata oluştu" demek yanıltıcı;
         * kullanıcı tekrar deneyip aynı duvara çarpıyordu.
         */
        const kod = (error as { code?: string } | null)?.code;
        setHata(kod === "PGRST301" || kod === "42501"
          ? dict.profile.sessionExpired
          : dict.common.error);
        /* Bilinmiyorsa parola sorulur — iki durumdan güvenli olanı */
        setBilgi({ parolali: true, engel: null, haber_sayisi: 0 });
        return;
      }
      setBilgi(data as SilmeBilgi);
    })();
    return () => { iptal = true; };
  }, [dict]);

  /* Kutu açılır açılmaz imleç alanda olsun */
  useEffect(() => {
    if (bilgi && !bilgi.engel) girdiRef.current?.focus();
  }, [bilgi]);

  /*
   * ⚠ SİLME SIRASINDA KAPATILAMIYOR.
   * İstek yoldayken pencere kapanırsa kullanıcı hesabının
   * silinip silinmediğini bilemez. `mesgul` ve `bitti`
   * durumlarında Escape ve dışa tıklama devre dışı.
   */
  const kilit = mesgul || bitti;

  /* 44: Esc, dışa tıklama ve kapat düğmesi `Tabaka`da; `kilitli` iken hiçbiri çalışmıyor */

  async function sil(e: React.FormEvent) {
    e.preventDefault();
    if (mesgul || !bilgi) return;
    setMesgul(true); setHata(null);

    /*
     * ┌─ PAROLA KAPISI KALDIRILDI ⚠️ ─────────────────────────┐
     * │ Doğru parola REDDEDİLİYORDU. Sunucu tarafı kontrol   │
     * │ `crypt(parola, hash) = hash` ile yapılıyordu; sınandı:│
     * │   bcrypt   → doğru parola true   ✓                   │
     * │   argon2id → doğru parolada BİLE false  ✗            │
     * │ GoTrue'nun yeni sürümleri argon2id kullanıyor ve      │
     * │ pgcrypto onu doğrulayamıyor. Kullanıcı doğru          │
     * │ parolasını yazıp "parola yanlış" alıyor, hesabını    │
     * │ hiçbir zaman silemiyordu.                              │
     * │                                                         │
     * │ Artık parola sorulmuyor; yerine açık bir onay         │
     * │ penceresi var. Oturum zaten doğrulanmış durumda.      │
     * └─────────────────────────────────────────────────────────┘
     *
     * ⚠ SUNUCU TARAFI KURALLAR AYNEN DURUYOR: oturum şart,
     *   yönetici silinemez, haberi olan yazar silinemez.
     */
    /*
     * ⚠ GERİ ALINAMAZ İŞLEM — ÖNCE OTURUM.
     * Jeton ölmüşse istek 401 dönüyor, kullanıcı "silindi mi,
     * silinmedi mi" bilmiyordu. Tazelenemiyorsa hiç denenmiyor.
     */
    if (!(await oturumTazele())) {
      setHata(dict.profile.sessionExpired);
      setMesgul(false);
      return;
    }

    const sb = supabaseBrowser();
    /*
     * ⚠ PAROLA/ONAY GERİ GELDİ — YAMA 208.
     *   `null, null` gönderiliyordu çünkü sunucu bir süre bu
     *   alanları HİÇ OKUMUYORDU (yama 195 kimlik doğrulama
     *   bölümünü düşürmüştü). Yama 208 onu geri getirdi ve
     *   artık `parolali` alanına göre doğru değer gönderiliyor.
     *
     * ⚠ argon2 SORUNU ÇÖZÜLDÜ, KAPI KALMADI DEĞİL.
     *   pgcrypto argon2 hash'ini doğrulayamıyor; bu yüzden
     *   sunucu artık hash TÜRÜNE bakıyor ve doğrulayamadığı
     *   hash'te parola yerine onay metni istiyor. Yani parola
     *   kutusu yalnızca gerçekten doğrulanabilen (bcrypt)
     *   hesaplarda çıkıyor ve kimse kapıda kalmıyor.
     */
    const { data, error } = await sb.rpc("hesabimi_sil", {
      p_parola: bilgi.parolali ? deger : null,
      /*
       * ⚠ PAROLASIZ HESAPTA ARTIK METİN GÖNDERİLMİYOR.
       *   Kutu kalktığı için `deger` hep boş; `null` göndermek
       *   sunucudaki "metin verildiyse doğru olmalı" kuralına
       *   (YAMA 272) açıkça "verilmedi" demek.
       */
      p_onay: null,
    });

    if (error) {
      /*
       * ⚠ 401 AYRI MESAJ ALIYOR.
       * Hem oturumsuz çağrı (42501) hem süresi geçmiş jeton
       * (PGRST301) 401 veriyor; ikisi de "hesap silinemedi"
       * değil "tekrar giriş yap" demek.
       */
      const kod = (error as { code?: string }).code;
      setHata(kod === "PGRST301" || kod === "42501"
        ? dict.profile.sessionExpired
        : dict.profile.deleteFailed);
      setMesgul(false);
      return;
    }

    const sonuc = (data ?? {}) as SilmeSonuc;

    if (!sonuc.ok) {
      setHata(sebepMetni(sonuc, dict));
      setMesgul(false);
      setDeger("");
      girdiRef.current?.focus();
      return;
    }

    /*
     * ⚠ DOSYALAR ARTIK TARAYICIDAN SİLİNMİYOR.
     * Eskiden fonksiyon dosya listesini döndürüyor, burada
     * tek tek siliniyordu. Ama silme ucu geçerli oturum
     * istiyor ve hemen ardından çıkış yapılıyor: istekler 401
     * dönüyor, sekme kapanırsa hiç gitmiyordu. Profil
     * fotoğrafı R2'de kalıyordu.
     *
     * Dosyalar şimdi `hesabimi_sil` içinde sunucu tarafındaki
     * silme kuyruğuna giriyor — oturuma bağlı değil.
     */
    setBitti(true);
    await sb.auth.signOut();
    window.location.href = href(locale, "home");
  }

  /*
   * ⚠ ALAN BOŞKEN DÜĞME KAPALI.
   *   Bir süre "tek koşul işlemin sürmemesi" idi; artık sunucu
   *   parola ya da onay metni istiyor (yama 208) ve boş
   *   göndermek kullanıcıya sebebi anlaşılmaz bir hata
   *   döndürürdü.
   */
  /*
   * ⚠ PAROLASIZ HESAPTA DOLDURULACAK ALAN YOK.
   *   Koşul "kutu dolu mu" diye soruyordu; kutu kalkınca düğme
   *   parolasız hesapta HİÇ etkinleşmezdi — silme tamamen
   *   imkânsız hâle gelirdi. Artık parola yalnızca parolalı
   *   hesapta aranıyor.
   */
  const gonderilebilir = !mesgul
    && (!bilgi?.parolali || deger.trim().length > 0);

  /*
   * 44: kendi kabuğu kalktı — öbür ayar pencereleriyle aynı `Tabaka`
   * (aynı genişlik, başlık, iç boşluk, alt düğmeler). Kabuk zaten
   * gövdeye taşınıyor (portal): üst katmandaki `transform` pencereyi
   * kartın içine düşürmüyor.
   */
  return (
    <Tabaka
      acik
      kapat={onKapat}
      kilitli={kilit}
      rol="alertdialog"
      baslik={dict.profile.deleteDialogTitle}
      yukseklik="oto"
      altlik={(kapan) => !bilgi || bilgi.engel ? (
        <div className="kb-pencere-alt">
          <button type="button" className="kb-pencere-vazgec kb-pencere-tam" onClick={kapan}>
            {bilgi?.engel ? dict.common.close : dict.profile.deleteCancel}
          </button>
        </div>
      ) : (
        <div className="kb-pencere-alt">
          <button type="button" className="kb-pencere-vazgec" onClick={kapan} disabled={mesgul}>
            {dict.profile.deleteCancel}
          </button>
          <button type="submit" form="kb-sil-form" className="kb-pencere-tehlike" disabled={!gonderilebilir}>
            {mesgul ? <span className="kb-akis-donen" aria-hidden /> : null}
            {dict.profile.deleteForever}
          </button>
        </div>
      )}
    >
      {/* Bilgi gelene kadar hiçbir alan gösterilmiyor */}
      {!bilgi ? (
        <div className="kb-pencere-govde">
          <p className="kb-pencere-metin">{dict.common.loading}</p>
          {hata ? <p className="kb-pencere-hata" role="alert" style={{ marginTop: 14 }}>{hata}</p> : null}
        </div>
      ) : bilgi.engel ? (
        /*
         * ⚠ ENGEL VARSA ALAN HİÇ AÇILMIYOR.
         * Parola yazdırıp sonra "silinemez" demek kullanıcıyı
         * boşa uğraştırır; sebep baştan söyleniyor.
         */
        <div className="kb-pencere-govde">
          <p className="kb-pencere-metin">
            {bilgi.engel === "rol"
              ? dict.profile.deleteBlockedRole
              : dict.profile.deleteBlockedArticles.replace("{n}", String(bilgi.haber_sayisi))}
          </p>
        </div>
      ) : (
        <form id="kb-sil-form" className="kb-pencere-form" noValidate onSubmit={sil}>
          {/*
            ── ONAY ──
            ⚠ KUTU HESABIN TÜRÜNE GÖRE DEĞİŞİYOR (yama 208): sunucu hash
            TÜRÜNE bakıyor, doğrulayamadığı (argon2) hash'te parola değil
            onay istiyor. `bilgi.parolali` hangisi olduğunu söylüyor.
            Parolasız hesapta (Google/Apple) kutu yok; kazara silmeyi
            ayrı onay penceresi ve kırmızı "Kalıcı olarak sil" düğmesi
            engelliyor (YAMA 272). Parolalı hesapta parola ŞART.
            ⚠ GERİ ALINAMAZ OLDUĞU AÇIKÇA YAZIYOR.
          */}
          <div className="kb-pencere-dizi">
            <p className="kb-pencere-metin"><strong>{dict.profile.deleteSure}</strong></p>
            <p className="kb-pencere-metin">{dict.profile.deleteIrreversible}</p>
          </div>

          {bilgi.parolali ? (
            <div className="kb-akis-alan">
              <label className="kb-akis-etiket" htmlFor="sil-onay">{dict.profile.deletePassword}</label>
              <input
                id="sil-onay"
                ref={girdiRef}
                className="field kb-akis-girdi"
                type="password"
                value={deger}
                onChange={(e) => { setDeger(e.target.value); setHata(null); }}
                autoComplete="current-password"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={mesgul}
              />
            </div>
          ) : null}

          {hata ? <p className="kb-pencere-hata" role="alert">{hata}</p> : null}
        </form>
      )}
    </Tabaka>
  );
}

/**
 * Sunucunun `sebep` kodunu okunur metne çeviriyor.
 *
 * ⚠ HAM HATA MESAJI GÖSTERİLMİYOR.
 * Eskiden `error.message` doğrudan basılıyordu: kullanıcı
 * "Onay metni hatalı" gibi veritabanı diliyle karşılaşıyor,
 * ne yapacağını anlamıyordu.
 */
function sebepMetni(s: SilmeSonuc, dict: Dictionary): string {
  switch (s.sebep) {
    case "parola":
      return dict.profile.deleteWrongPassword;
    case "onay":
      return dict.profile.deleteWrongPhrase;
    case "cok_deneme":
      return dict.profile.deleteTooMany.replace(
        "{dk}", String(Math.max(1, Math.ceil((s.kalan_sn ?? 60) / 60))),
      );
    case "rol":
      return dict.profile.deleteBlockedRole;
    case "haber":
      return dict.profile.deleteBlockedArticles.replace(
        "{n}", String(s.haber_sayisi ?? 0),
      );
    default:
      return dict.profile.deleteFailed;
  }
}
