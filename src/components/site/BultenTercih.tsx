"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { bultenYolu } from "@/lib/bulten-yol";
import { SehirListesi, type CityOption } from "@/components/ui/CityPicker";
import { KategoriListesi, type KategoriSecenek } from "@/components/ui/KategoriSecici";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/get-dictionary";
import { href, type Locale } from "@/i18n/config";

/* ══════════════════════════════════════════════════════════════
   BÜLTEN TERCİHLERİ — 51: ÖZET + ADIM ADIM (Wise, onboarding)

   Her bültenin altındaki "Tercihlerini değiştir" bağlantısı buraya
   açılıyor; oturum YOK. Tek kimlik `confirm_token` (yalnız abonenin
   kendi postasında, 244 bit rastgele). Okuma ve yazma
   `newsletter_tercih_oku` / `newsletter_tercih_yaz` ile: jeton tutmazsa
   ikisi de hiçbir şey döndürmüyor, tabloya doğrudan erişim yok. Adres
   sunucudan MASKELİ geliyor (bağlantı iletilse de adres açık olmaz).

   Akış:
     Özet      : şu anki tercihler dört satırda; satıra basınca o adım açılır
     Adımlar   : Sıklık → Şehir → Konular → Son dakika (ilerleme çubuğu,
                 Geri / Devam; son adımda Kaydet). Kapatınca değişiklik atılır.
     Bitti     : işaret çizilerek gelir; yeni tercihlerin özeti
   Abonelikten çıkış her ekranda en altta, sessiz bir bağlantı (onay
   sayfasına gider; durum yalnız orada, düğmeyle değişir).
   ══════════════════════════════════════════════════════════════ */

interface Il { id: string; slug: string; name: string; plate_code: number | null }
interface Kategori { id: string; slug: string; name: string }

interface Tercih {
  bulundu: boolean;
  eposta?: string;
  cikti?: boolean;
  sehir_ids?: string[];
  kategori_ids?: string[];
  siklik?: string;
  son_dakika?: boolean;
  gonderim_saati?: number;
  haftanin_gunu?: number;
}

interface Secim { siklik: "gunluk" | "haftalik"; saat: number; gun: number; sonDakika: boolean; sehirIds: string[]; katIds: string[] }

const SAATLER = [6, 7, 8, 9, 12, 18, 21];
const ADIM_SAYISI = 4;

function secimOku(d: Tercih): Secim {
  return {
    siklik: d.siklik === "haftalik" ? "haftalik" : "gunluk",
    saat: Number.isInteger(d.gonderim_saati) ? Math.min(23, Math.max(0, d.gonderim_saati!)) : 8,
    gun: Number.isInteger(d.haftanin_gunu) ? Math.min(7, Math.max(1, d.haftanin_gunu!)) : 1,
    sonDakika: d.son_dakika !== false,
    /* ⚠ TEK İL (yama 270): eski çok şehirli kayıtta ilki; kaydedince tekilleşir */
    sehirIds: (d.sehir_ids ?? []).slice(0, 1),
    katIds: d.kategori_ids ?? [],
  };
}

export default function BultenTercih({
  locale, dict, token,
}: {
  locale: Locale;
  dict: Dictionary;
  token: string;
}) {
  const t = dict.bulten;

  const [yukleniyor, setYukleniyor] = useState(true);
  const [bulundu, setBulundu] = useState(false);
  const [eposta, setEposta] = useState("");
  const [cikti, setCikti] = useState(false);
  const [geriDonuyor, setGeriDonuyor] = useState(false);

  /** Sunucudaki (kaydedilmiş) tercih ve düzenlenen taslak */
  const [kayitli, setKayitli] = useState<Secim | null>(null);
  const [taslak, setTaslak] = useState<Secim | null>(null);

  const [ekran, setEkran] = useState<"ozet" | "adim" | "bitti">("ozet");
  const [adim, setAdim] = useState(0);
  const [yon, setYon] = useState<1 | -1>(1);

  const [iller, setIller] = useState<Il[]>([]);
  const [kategoriler, setKategoriler] = useState<Kategori[]>([]);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [mesaj, setMesaj] = useState("");
  const baslikRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    let iptal = false;
    void (async () => {
      const { data } = await supabaseBrowser().rpc("newsletter_tercih_oku", { p_token: token });
      if (iptal) return;
      const d = data as Tercih | null;
      if (d?.bulundu) {
        const s = secimOku(d);
        setBulundu(true);
        setCikti(Boolean(d.cikti));
        setEposta(d.eposta ?? "");
        setKayitli(s);
        setTaslak(s);
      }
      setYukleniyor(false);
    })();
    return () => { iptal = true; };
  }, [token]);

  /*
   * İl ve kategori adları: özetteki satırlar adları göstersin diye
   * seçim varsa hemen, yoksa ilgili adıma gelince çekiliyor.
   */
  const ilGerekli = Boolean(kayitli?.sehirIds.length) || (ekran === "adim" && adim === 1);
  const katGerekli = Boolean(kayitli?.katIds.length) || (ekran === "adim" && adim === 2);
  useEffect(() => {
    if (!ilGerekli || iller.length > 0) return;
    let iptal = false;
    void (async () => {
      const { data } = await supabaseBrowser().from("public_iller").select("id,slug,name,plate_code");
      if (!iptal && data) setIller(data as Il[]);
    })();
    return () => { iptal = true; };
  }, [ilGerekli, iller.length]);
  useEffect(() => {
    if (!katGerekli || kategoriler.length > 0) return;
    let iptal = false;
    void (async () => {
      const { data } = await supabaseBrowser().from("public_categories").select("id,slug,name").order("sort_order");
      if (!iptal && data) setKategoriler(data as Kategori[]);
    })();
    return () => { iptal = true; };
  }, [katGerekli, kategoriler.length]);

  /* her ekran ve adım değişiminde odak başlığa (ekran okuyucu yeni bölümü okur) */
  useEffect(() => { baslikRef.current?.focus({ preventScroll: true }); }, [ekran, adim]);

  const ilSecenekleri: CityOption[] = useMemo(
    () => iller.map((i) => ({ slug: i.id, name: i.name, plate: i.plate_code })), [iller]);
  const katSecenekleri: KategoriSecenek[] = useMemo(
    () => kategoriler.map((k) => ({ id: k.id, slug: k.slug, ad: k.name })), [kategoriler]);

  const gunler = useMemo(() => [t.pazartesi, t.sali, t.carsamba, t.persembe, t.cuma, t.cumartesi, t.pazar], [t]);
  const saatMetni = (s: number) => `${String(s).padStart(2, "0")}:00`;

  const ozetMetni = (s: Secim) => ({
    siklik: s.siklik === "haftalik"
      ? `${t.siklikHaftalik} · ${gunler[s.gun - 1]} ${saatMetni(s.saat)}`
      : `${t.siklikGunluk} · ${saatMetni(s.saat)}`,
    sehir: s.sehirIds.length ? (iller.find((i) => i.id === s.sehirIds[0])?.name ?? "…") : t.sehirHepsi,
    konu: s.katIds.length === 0 ? t.kategoriHepsi
      : kategoriler.length
        ? s.katIds.map((id) => kategoriler.find((k) => k.id === id)?.name).filter(Boolean).join(" · ") || t.kategoriAdet.replace("{n}", String(s.katIds.length))
        : t.kategoriAdet.replace("{n}", String(s.katIds.length)),
    sonDakika: s.sonDakika ? t.sonDakikaAcik : t.sonDakikaKapali,
  });

  function adimAc(i: number) {
    setYon(i >= adim ? 1 : -1);
    setAdim(i);
    setMesaj("");
    setEkran("adim");
  }
  function ozeteDon() {
    setTaslak(kayitli);
    setMesaj("");
    setEkran("ozet");
  }
  function ileri() {
    if (adim < ADIM_SAYISI - 1) { setYon(1); setAdim(adim + 1); return; }
    void kaydet();
  }
  function geri() {
    if (adim === 0) { ozeteDon(); return; }
    setYon(-1);
    setAdim(adim - 1);
  }

  async function kaydet() {
    if (!taslak) return;
    setKaydediliyor(true);
    setMesaj("");
    const { data, error } = await supabaseBrowser().rpc("newsletter_tercih_yaz", {
      p_token: token,
      p_sehir_ids: taslak.sehirIds,
      p_kategori_ids: taslak.katIds,
      p_siklik: taslak.siklik,
      p_son_dakika: taslak.sonDakika,
      p_saat: taslak.saat,
      p_gun: taslak.gun,
    });
    setKaydediliyor(false);
    if (error || data !== true) { setMesaj(dict.common.error); return; }
    setKayitli(taslak);
    setEkran("bitti");
  }

  /** Çıkmış aboneyi geri aç; başarılıysa özet ekranı açılır. */
  async function tekrarAbone() {
    setGeriDonuyor(true);
    const { data, error } = await supabaseBrowser().rpc("newsletter_geri_al", { p_token: token });
    setGeriDonuyor(false);
    if (error || data !== true) { setMesaj(dict.common.error); return; }
    setCikti(false);
    setMesaj("");
  }

  const cikisBag = (
    <p className="kb-bt-cikis">
      <a href={bultenYolu(locale, "bulten-cikis", token)}>{t.cikisYap}</a>
    </p>
  );

  if (yukleniyor) {
    return (
      <div className="kb-bt" aria-busy="true">
        <div className="kb-bt-kart" style={{ display: "grid", gap: 14 }}>
          <span className="kb-bt-isk" style={{ width: "54%", height: 22, margin: "0 auto" }} />
          <span className="kb-bt-isk" style={{ width: "40%", height: 12, margin: "0 auto 8px" }} />
          {[0, 1, 2, 3].map((i) => <span key={i} className="kb-bt-isk" style={{ height: 54, borderRadius: 14, animationDelay: `${i * 90}ms` }} />)}
        </div>
        <span className="muted" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{t.yukleniyor}</span>
      </div>
    );
  }

  if (!bulundu || !taslak || !kayitli) {
    return <p className="muted" style={{ padding: "60px var(--gut)", textAlign: "center" }}>{t.onayHata}</p>;
  }

  /*
   * ┌─ ÇIKMIŞ ABONEYE TERCİH EKRANI GÖSTERİLMİYOR ⚠️ ───────────┐
   * │ Önce durum, sonra ayar: çıkmış abone tercih kaydetse de    │
   * │ posta gelmezdi ve bunu hiçbir yerde görmezdi.               │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (cikti) {
    return (
      <div className="kb-bt kb-bt-kart kb-bt-orta">
        <span className="kb-bt-simge" data-ton="notr" aria-hidden><Icon name="mail" size={30} /></span>
        <h1 ref={baslikRef} tabIndex={-1} className="kb-bt-baslik">{t.cikmisBaslik}</h1>
        <p className="kb-bt-alt">{t.cikmisMetin}</p>
        <p className="kb-bt-eposta">{eposta}</p>
        <button type="button" onClick={() => void tekrarAbone()} disabled={geriDonuyor} className="kb-bp-gonder" style={{ width: "100%" }}>
          {geriDonuyor ? t.gonderiliyor : t.tekrarAbone}
        </button>
        {mesaj ? <p role="status" className="kb-bt-mesaj">{mesaj}</p> : null}
      </div>
    );
  }

  const ozet = ozetMetni(kayitli);
  const satirlar: Array<{ ikon: "clock" | "pin" | "grid" | "bell"; etiket: string; deger: string; dolu: boolean; adim: number }> = [
    { ikon: "clock", etiket: t.siklik, deger: ozet.siklik, dolu: true, adim: 0 },
    { ikon: "pin", etiket: t.sehirEtiket, deger: ozet.sehir, dolu: kayitli.sehirIds.length > 0, adim: 1 },
    { ikon: "grid", etiket: t.konular, deger: ozet.konu, dolu: kayitli.katIds.length > 0, adim: 2 },
    { ikon: "bell", etiket: t.sonDakikaKisa, deger: ozet.sonDakika, dolu: kayitli.sonDakika, adim: 3 },
  ];

  if (ekran === "ozet") {
    return (
      <div className="kb-bt">
        <header className="kb-bt-ust">
          <span className="kb-bt-simge" aria-hidden><Icon name="mail" size={28} /></span>
          <h1 ref={baslikRef} tabIndex={-1} className="kb-bt-baslik">{t.tercihBaslik}</h1>
          <p className="kb-bt-eposta">{eposta}</p>
        </header>
        <div className="kb-bp-tercih kb-bt-liste" role="list" aria-label={t.tercihBaslik}>
          {satirlar.map((s) => (
            <div key={s.etiket} role="listitem" className="kb-bp-secim" data-dolu={s.dolu ? "" : undefined}>
              <button type="button" className="kb-bp-secim-ac" onClick={() => adimAc(s.adim)}>
                <span className="kb-bp-secim-ikon" aria-hidden><Icon name={s.ikon} size={17} /></span>
                <span className="kb-bp-secim-yazi">
                  <span className="kb-bp-secim-etiket">{s.etiket}</span>
                  <span className="kb-bp-secim-deger">{s.deger}</span>
                </span>
                <span className="kb-bp-secim-ok" aria-hidden><Icon name="chevronRight" size={16} /></span>
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="kb-bp-gonder" style={{ width: "100%" }} onClick={() => adimAc(0)}>{t.tercihDuzenle}</button>
        {cikisBag}
      </div>
    );
  }

  if (ekran === "bitti") {
    return (
      <div className="kb-bt kb-bt-kart kb-bt-orta kb-bp-basari" role="status">
        <span className="kb-bp-tik" aria-hidden>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path className="kb-bp-tik-yol" d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <h1 ref={baslikRef} tabIndex={-1} className="kb-bt-baslik">{t.kaydedildiBaslik}</h1>
        <p className="kb-bt-alt">{t.kaydedildiMetin}</p>
        <ul className="kb-bt-ozet">
          {satirlar.map((s) => (
            <li key={s.etiket}><span>{s.etiket}</span><b>{s.deger}</b></li>
          ))}
        </ul>
        <Link href={href(locale, "home")} className="kb-bp-gonder" style={{ alignSelf: "stretch" }}>{t.siteyeDon}</Link>
        <button type="button" className="kb-bt-ikincil" onClick={() => setEkran("ozet")}>{t.tercihlereDon}</button>
      </div>
    );
  }

  /* ── ADIMLAR ── */
  const s = taslak;
  const yaz = (p: Partial<Secim>) => setTaslak((x) => (x ? { ...x, ...p } : x));
  const basliklar = [
    [t.adimSiklik, t.adimSiklikAlt],
    [t.adimSehir, t.adimSehirAlt],
    [t.adimKonu, t.adimKonuAlt],
    [t.adimSonDakika, t.adimSonDakikaAlt],
  ] as const;
  const sonAdim = adim === ADIM_SAYISI - 1;
  const saatler = SAATLER.includes(s.saat) ? SAATLER : [...SAATLER, s.saat].sort((a, b) => a - b);

  return (
    <div className="kb-bt kb-bt-adimli">
      <div className="kb-bt-cubuk">
        <button type="button" className="kb-bt-yuvarlak" onClick={geri} aria-label={dict.common.back}>
          <Icon name="chevronLeft" size={18} strokeWidth={2} />
        </button>
        <div className="kb-bt-ilerleme" role="progressbar" aria-label={t.tercihBaslik}
          aria-valuemin={1} aria-valuemax={ADIM_SAYISI} aria-valuenow={adim + 1}>
          {Array.from({ length: ADIM_SAYISI }, (_, i) => <span key={i} data-dolu={i <= adim ? "" : undefined} />)}
        </div>
        <button type="button" className="kb-bt-yuvarlak" onClick={ozeteDon} aria-label={dict.common.close}>
          <Icon name="close" size={16} strokeWidth={2} />
        </button>
      </div>

      <section key={adim} className="kb-bt-adim" data-yon={yon === 1 ? "ileri" : "geri"} aria-labelledby="kb-bt-adim-baslik">
        <p className="kb-bt-sayac">{t.adimSayaci.replace("{n}", String(adim + 1)).replace("{t}", String(ADIM_SAYISI))}</p>
        <h1 id="kb-bt-adim-baslik" ref={baslikRef} tabIndex={-1} className="kb-bt-baslik">{basliklar[adim][0]}</h1>
        <p className="kb-bt-alt">{basliklar[adim][1]}</p>

        {adim === 0 ? (
          <div className="kb-bt-govde">
            <div role="radiogroup" aria-label={t.siklik} className="kb-bt-secenekler">
              {([["gunluk", t.siklikGunluk, t.gunlukAciklama, "clock"], ["haftalik", t.siklikHaftalik, t.haftalikAciklama, "news"]] as const).map(([d, ad, acik, ikon]) => (
                <button key={d} type="button" role="radio" aria-checked={s.siklik === d} className="kb-bt-secenek" onClick={() => yaz({ siklik: d })}>
                  <span className="kb-bt-secenek-ikon" aria-hidden><Icon name={ikon} size={20} /></span>
                  <span className="kb-bt-secenek-yazi"><b>{ad}</b><span>{acik}</span></span>
                  <span className="kb-bt-radyo" aria-hidden />
                </button>
              ))}
            </div>
            {s.siklik === "haftalik" ? (
              <fieldset className="kb-bt-grup">
                <legend>{t.gun}</legend>
                <div className="kb-bt-cipler" role="radiogroup" aria-label={t.gun}>
                  {gunler.map((g, i) => (
                    <button key={g} type="button" role="radio" aria-checked={s.gun === i + 1} className="kb-bt-cip" onClick={() => yaz({ gun: i + 1 })}>{g}</button>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <fieldset className="kb-bt-grup">
              <legend>{t.saat}</legend>
              <div className="kb-bt-cipler" role="radiogroup" aria-label={t.saat}>
                {saatler.map((h) => (
                  <button key={h} type="button" role="radio" aria-checked={s.saat === h} className="kb-bt-cip" onClick={() => yaz({ saat: h })}>{saatMetni(h)}</button>
                ))}
              </div>
            </fieldset>
          </div>
        ) : adim === 1 ? (
          <div className="kb-bt-govde">
            <div className="kb-bt-durum">
              <Icon name="pin" size={15} />
              <span>{s.sehirIds.length ? (iller.find((i) => i.id === s.sehirIds[0])?.name ?? "…") : t.sehirHepsi}</span>
              {s.sehirIds.length ? (
                <button type="button" onClick={() => yaz({ sehirIds: [] })} aria-label={t.secimiTemizle}><Icon name="close" size={13} strokeWidth={2} /></button>
              ) : null}
            </div>
            <div className="kb-bt-liste-kutu" data-hide-sb>
              <SehirListesi
                cities={ilSecenekleri}
                current={s.sehirIds[0] ?? null}
                onPick={(id) => yaz({ sehirIds: id === "" ? [] : [id] })}
                searchPlaceholder={t.sehirAra}
                emptyText={dict.srv.noResult}
                temizlenebilir
                aramaOdak={false}
                yukleniyor={iller.length === 0}
              />
            </div>
          </div>
        ) : adim === 2 ? (
          <div className="kb-bt-govde">
            <div className="kb-bt-durum">
              <Icon name="grid" size={15} />
              <span>{s.katIds.length === 0 ? t.kategoriHepsi : t.kategoriSecili.replace("{n}", String(s.katIds.length))}</span>
              {s.katIds.length ? (
                <button type="button" onClick={() => yaz({ katIds: [] })} aria-label={t.secimiTemizle}><Icon name="close" size={13} strokeWidth={2} /></button>
              ) : null}
            </div>
            <div className="kb-bt-liste-kutu" data-hide-sb>
              <KategoriListesi
                kategoriler={katSecenekleri}
                secili={s.katIds}
                degistir={(ids) => yaz({ katIds: ids })}
                aramaIpucu={t.kategoriAra}
                bosMetin={dict.srv.noResult}
                yukleniyor={kategoriler.length === 0}
              />
            </div>
          </div>
        ) : (
          <div className="kb-bt-govde">
            <button type="button" role="switch" aria-checked={s.sonDakika} className="kb-bt-anahtar" onClick={() => yaz({ sonDakika: !s.sonDakika })}>
              <span className="kb-bt-secenek-ikon" aria-hidden><Icon name="bell" size={20} /></span>
              <span className="kb-bt-secenek-yazi"><b>{t.sonDakika}</b><span>{s.sonDakika ? t.sonDakikaAcik : t.sonDakikaKapali}</span></span>
              <span className="kb-bt-dugme" aria-hidden><span /></span>
            </button>
          </div>
        )}
      </section>

      <div className="kb-bt-serit">
        {mesaj ? <p role="alert" className="kb-bt-mesaj">{mesaj}</p> : null}
        <div className="kb-bt-serit-ic">
          <button type="button" className="kb-bt-ikincil kb-bt-geri" onClick={geri}>{adim === 0 ? t.vazgec : t.geri}</button>
          <button type="button" className="kb-bp-gonder" onClick={ileri} disabled={kaydediliyor} aria-busy={kaydediliyor || undefined}>
            {kaydediliyor ? <><span className="kb-bp-donen" aria-hidden />{t.gonderiliyor}</> : sonAdim ? t.tercihKaydet : t.devam}
          </button>
        </div>
        {cikisBag}
      </div>
    </div>
  );
}
