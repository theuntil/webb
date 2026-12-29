"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Locale } from "@/i18n/config";
import { CityPickerSheet, type CityOption } from "@/components/ui/CityPicker";
import Tabaka from "@/components/ui/Tabaka";
import { useToast } from "@/components/ui/Toast";
import { useOzellik } from "@/components/site/SozlesmeSaglayici";
import { CEREZ_AC_OLAYI } from "@/components/site/CerezBandi";
import { kullaniciAdiKilitli, profilHatasi } from "@/lib/hesap-ayar";
import KullaniciAdiAlani, { kullaniciAdiKaydet, useKullaniciAdiDurumu } from "@/components/auth/KullaniciAdiAlani";
import EmailChange from "./EmailChange";
import SifreDegistir from "./SifreDegistir";
import DogrulamaPenceresi from "./DogrulamaPenceresi";
import { SilmePenceresi } from "./DeleteAccount";
import AnlikBildirim from "./AnlikBildirim";
import { AyarDugmesi, AyarGrubu, AyarSatiri } from "./AyarParcalari";

/**
 * HESAP AYARLARI (43) — Wise düzeni.
 *
 * Dört grup, her biri satır listesi (simge · etiket · değer · sağda eylem):
 *   Hesap bilgileri     ad soyad, kullanıcı adı, şehir, e-posta
 *   Güvenlik            şifre, (doğrulanmadıysa) e-posta doğrulama
 *   İzinler ve gizlilik bu cihazda bildirim, çerez tercihleri, verilerimi indir
 *   Tehlikeli bölge     hesabımı sil
 *
 * Değiştirme ayrı pencerede (masaüstünde ortada, telefonda alttan); her ayar
 * KENDİ başına kaydedilir. Veritabanı iletileri okura gösterilmez, karşılığı
 * gösterilir. Ad ve kullanıcı adı değişince yan menü de tazelenir.
 */
type Pencere = null | "ad" | "kadi" | "sehir" | "sifre" | "dogrula" | "sil";

export default function AccountProfile({
  firstName, lastName, username, email, citySlug, verifiedAt,
  usernameChangedAt, cities, dict, locale, cerezVar,
}: {
  firstName: string;
  lastName: string;
  username: string;
  email: string | null;
  citySlug: string | null;
  verifiedAt: string | null;
  usernameChangedAt: string | null;
  cities: CityOption[];
  dict: Dictionary;
  locale: Locale;
  /** Çerez bandı bu sitede var mı (GA ya da Meta Pixel kimliği tanımlı) */
  cerezVar: boolean;
}) {
  const router = useRouter();
  const t = useToast();
  const h = dict.hesapAyar;
  const silmeAcik = useOzellik("hesap_silme");

  const [ad, setAd] = useState({ ilk: firstName, son: lastName });
  const [kAdi, setKAdi] = useState(username);
  const [kAdiDegisti, setKAdiDegisti] = useState(usernameChangedAt);
  const [sehir, setSehir] = useState(citySlug);
  const [adres, setAdres] = useState(email);
  const [dogrulandi, setDogrulandi] = useState(Boolean(verifiedAt));
  const [pencere, setPencere] = useState<Pencere>(null);
  const [veri, setVeri] = useState<"hazir" | "mesgul">("hazir");
  /* 30 günlük kilit saate bağlı: ilk çizimde sunucuyla aynı kalsın diye ölçüm etkide */
  const [simdi, setSimdi] = useState<number | null>(null);
  useEffect(() => { setSimdi(Date.now()); }, []);

  const kilitli = simdi !== null && kullaniciAdiKilitli(kAdiDegisti, simdi);
  const adSoyad = [ad.ilk, ad.son].filter((x) => x && x.trim()).join(" ");
  const sehirAdi = cities.find((c) => c.slug === sehir)?.name ?? null;

  async function sehirKaydet(slug: string) {
    if (!slug || slug === sehir) return;
    const { error } = await supabaseBrowser().rpc("update_my_profile", {
      p_first_name: null, p_last_name: null, p_city_slug: slug, p_bio: null,
    });
    if (error) { t.error(hataMetni(profilHatasi(error))); return; }
    /* Asıl kaynak profil; çerez yalnız hızlı yansıma için. Hizmetler sunucuda üretildiği için sayfa yenilenir. */
    document.cookie = `kb-city=${encodeURIComponent(slug)}; path=/; max-age=31536000; samesite=lax`;
    setSehir(slug);
    t.success(dict.profile.profileSaved);
    window.setTimeout(() => window.location.reload(), 450);
  }

  async function veriIndir() {
    setVeri("mesgul");
    const { data, error } = await supabaseBrowser().rpc("hesabimin_verisi");
    setVeri("hazir");
    if (error || !data) {
      t.error(error?.code === "KB429" ? dict.profile.dataExportRate : dict.profile.dataExportFailed);
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `verilerim-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    t.success(dict.profile.dataExportDone);
  }

  function hataMetni(k: ReturnType<typeof profilHatasi>): string {
    return k === "ad" ? dict.auth.needFirstName
      : k === "sehir" ? dict.auth.cityRequired
      : k === "oturum" ? dict.profile.sessionExpired
      : dict.common.error;
  }

  return (
    <div className="kb-ayar">
      <AyarGrubu id="ayar-hesap" baslik={h.grupHesap}>
        <AyarSatiri
          simge="user" etiket={dict.profile.name} deger={adSoyad || h.belirlenmemis}
          eylem={<AyarDugmesi metin={h.degistir} tikla={() => setPencere("ad")} />}
        />
        <AyarSatiri
          simge="at" etiket={dict.profile.username} deger={kAdi ? `@${kAdi}` : h.belirlenmemis}
          not={kilitli ? dict.profile.usernameLocked : dict.profile.usernameNote}
          eylem={<AyarDugmesi metin={h.degistir} tikla={() => setPencere("kadi")} devreDisi={kilitli} />}
        />
        <AyarSatiri
          simge="pin" etiket={dict.profile.city} deger={sehirAdi ?? h.belirlenmemis} not={h.sehirAlt}
          eylem={<AyarDugmesi metin={h.degistir} tikla={() => setPencere("sehir")} />}
        />
        <AyarSatiri
          simge="mail" etiket={dict.auth.email} deger={adres ?? "—"}
          rozet={{ metin: dogrulandi ? dict.profile.verified : dict.profile.notVerified, tur: dogrulandi ? "iyi" : "uyari" }}
          eylem={
            <EmailChange
              current={adres} dict={dict} dugmeSinifi="kb-ayar-dugme" dugmeMetni={h.degistir}
              onChanged={(yeni) => { setAdres(yeni); setDogrulandi(true); }}
            />
          }
        />
      </AyarGrubu>

      <AyarGrubu id="ayar-guvenlik" baslik={dict.profile.security}>
        <AyarSatiri
          simge="lock" etiket={dict.auth.password} deger="••••••••" not={h.sifreAlt}
          eylem={<AyarDugmesi metin={h.degistir} tikla={() => setPencere("sifre")} />}
        />
        {!dogrulandi ? (
          <AyarSatiri
            simge="shield" etiket={dict.profile.verifyEmail} deger={dict.profile.notVerified} not={h.dogrulaAlt}
            eylem={<AyarDugmesi metin={dict.profile.verifyAction} tur="ana" tikla={() => setPencere("dogrula")} />}
          />
        ) : null}
      </AyarGrubu>

      <AyarGrubu id="ayar-izin" baslik={h.grupIzin} aciklama={h.grupIzinAlt}>
        <AnlikBildirim sehir={sehir} />
        {cerezVar ? (
          <AyarSatiri
            simge="cookie" etiket={dict.cerez.tercihler} deger={h.cerezAlt}
            eylem={<AyarDugmesi metin={h.degistir} tikla={() => window.dispatchEvent(new Event(CEREZ_AC_OLAYI))} />}
          />
        ) : null}
        <AyarSatiri
          simge="download" etiket={dict.profile.dataExport} deger={h.veriAlt}
          eylem={<AyarDugmesi metin={veri === "mesgul" ? dict.profile.dataExportBusy : h.indir} tikla={() => void veriIndir()} mesgul={veri === "mesgul"} />}
        />
      </AyarGrubu>

      <AyarGrubu id="ayar-tehlike" baslik={dict.profile.danger} tehlike>
        <AyarSatiri
          simge="trash" etiket={dict.profile.deleteAccount} tehlike
          deger={silmeAcik ? dict.profile.deleteNote : dict.etkilesim.deleteClosedNoMail}
          eylem={silmeAcik ? <AyarDugmesi metin={dict.profile.deleteAccount} tur="tehlike" tikla={() => setPencere("sil")} /> : null}
        />
      </AyarGrubu>

      <AdPenceresi
        acik={pencere === "ad"} kapat={() => setPencere(null)} dict={dict} ilk={ad.ilk} son={ad.son}
        kaydedildi={(ilk, son) => { setAd({ ilk, son }); t.success(dict.profile.profileSaved); router.refresh(); }}
      />
      <KullaniciAdiPenceresi
        acik={pencere === "kadi"} kapat={() => setPencere(null)} dict={dict} mevcut={kAdi}
        kaydedildi={(yeni) => { setKAdi(yeni); setKAdiDegisti(new Date().toISOString()); t.success(dict.profile.usernameSaved); router.refresh(); }}
      />
      <CityPickerSheet
        open={pencere === "sehir"} onClose={() => setPencere(null)} cities={cities} current={sehir}
        onPick={(slug) => void sehirKaydet(slug)}
        title={dict.srv.pickCity} searchPlaceholder={dict.srv.searchCity} emptyText={dict.search.noResults}
      />
      <SifreDegistir acik={pencere === "sifre"} onKapat={() => setPencere(null)} />
      <DogrulamaPenceresi
        acik={pencere === "dogrula"} kapat={() => setPencere(null)} dict={dict}
        onDogrulandi={() => { setDogrulandi(true); router.refresh(); }}
      />
      {pencere === "sil" ? <SilmePenceresi locale={locale} dict={dict} onKapat={() => setPencere(null)} /> : null}
    </div>
  );
}

/* ── Ad soyad ─────────────────────────────────────────────────── */
function AdPenceresi({
  acik, kapat, dict, ilk, son, kaydedildi,
}: {
  acik: boolean; kapat: () => void; dict: Dictionary; ilk: string; son: string;
  kaydedildi: (ilk: string, son: string) => void;
}) {
  const [f, setF] = useState(ilk);
  const [l, setL] = useState(son);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => { if (acik) { setF(ilk); setL(son); setHata(null); } }, [acik, ilk, son]);

  async function gonder(e: FormEvent, kapan: () => void) {
    e.preventDefault();
    if (!f.trim()) { setHata(dict.auth.needFirstName); return; }
    setMesgul(true);
    setHata(null);
    const { error } = await supabaseBrowser().rpc("update_my_profile", {
      p_first_name: f.trim(), p_last_name: l.trim(), p_city_slug: null, p_bio: null,
    });
    setMesgul(false);
    if (error) {
      const k = profilHatasi(error);
      setHata(k === "ad" ? dict.auth.needFirstName : k === "oturum" ? dict.profile.sessionExpired : dict.common.error);
      return;
    }
    kaydedildi(f.trim(), l.trim());
    kapan();
  }

  return (
    <Tabaka
      acik={acik} kapat={kapat} baslik={dict.profile.name} yukseklik="oto"
      altlik={(kapan) => (
        <div className="kb-pencere-alt">
          <button type="button" className="kb-pencere-vazgec" onClick={kapan}>{dict.common.cancel}</button>
          <button type="submit" form="kb-ayar-ad" className="kb-pencere-ana" disabled={mesgul}>
            {mesgul ? <span className="kb-akis-donen" aria-hidden /> : null}
            {dict.auth.save}
          </button>
        </div>
      )}
    >
      {(kapan) => (
        <form id="kb-ayar-ad" className="kb-pencere-form" noValidate onSubmit={(e) => void gonder(e, kapan)}>
          <div className="kb-akis-ikili">
            <div className="kb-akis-alan">
              <label className="kb-akis-etiket" htmlFor="kb-ayar-ad-ilk">{dict.auth.firstName}</label>
              <input id="kb-ayar-ad-ilk" className="field kb-akis-girdi" value={f} maxLength={40} autoComplete="given-name"
                onChange={(e) => { setF(e.target.value); setHata(null); }} />
            </div>
            <div className="kb-akis-alan">
              <label className="kb-akis-etiket" htmlFor="kb-ayar-ad-son">{dict.auth.lastName}</label>
              <input id="kb-ayar-ad-son" className="field kb-akis-girdi" value={l} maxLength={40} autoComplete="family-name"
                onChange={(e) => { setL(e.target.value); setHata(null); }} />
            </div>
          </div>
          {hata ? <p className="kb-sk-hata" role="alert">{hata}</p> : null}
        </form>
      )}
    </Tabaka>
  );
}

/* ── Kullanıcı adı ────────────────────────────────────────────── */
function KullaniciAdiPenceresi({
  acik, kapat, dict, mevcut, kaydedildi,
}: {
  acik: boolean; kapat: () => void; dict: Dictionary; mevcut: string;
  kaydedildi: (yeni: string) => void;
}) {
  const [deger, setDeger] = useState(mevcut);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  /* 44: alan, denetim ve kayıt kayıt akışıyla ortak (`auth/KullaniciAdiAlani`) */
  const durum = useKullaniciAdiDurumu(deger, mevcut, acik);

  useEffect(() => { if (acik) { setDeger(mevcut); setHata(null); } }, [acik, mevcut]);

  async function gonder(e: FormEvent, kapan: () => void) {
    e.preventDefault();
    if (durum !== "uygun") return;
    setMesgul(true);
    setHata(null);
    const v = deger.trim().toLowerCase();
    const sorun = await kullaniciAdiKaydet(v, mevcut, dict);
    setMesgul(false);
    if (sorun) { setHata(sorun); return; }
    kaydedildi(v);
    kapan();
  }

  return (
    <Tabaka
      acik={acik} kapat={kapat} baslik={dict.profile.username} yukseklik="oto"
      altlik={(kapan) => (
        <div className="kb-pencere-alt">
          <button type="button" className="kb-pencere-vazgec" onClick={kapan}>{dict.common.cancel}</button>
          <button type="submit" form="kb-ayar-kadi" className="kb-pencere-ana" disabled={mesgul || durum !== "uygun"}>
            {mesgul ? <span className="kb-akis-donen" aria-hidden /> : null}
            {dict.auth.save}
          </button>
        </div>
      )}
    >
      {(kapan) => (
        <form id="kb-ayar-kadi" className="kb-pencere-form" noValidate onSubmit={(e) => void gonder(e, kapan)}>
          <KullaniciAdiAlani id="kb-ayar-kadi-alan" deger={deger} degistir={(v) => { setDeger(v); setHata(null); }}
            durum={durum === "ayni" ? "bos" : durum} dict={dict} etiketGorunur={false} />
          {hata ? <p className="kb-sk-hata" role="alert">{hata}</p> : null}
        </form>
      )}
    </Tabaka>
  );
}
