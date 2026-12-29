"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Deprem } from "@/app/api/deprem/route";
import dynamic from "next/dynamic";
import { renk } from "@/lib/deprem-renk";
import { useSozluk } from "@/i18n/SozlukBaglami";
import DepremDetay from "./DepremDetay";
import { useSimdi } from "@/components/site/ZamanSaglayici";

/*
 * ⚠ HARİTA SUNUCUDA ÇİZİLMİYOR.
 * Leaflet `window`a doğrudan erişiyor; `ssr: false` olmadan
 * sunucu tarafı derleme çöküyor.
 */
const DepremHarita = dynamic(() => import("./DepremHarita"), {
  ssr: false,
  loading: () => <div className="kb-deprem-leaflet kb-deprem-yukleniyor" />,
});

/* ══════════════════════════════════════════════════════════════
   DEPREM TAKİP

   Solda Türkiye haritası, sağda süzgeçli liste.

   ┌─ HARİTA NEDEN SVG ⚠️ ─────────────────────────────────────┐
   │ Leaflet ya da Mapbox gibi bir kütüphane çekmek sayfaya    │
   │ yüzlerce kilobayt ekliyor, dış bir CDN'e bağımlı hâle     │
   │ getiriyor ve karo (tile) isteği başına ücret doğurabiliyor.│
   │                                                              │
   │ Burada gösterilen şey noktaların ülke içindeki KONUMU;     │
   │ sokak detayı gerekmiyor. Basit bir SVG ülke sınırı ve      │
   │ enlem/boylam → piksel dönüşümü yeterli, bağımlılık sıfır. │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */


/*
 * ⚠ ETİKETLER SÖZLÜKTEN, LİSTELER SABİT.
 * Eşikler (0/3/4/5 ve 6/24/72/168) veri; yalnızca gösterilen
 * etiket çeviriye gidiyor. Saat/gün etiketleri "{n} saat" ve
 * "{n} gün" kalıplarından üretiliyor — her dil için dört ayrı
 * anahtar açmak gerekmiyor.
 */
const BUYUKLUK_ESIK = [0, 3, 4, 5];
const ZAMAN_SAAT = [6, 24, 72, 168];

export default function DepremPanel({
  merkez,
}: {
  /* Varsayılan şehrin koordinatı — harita buraya odaklanıyor */
  merkez: { lat: number; lon: number } | null;
}) {
  /* `d` bu dosyada deprem kaydı için kullanılıyor; sözlük `sz` */
  const sz = useSozluk();
  const [veri, setVeri] = useState<Deprem[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  /*
   * ⚠ DURUMDA METİN DEĞİL KOD TUTULUYOR.
   * Hata metni çekme sırasında üretilseydi `cek` sözlüğe bağımlı
   * hâle gelir ve dil değişiminde eski dildeki cümle ekranda
   * kalırdı. Kod tutulup çeviri çizim anında yapılıyor.
   */
  const [hata, setHata] = useState<"limit" | "yok" | "baglanti" | null>(null);
  const [bayat, setBayat] = useState(false);
  /* elde gösterilen liste var mı — dakikalık yenileme kapanışında okunuyor */
  const listeVar = useRef(false);

  /*
   * ⚠ VERİNİN YAŞI DA GÖSTERİLİYOR.
   * Yalnızca "gecikmeli" yazmak yetmiyordu: okur listenin bir
   * dakika mı yoksa beş saat mi eski olduğunu bilemiyordu.
   */
  const [yasSaat, setYasSaat] = useState<number | null>(null);

  const [minBuyukluk, setMinBuyukluk] = useState(0);
  const [saat, setSaat] = useState(24);
  const [il, setIl] = useState("");
  const [secili, setSecili] = useState<string | null>(null);

  const listeRef = useRef<HTMLDivElement>(null);

  /*
   * ⚠ TEMA DOM'DAN OKUNUYOR.
   * Harita karosu temaya göre değişiyor; sunucudan gelen bir
   * değer önbelleğe alınıp yanlış temayı taşırdı.
   */
  const [koyu, setKoyu] = useState(true);
  useEffect(() => {
    const kok = document.documentElement;
    const olc = () => setKoyu(kok.dataset.theme !== "light");
    olc();
    const g = new MutationObserver(olc);
    g.observe(kok, { attributes: true, attributeFilter: ["data-theme"] });
    return () => g.disconnect();
  }, []);

  const cek = useCallback(async () => {
    try {
      const y = await fetch("/api/deprem");
      const j = (await y.json()) as {
        depremler?: Deprem[]; error?: string; bayat?: boolean; yasSaat?: number;
      };
      if (!y.ok || !j.depremler) {
        /*
         * 44: ELDEKİ LİSTE SİLİNMİYOR. Sayfa açıkken kaynak bir dakika
         *   yanıt vermeyince liste yerine hata cümlesi çıkıyordu; şimdi
         *   liste kalıyor, üstte "gecikmeli" notu beliriyor.
         */
        if (listeVar.current) { setBayat(true); setYasSaat(null); return; }
        setHata(j.error === "rate_limited" ? "limit" : "yok");
        return;
      }
      listeVar.current = j.depremler.length > 0;
      setVeri(j.depremler);
      setBayat(Boolean(j.bayat));
      setYasSaat(typeof j.yasSaat === "number" ? j.yasSaat : null);
      setHata(null);
    } catch {
      if (listeVar.current) setBayat(true);
      else setHata("baglanti");
    } finally {
      setYukleniyor(false);
    }
  }, []);

  useEffect(() => {
    void cek();
    /*
     * ⚠ 60 SANİYEDE BİR — DAHA SIK DEĞİL.
     * Sunucu tarafı zaten 60 saniye önbellekliyor; daha sık
     * sormak aynı yanıtı tekrar almak demek.
     */
    const z = setInterval(() => void cek(), 60_000);
    return () => clearInterval(z);
  }, [cek]);

  /* İl listesi veriden üretiliyor — sabit liste eskiyebilir */
  const iller = useMemo(() => {
    const s = new Set<string>();
    for (const d of veri) if (d.il) s.add(d.il);
    return [...s].sort((a, b) => a.localeCompare(b, "tr"));
  }, [veri]);

  /*
   * 43: "şimdi" sayfanın anından (ZamanSaglayici). Çizimde `Date.now()` sunucuyla
   *     tarayıcıda farklı liste ve metin üretiyordu (hidrasyon hatası #418).
   */
  const simdi = useSimdi();
  const suzulmus = useMemo(() => {
    return veri.filter((d) => {
      if (d.buyukluk < minBuyukluk) return false;
      if (il && d.il !== il) return false;

      /*
       * ⚠ AFAD TARİHİ YEREL SAAT, `Z` YOK.
       * `new Date("2026-09-04 05:22:18")` Safari'de geçersiz;
       * boşluk `T` ile değiştiriliyor.
       */
      const t = new Date(d.tarih.replace(" ", "T")).getTime();
      if (!Number.isFinite(t)) return true;
      return simdi - t <= saat * 3600_000;
    });
  }, [veri, minBuyukluk, saat, il, simdi]);

  const enBuyuk = useMemo(
    () => suzulmus.reduce((a, b) => (b.buyukluk > a ? b.buyukluk : a), 0),
    [suzulmus],
  );

  function zamanMetni(tarih: string): string {
    const t = new Date(tarih.replace(" ", "T")).getTime();
    if (!Number.isFinite(t)) return tarih;
    const fark = Math.floor((simdi - t) / 60000);
    if (fark < 1) return sz.srv.justNow;
    if (fark < 60) return sz.srv.minAgo.replace("{n}", String(fark));
    const s = Math.floor(fark / 60);
    if (s < 24) return sz.srv.hourAgo.replace("{n}", String(s));
    return sz.srv.dayAgo.replace("{n}", String(Math.floor(s / 24)));
  }

  const hataMetni = hata === "limit" ? sz.srv.rateLimited
    : hata === "baglanti" ? sz.common.connectionFailed
    : hata ? sz.srv.quakeUnavailable
    : null;

  const secim = suzulmus.find((d) => d.id === secili) ?? null;

  /* 44: özet kutuları — süzgece göre sayı, en büyük ve en son deprem */
  const enBuyukKayit = suzulmus.reduce<Deprem | null>((a, b) => (!a || b.buyukluk > a.buyukluk ? b : a), null);
  const enSon = suzulmus.reduce<Deprem | null>((a, b) => {
    if (!a) return b;
    const ta = new Date(a.tarih.replace(" ", "T")).getTime();
    const tb = new Date(b.tarih.replace(" ", "T")).getTime();
    return tb > ta ? b : a;
  }, null);
  const pencere = saat < 48 ? sz.srv.nHours.replace("{n}", String(saat)) : sz.srv.nDays.replace("{n}", String(saat / 24));
  const [sayiOn, sayiSon] = sz.srv.quakeCount.split("{n}");

  return (
    <div className="kb-deprem">
      {/* ---- ÖZET ---- */}
      <div className="kb-deprem-ozetler" aria-live="polite">
        <div className="kb-hz-kart kb-deprem-ozet">
          <span className="kb-deprem-ozet-etiket">{sz.srv.quakeTotal}</span>
          {yukleniyor ? <span className="kb-deprem-ozet-iskelet" aria-hidden /> : (
            /*
              ⚠ SAYI `<strong>` İÇİNDE KALIYOR. Kalıp "{n} deprem"; yer tutucunun iki
              yanı dile göre değişiyor — metin parçalanıp sayı araya konuyor.
            */
            <span className="kb-deprem-ozet-deger">{sayiOn}<strong>{suzulmus.length}</strong>{sayiSon ?? ""}</span>
          )}
          <span className="kb-deprem-ozet-alt">{pencere}{il ? ` · ${il}` : ""}</span>
        </div>
        <div className="kb-hz-kart kb-deprem-ozet">
          <span className="kb-deprem-ozet-etiket">{sz.srv.largestQuake}</span>
          {yukleniyor ? <span className="kb-deprem-ozet-iskelet" aria-hidden /> : (
            <span className="kb-deprem-ozet-deger">
              <strong className={enBuyuk > 0 ? "kb-deprem-renkli" : undefined} style={enBuyuk > 0 ? { ["--m" as string]: renk(enBuyuk) } : undefined}>{enBuyuk > 0 ? enBuyuk.toFixed(1) : "—"}</strong>
            </span>
          )}
          <span className="kb-deprem-ozet-alt">{enBuyukKayit?.yer ?? "\u00a0"}</span>
        </div>
        <div className="kb-hz-kart kb-deprem-ozet">
          <span className="kb-deprem-ozet-etiket">{sz.srv.lastQuake}</span>
          {yukleniyor ? <span className="kb-deprem-ozet-iskelet" aria-hidden /> : (
            <span className="kb-deprem-ozet-deger"><strong>{enSon ? zamanMetni(enSon.tarih) : "—"}</strong></span>
          )}
          <span className="kb-deprem-ozet-alt">{enSon ? `${enSon.buyukluk.toFixed(1)} · ${enSon.yer}` : "\u00a0"}</span>
        </div>
      </div>

      {bayat ? (
        <p className="kb-deprem-bayat" role="status">
          {yasSaat && yasSaat > 0 ? sz.srv.listAgeHours.replace("{n}", String(yasSaat)) : sz.srv.staleNotice}
        </p>
      ) : null}

      <div className="kb-deprem-ana">
        {/* ---- HARİTA ---- */}
        <div className="kb-deprem-harita">
          <DepremHarita
            veri={suzulmus}
            secili={secili}
            onSec={(id) => {
              setSecili(id);
              listeRef.current
                ?.querySelector(`[data-id="${id}"]`)
                ?.scrollIntoView({ block: "center", behavior: "smooth" });
            }}
            merkez={merkez}
            koyu={koyu}
          />
        </div>

        {/* ---- LİSTE ---- */}
        <div className="kb-deprem-liste">
          <div className="kb-deprem-suzgec">
            <label className="kb-deprem-il">
              <span className="sr-only">{sz.srv.pickProvince}</span>
              <select value={il} onChange={(e) => setIl(e.target.value)}>
                <option value="">{sz.srv.allProvinces}</option>
                {iller.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
            </label>

            <div className="kb-deprem-segment" role="radiogroup" aria-label={sz.srv.magnitude}>
              {BUYUKLUK_ESIK.map((k) => (
                <button key={k} type="button" role="radio" aria-checked={minBuyukluk === k} onClick={() => setMinBuyukluk(k)}>
                  {k === 0 ? sz.common.all : `${k}+`}
                </button>
              ))}
            </div>

            <div className="kb-deprem-segment" role="radiogroup" aria-label={sz.srv.time}>
              {ZAMAN_SAAT.map((k) => (
                <button key={k} type="button" role="radio" aria-checked={saat === k} onClick={() => setSaat(k)}>
                  {k < 48 ? sz.srv.nHours.replace("{n}", String(k)) : sz.srv.nDays.replace("{n}", String(k / 24))}
                </button>
              ))}
            </div>
          </div>

          <div className="kb-deprem-kayitlar" ref={listeRef}>
            {yukleniyor ? (
              [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="kb-deprem-iskelet" aria-hidden />)
            ) : hataMetni ? (
              <p className="kb-deprem-bos">{hataMetni}</p>
            ) : suzulmus.length === 0 ? (
              <p className="kb-deprem-bos">{sz.srv.noQuakes}</p>
            ) : (
              suzulmus.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  data-id={d.id}
                  onClick={() => setSecili(d.id)}
                  aria-pressed={d.id === secili}
                  className="kb-deprem-kart"
                >
                  {/* 44: büyüklük rengi CSS'te okunur tona çekiliyor (sarı zeminde sarı yazı okunmuyordu) */}
                  <span className="kb-deprem-mag" style={{ ["--m" as string]: renk(d.buyukluk) }}>
                    {d.buyukluk.toFixed(1)}
                  </span>
                  <span className="kb-deprem-metin">
                    <span className="kb-deprem-yer">{d.yer}</span>
                    <span className="kb-deprem-alt">{zamanMetni(d.tarih)} · {d.derinlik.toFixed(1)} {sz.srv.kmDepth}</span>
                  </span>
                  <span className="kb-deprem-ok" aria-hidden>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
                  </span>
                </button>
              ))
            )}
          </div>
          <p className="kb-deprem-kaynak">{sz.srv.quakeSource}</p>
        </div>
      </div>

      {/*
        AYRINTI — 44: öbür pencerelerle aynı kabuk (masaüstünde ortada,
        telefonda alttan). Deprem ayrıntıları (derinlik, koordinat,
        tarih) burada.
      */}
      <DepremDetay deprem={secim} onKapat={() => setSecili(null)} />
    </div>
  );
}
