"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { href, type Locale } from "@/i18n/config";
import { useSozluk } from "@/i18n/SozlukBaglami";
import CityField, { type CityOption } from "@/components/ui/CityPicker";
import { kullaniciAdiOner } from "@/lib/hesap-ayar";
import AkisKabugu, { AkisAlan, AkisHata } from "./AkisKabugu";
import KullaniciAdiAlani, { kullaniciAdiKaydet, useKullaniciAdiDurumu } from "./KullaniciAdiAlani";

/**
 * PROFİL TAMAMLAMA — Google/Apple ile ilk girişten sonra (/auth/callback buraya yollar)
 * ve kaydı yarıda kalan hesaplar için.
 * Ad ve il zorunlu (il öntanımsız: dokunulmayan alan İstanbul diye kaydediliyordu).
 * 44: KULLANICI ADI ZORUNLU ADIM — Profil → Kullanıcı adı → Hazır. Profil (onboarded_at)
 * ancak kullanıcı adı seçildikten sonra tamamlanıyor; yarıda bırakan okur yeniden buraya gelir.
 * Bitince okur geldiği sayfaya (`next`) ya da hesabına döner.
 * 53: eksik olan ilk adımdan başlar — ad ve il kayıtlıysa doğrudan kullanıcı adı (kayıtta yazılan
 * bilgi yeniden sorulmaz).
 */
export default function CompleteProfile({
  locale, sehirler, initialFirst, initialLast, initialCity, mevcutKadi, sonraki,
}: {
  locale: Locale;
  sehirler: CityOption[];
  initialFirst: string;
  initialLast: string;
  initialCity: string;
  /** hesabın şu anki kullanıcı adı (e-postadan kendiliğinden verilen) */
  mevcutKadi: string;
  sonraki?: string | null;
}) {
  const d = useSozluk();
  const profilTam = Boolean(initialFirst.trim() && initialCity);
  const [adim, setAdim] = useState(profilTam && !mevcutKadi ? 1 : 0);
  const [ad, setAd] = useState(initialFirst);
  const [soyad, setSoyad] = useState(initialLast);
  const [sehir, setSehir] = useState(initialCity);
  const [kadi, setKadi] = useState(() => (profilTam && !mevcutKadi ? kullaniciAdiOner(initialFirst, initialLast) : ""));
  const [kayitliKadi, setKayitliKadi] = useState(mevcutKadi);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const zamanlayici = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hedef = sonraki ?? href(locale, "account");
  const kadiDurumu = useKullaniciAdiDurumu(kadi, kayitliKadi, adim === 1);

  useEffect(() => () => { if (zamanlayici.current) clearTimeout(zamanlayici.current); }, []);

  function profilGonder(e: FormEvent) {
    e.preventDefault();
    if (mesgul) return;
    if (!ad.trim()) { setHata(d.auth.needFirstName); return; }
    if (!sehir) { setHata(d.auth.cityRequired); return; }
    setHata(null);
    /* öneri addan; ad değişmediyse ve önceden seçilmişse olduğu gibi */
    if (!kadi) setKadi(kullaniciAdiOner(ad, soyad) || kayitliKadi);
    setAdim(1);
  }

  async function kadiGonder(e: FormEvent) {
    e.preventDefault();
    if (mesgul) return;
    if (kadiDurumu !== "uygun" && kadiDurumu !== "ayni") {
      setHata(kadiDurumu === "alinmis" ? d.profile.usernameTaken : kadiDurumu === "bakiliyor" ? null : d.profile.usernameRules);
      return;
    }
    setMesgul(true);
    setHata(null);
    const v = kadi.trim().toLowerCase();
    const sorun = await kullaniciAdiKaydet(v, kayitliKadi, d);
    if (sorun) { setMesgul(false); setHata(sorun); return; }
    setKayitliKadi(v);

    const { error } = await supabaseBrowser().rpc("complete_profile", {
      p_first_name: ad.trim(),
      p_last_name: soyad.trim() || null,
      p_city_slug: sehir,
    });
    setMesgul(false);
    if (error) {
      /* veritabanı iletisi İngilizce/ASCII; okura karşılığı gösteriliyor */
      const m = String(error.message ?? "");
      setHata(/sehir|city/i.test(m) ? d.auth.cityRequired : /ad zorunlu|first/i.test(m) ? d.auth.needFirstName : d.auth.errGeneric);
      return;
    }
    document.cookie = `kb-city=${encodeURIComponent(sehir)}; path=/; max-age=31536000; samesite=lax`;
    setAdim(2);
    zamanlayici.current = setTimeout(() => { window.location.href = hedef; }, 2200);
  }

  const ortak = {
    kip: "sayfa" as const,
    kapat: { metin: d.common.close, href: href(locale, "home") },
    etiket: d.auth.completeTitle,
    adimlar: [d.akis.adimProfil, d.akis.adimKullaniciAdi, d.akis.adimHazir],
  };

  /* 53: kalp ve "Hesabın hazır" yeter (onay simgesi ve alt satır kaldırıldı) */
  if (adim === 2) {
    return (
      <AkisKabugu
        {...ortak} aktif={2} simge="heart" baslik={d.auth.signupDone} anahtar="p-2"
        birincil={{ metin: d.common.next, tikla: () => { window.location.href = hedef; } }}
      >
        {null}
      </AkisKabugu>
    );
  }

  if (adim === 1) {
    return (
      <AkisKabugu
        {...ortak} aktif={1} simge="account" baslik={d.akis.kadiBaslik} alt={d.akis.kadiAlt} anahtar="p-1"
        geri={{ metin: d.common.back, tikla: () => { setHata(null); setAdim(0); } }}
        birincil={{ metin: d.common.next, form: "kb-akis-kadi", mesgul }}
      >
        <form id="kb-akis-kadi" onSubmit={(e) => void kadiGonder(e)} noValidate className="kb-akis-form">
          <KullaniciAdiAlani id="kb-akis-kadi-alan" deger={kadi} degistir={(v) => { setKadi(v); setHata(null); }}
            durum={kadiDurumu} dict={d} ilk not={d.akis.kadiNot} />
        </form>
        {hata ? <AkisHata>{hata}</AkisHata> : null}
      </AkisKabugu>
    );
  }

  return (
    <AkisKabugu
      {...ortak} aktif={0} simge="search" baslik={d.akis.profilBaslik} alt={d.akis.tamamlaAlt} anahtar="p-0"
      birincil={{ metin: d.common.next, form: "kb-akis-profil", mesgul }}
    >
      <form id="kb-akis-profil" onSubmit={profilGonder} noValidate className="kb-akis-form">
        <div className="kb-akis-ikili">
          <AkisAlan id="kb-akis-profil-ad" etiket={d.auth.firstName} deger={ad} degistir={setAd} otomatik="given-name" ilk enCok={40} />
          <AkisAlan id="kb-akis-profil-soyad" etiket={d.auth.lastName} deger={soyad} degistir={setSoyad} otomatik="family-name" enCok={40} />
        </div>
        <CityField
          label={d.srv.province} value={sehir} cities={sehirler} onChange={setSehir}
          title={d.srv.pickCity} searchPlaceholder={d.srv.searchCity} emptyText={d.search.noResults} gorunum="akis"
        />
      </form>
      {hata ? <AkisHata>{hata}</AkisHata> : null}
    </AkisKabugu>
  );
}
