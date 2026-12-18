"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { preload } from "react-dom";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { akisCubugu, type AkisCubugu } from "@/lib/akis-cubugu";
import { useSozluk } from "@/i18n/SozlukBaglami";

/**
 * ADIM AKIŞI KABUĞU — giriş, kayıt, şifre sıfırlama, profil tamamlama.
 *
 * Panelin kurulum/davet ekranlarının (panel: OnboardingSayfasi) düzeni:
 *   üstte adım çubuğu (noktalı etiketler, kayan şerit) ve sağda çarpı
 *   (43: okur isteği — üst şeritte logo ve site adı yok), ortada 3B simge +
 *   Wise yazı tipiyle büyük başlık + alt metin; adım değişince içerik ileri
 *   giderken sağdan, geri gelirken soldan süzülür (kısa ve yumuşak), altta
 *   sabit düğme çubuğu (Geri + ana düğme). Dar ekranda çubuk ve çarpı tek
 *   satırda, yalnız geçerli adımın adı görünür.
 *
 * Renkler sitenin temasından: ana düğme ve çubuk vurgu rengini (panel ›
 * Marka) kullanır, koyu temada koyu görünür.
 *
 * kip "sayfa": /giris, /kayit… (belge kayar, alt çubuk yapışkan)
 * kip "pencere": haber sayfasında açılan giriş (tam ekran katman, kendi kaydırıcısı)
 */

export type AkisSimgesi = "account" | "lock" | "plane" | "search" | "heart" | "target";

/** Başlık yazı tipi (yalnız bu ekranlar ve hesap kartı): sayfa açılır açılmaz insin, başlık yazı tipi değiştirerek zıplamasın */
const WISE_YAZI = "/yazi/wise.woff2";

export interface AkisDugmesi {
  metin: string;
  /** düğme bu formu gönderir (form="…") */
  form?: string;
  tikla?: () => void;
  kapali?: boolean;
  mesgul?: boolean;
}

type Yon = "ilk" | "ileri" | "geri";

export default function AkisKabugu({
  kip, kapat, adimlar, aktif, bitti = false, simge, baslik, alt,
  anahtar, geri, birincil, etiket, kapaniyor, children,
}: {
  kip: "sayfa" | "pencere";
  kapat: { metin: string; href?: string; tikla?: () => void };
  adimlar: readonly string[];
  /** 0 tabanlı geçerli adım */
  aktif: number;
  bitti?: boolean;
  simge: AkisSimgesi;
  baslik: string;
  alt?: ReactNode;
  /** değişince başlık ve içerik yeniden canlanır, sayfa başa kayar */
  anahtar: string;
  geri?: { metin: string; tikla: () => void } | null;
  birincil?: AkisDugmesi | null;
  /** pencere kipinde iletişim kutusunun adı */
  etiket: string;
  kapaniyor?: boolean;
  children: ReactNode;
}) {
  const d = useSozluk();
  const cubuk = akisCubugu(adimlar, aktif + 1, bitti);
  preload(WISE_YAZI, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  /*
   * Geçiş yönü: adım ilerleyince içerik sağdan, geri gelince soldan girer.
   * Yön, anahtarın değiştiği çizimde biliniyor olmalı (içerik o çizimde
   * yeniden kuruluyor); "türetilmiş durum" kalıbıyla aynı çizimde hesaplanıyor.
   */
  const [iz, setIz] = useState<{ anahtar: string; aktif: number; yon: Yon }>({ anahtar, aktif, yon: "ilk" });
  let yon: Yon = iz.yon;
  if (iz.anahtar !== anahtar) {
    yon = aktif < iz.aktif ? "geri" : "ileri";
    setIz({ anahtar, aktif, yon });
  }
  const kok = useRef<HTMLDivElement | null>(null);
  const kaydirici = useRef<HTMLDivElement | null>(null);
  const baslikRef = useRef<HTMLHeadingElement | null>(null);
  const ilk = useRef(true);

  /*
   * Adım değişince: başa kaydır, yeni adımın ilk alanına (yoksa başlığa) odaklan.
   * İlk açılışta odak zorlanmıyor (telefonda klavye kendiliğinden açılmasın).
   */
  useEffect(() => {
    if (ilk.current) { ilk.current = false; return; }
    if (kip === "pencere") kaydirici.current?.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
    const alan = kok.current?.querySelector<HTMLElement>("[data-ilk-alan]");
    (alan ?? baslikRef.current)?.focus({ preventScroll: true });
  }, [anahtar, kip]);

  const mesgul = Boolean(birincil?.mesgul);
  const metin = cubuk.simdi >= cubuk.toplam && bitti
    ? d.akis.tamamlandi
    : d.akis.adimMetni
        .replace("{n}", String(cubuk.simdi))
        .replace("{t}", String(cubuk.toplam))
        .replace("{ad}", adimlar[aktif] ?? "");

  const Govde = kip === "pencere" ? "div" : "main";
  const carpi = <Icon name="close" size={20} strokeWidth={1.9} />;

  return (
    <div
      ref={kok}
      className="kb-akis"
      data-kip={kip}
      data-yon={yon}
      data-kapaniyor={kapaniyor ? "1" : undefined}
      {...(kip === "pencere" ? { role: "dialog", "aria-modal": true, "aria-label": etiket } : {})}
    >
      <div ref={kaydirici} className="kb-akis-kaydir">
        <header className="kb-akis-ust">
          <span className="kb-akis-bos" aria-hidden />
          {adimlar.length > 1 ? <AdimCubugu c={cubuk} metin={metin} etiket={d.akis.adimlar} /> : <span className="kb-akis-bos" aria-hidden />}
          <div className="kb-akis-sag">
            {kapat.href ? (
              <Link href={kapat.href} className="kb-akis-cik" aria-label={kapat.metin} title={kapat.metin}>{carpi}</Link>
            ) : (
              <button type="button" className="kb-akis-cik" onClick={kapat.tikla} aria-label={kapat.metin} title={kapat.metin}>{carpi}</button>
            )}
          </div>
        </header>

        <Govde className="kb-akis-govde">
          <div key={`b-${anahtar}`} className="kb-akis-bas">
            {/* 3B simgeler: public/posta/ikon (e-posta şablonlarıyla aynı set) */}
            <img className="kb-akis-simge" src={`/posta/ikon/${simge}.png`} alt="" width={104} height={104} decoding="async" />
            <h1 ref={baslikRef} tabIndex={-1} className="kb-akis-h1">{baslik}</h1>
            {alt ? <p className="kb-akis-alt">{alt}</p> : null}
          </div>
          <div key={`i-${anahtar}`} className="kb-akis-icerik">{children}</div>
        </Govde>
      </div>

      {geri || birincil ? (
        <div className="kb-akis-alt-cubuk">
          <div className="kb-akis-dugmeler">
            {geri ? (
              <button type="button" className="kb-akis-geri" disabled={mesgul} onClick={geri.tikla}>{geri.metin}</button>
            ) : null}
            {birincil ? (
              <button
                type={birincil.form ? "submit" : "button"}
                form={birincil.form}
                className="kb-akis-ana"
                disabled={mesgul || birincil.kapali}
                aria-busy={mesgul || undefined}
                onClick={birincil.form ? undefined : birincil.tikla}
              >
                {mesgul ? <span className="kb-akis-donen" aria-hidden /> : null}
                {birincil.metin}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AdimCubugu({ c, metin, etiket }: { c: AkisCubugu; metin: string; etiket: string }) {
  return (
    <div
      className="kb-akis-adim"
      role="progressbar"
      aria-label={etiket}
      aria-valuemin={1}
      aria-valuemax={c.toplam}
      aria-valuenow={c.simdi}
      aria-valuetext={metin}
      style={{ width: `min(${c.genislik}, 40vw)` }}
    >
      <div className="kb-akis-ray">
        <span className="kb-akis-dolu" style={{ width: c.dolu }} />
        <span className="kb-akis-kalan" style={{ insetInlineStart: c.kalanSol }} />
      </div>
      <div className="kb-akis-etiketler">
        <div className="kb-akis-serit" style={{ width: c.seritGenislik, "--kaydir": c.kaydir } as CSSProperties}>
          {c.noktalar.map((n) => (
            <span key={n.i} className="kb-akis-lab" data-on={n.on ? "1" : "0"} data-gorunur={n.gorunur ? "1" : "0"} aria-hidden>
              {n.etiket}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Akış içi ortak parçalar ─────────────────────────────────── */

export function AkisHata({ children, eylem }: { children: ReactNode; eylem?: { metin: string; tikla: () => void } | null }) {
  return (
    <div role="alert" className="kb-akis-hata">
      <span>{children}</span>
      {eylem ? <button type="button" className="kb-akis-hata-eylem" onClick={eylem.tikla}>{eylem.metin}</button> : null}
    </div>
  );
}

export function AkisAlan({
  etiket, deger, degistir, tur = "text", otomatik, girdiKipi, ilk, ipucu, hatali, enCok, id,
}: {
  etiket: string;
  deger: string;
  degistir: (v: string) => void;
  tur?: "text" | "email";
  otomatik?: string;
  girdiKipi?: "email" | "text";
  /** adım açılınca odaklanan alan */
  ilk?: boolean;
  ipucu?: string;
  hatali?: boolean;
  enCok?: number;
  id: string;
}) {
  return (
    <div className="kb-akis-alan">
      <label className="kb-akis-etiket" htmlFor={id}>{etiket}</label>
      <input
        id={id}
        className="field kb-akis-girdi"
        type={tur}
        value={deger}
        onChange={(e) => degistir(e.target.value)}
        autoComplete={otomatik}
        inputMode={girdiKipi}
        maxLength={enCok}
        aria-invalid={hatali || undefined}
        data-ilk-alan={ilk ? "" : undefined}
        spellCheck={false}
        autoCapitalize={tur === "email" ? "none" : undefined}
      />
      {ipucu ? <span className="kb-akis-ipucu">{ipucu}</span> : null}
    </div>
  );
}

export function AkisSifre({
  etiket, deger, degistir, otomatik, ilk, ipucu, hatali, gorunur, gorunurlukDegistir, id, goster, gizle,
}: {
  etiket: string;
  deger: string;
  degistir: (v: string) => void;
  otomatik: "current-password" | "new-password";
  ilk?: boolean;
  ipucu?: ReactNode;
  hatali?: boolean;
  gorunur: boolean;
  gorunurlukDegistir: () => void;
  id: string;
  goster: string;
  gizle: string;
}) {
  return (
    <div className="kb-akis-alan">
      <label className="kb-akis-etiket" htmlFor={id}>{etiket}</label>
      <span className="kb-akis-sifre">
        <input
          id={id}
          className="field kb-akis-girdi"
          type={gorunur ? "text" : "password"}
          value={deger}
          onChange={(e) => degistir(e.target.value)}
          autoComplete={otomatik}
          aria-invalid={hatali || undefined}
          data-ilk-alan={ilk ? "" : undefined}
          maxLength={200}
          spellCheck={false}
          autoCapitalize="none"
        />
        <button
          type="button"
          className="kb-akis-goz"
          onClick={gorunurlukDegistir}
          aria-label={gorunur ? gizle : goster}
          aria-pressed={gorunur}
          aria-controls={id}
        >
          <GozSimgesi acik={gorunur} />
        </button>
      </span>
      {ipucu ? <span className="kb-akis-ipucu">{ipucu}</span> : null}
    </div>
  );
}

function GozSimgesi({ acik }: { acik: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
      {acik ? null : <path d="M4 4l16 16" />}
    </svg>
  );
}

export function SosyalDugmeler({
  google, apple, mesgul, tikla, googleMetin, appleMetin, beklemeMetni,
}: {
  google: boolean;
  apple: boolean;
  mesgul: null | "google" | "apple" | "eposta";
  tikla: (s: "google" | "apple") => void;
  googleMetin: string;
  appleMetin: string;
  beklemeMetni: string;
}) {
  if (!google && !apple) return null;
  return (
    <div className="kb-akis-sosyal">
      {google ? (
        <button type="button" className="kb-akis-sosyal-dugme" disabled={mesgul !== null} onClick={() => tikla("google")}>
          <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden>
            <path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.4-.2-2H12v3.9h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.2-4.8 3.2-7.9Z" />
            <path fill="#34A853" d="M12 23c2.9 0 5.4-1 7.2-2.6l-3.6-2.7c-1 .7-2.2 1.1-3.6 1.1-2.8 0-5.2-1.9-6-4.4H2.3v2.8A11 11 0 0 0 12 23Z" />
            <path fill="#FBBC05" d="M6 14.4a6.6 6.6 0 0 1 0-4.2V7.4H2.3a11 11 0 0 0 0 9.8L6 14.4Z" />
            <path fill="#EA4335" d="M12 5.6c1.6 0 3 .5 4.1 1.6l3.1-3.1A11 11 0 0 0 2.3 7.4L6 10.2c.8-2.5 3.2-4.6 6-4.6Z" />
          </svg>
          {mesgul === "google" ? beklemeMetni : googleMetin}
        </button>
      ) : null}
      {apple ? (
        <button type="button" className="kb-akis-sosyal-dugme" disabled={mesgul !== null} onClick={() => tikla("apple")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M16.7 12.8c0-2.4 2-3.6 2.1-3.6-1.1-1.7-2.9-1.9-3.6-1.9-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.8-1.7 0-3.2 1-4.1 2.5-1.7 3-.4 7.5 1.3 10 .8 1.2 1.8 2.5 3.1 2.5 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.4-.9-2.4-3.6ZM14.3 5.1c.7-.8 1.1-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z" />
          </svg>
          {mesgul === "apple" ? beklemeMetni : appleMetin}
        </button>
      ) : null}
    </div>
  );
}

export function AkisAyrac({ metin }: { metin: string }) {
  return (
    <div className="kb-akis-ayrac" role="separator">
      <span aria-hidden />
      <em>{metin}</em>
      <span aria-hidden />
    </div>
  );
}
