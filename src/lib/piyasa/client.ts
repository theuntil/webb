import "server-only";
import { cache } from "react";
import { birKez } from "@/lib/gunluk";
import { soguyor, basarisiz, basarili, retryAfterMs } from "@/lib/soguma";
import {
  anlikAyar, anlikOku, EN_ESKI_SN, kodlaSuz, seriKes, tazeVeri, type AnlikSatir,
} from "./anlik";
import { seciliBirim } from "./sembol";
import { piyasaAyari } from "@/lib/yapilandirma/ayar";
import { publicConfig } from "@/lib/config";

/*
 * ══════════════════════════════════════════════════════════════
 *  PİYASA API İSTEMCİSİ
 *
 *  Kaynak: https://piyasa.rovandcloud.com
 *  TCMB döviz · Borsa İstanbul kıymetli maden · kripto
 *
 *  ┌─ ANAHTAR ASLA TARAYICIYA GİTMEZ ⚠️ ───────────────────────┐
 *  │ Belge açıkça söylüyor: tarayıcıya gömülen anahtar herkese │
 *  │ açıktır. Bu dosya `server-only`; anahtar yalnızca sunucu  │
 *  │ tarafında okunuyor ve istekler oradan geçiyor.            │
 *  │                                                              │
 *  │ Bu yüzden ortam değişkeninin adında `NEXT_PUBLIC_` YOK.   │
 *  └──────────────────────────────────────────────────────────────┘
 * ══════════════════════════════════════════════════════════════
 */

/*
 * 30m: adres ve anahtar panelde (Servisler › Piyasa); eski PIYASA_API_URL/
 * PIYASA_API_KEY yalnız geçiş yedeği (`lib/yapilandirma/ayar.ts`; adres
 * alanına anahtar yazılmışsa öntanımlıya düşülür). Her çağrıda okunuyor:
 * panelde değişince yeniden başlatma gerekmez.
 */
const anahtar = (): string => piyasaAyari()?.anahtar ?? "";
const taban = (): string => (piyasaAyari()?.adres ?? "https://piyasa.rovandcloud.com").replace(/\/+$/, "");

/* yama 278: işçinin yazdığı anlık görüntü (anon okuma; anahtar yok). 30m: Supabase paketten */
function anlik() {
  const c = publicConfig();
  return anlikAyar({ NEXT_PUBLIC_SUPABASE_URL: c.supabaseUrl, NEXT_PUBLIC_SUPABASE_ANON_KEY: c.supabaseAnonKey });
}

/**
 * Bölüm gösterilsin mi. yama 278: anlık görüntü okunabiliyorsa
 * (Supabase adresi var) ortam anahtarı olmasa da EVET; veri
 * gelmezse fonksiyonlar boş döner ve bölüm yine boş kalır.
 */
export function piyasaHazir(): boolean {
  return Boolean(anahtar()) || anlik() !== null;
}

/** Bir istek içinde tek okuma; istekler arası 30 sn (Next veri önbelleği) */
const anlikTurler = cache(async (): Promise<Map<string, AnlikSatir>> =>
  anlikOku("tur=in.(kurlar,madenler,kripto,altinlar)", 30, anlik()));
const anlikSeri = cache(async (kod: string): Promise<AnlikSatir | undefined> =>
  (await anlikOku(`tur=eq.seri:${encodeURIComponent(kod)}`, 600, anlik())).get(`seri:${kod}`));

/*
 * 36: MarketCore seçimleri. İşçi panelde seçilen sembollerin fiyatını 'teklif' satırına yazar (etiket ve sınıfla);
 * görüntü eskiyse (30 dk) kullanılmaz.
 */
export interface McTeklif { symbol: string; label: string; sinif: string | null; price: number; changePercent: number | null; birim?: string }
export interface McTeklifler { siniflar: string[] | null; data: McTeklif[] }
const anlikTeklif = cache(async (): Promise<AnlikSatir | undefined> =>
  (await anlikOku("tur=eq.teklif", 30, anlik())).get("teklif"));
export async function mcTeklifler(): Promise<McTeklifler | null> {
  const r = await anlikTeklif().catch(() => undefined);
  if (!r) return null;
  const yas = (Date.now() - Date.parse(r.alindi)) / 1000;
  if (!Number.isFinite(yas) || yas > EN_ESKI_SN.teklif) return null;
  const v = (r.veri ?? {}) as { siniflar?: unknown; data?: unknown };
  const data: McTeklif[] = (Array.isArray(v.data) ? v.data : []).flatMap((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const price = typeof o.price === "number" && Number.isFinite(o.price) ? o.price : null;
    if (typeof o.symbol !== "string" || price === null) return [];
    return [{
      symbol: o.symbol.toUpperCase(), label: typeof o.label === "string" && o.label ? o.label : o.symbol, price,
      sinif: typeof o.sinif === "string" ? o.sinif : null,
      birim: seciliBirim(o.symbol, typeof o.sinif === "string" ? o.sinif : null, typeof o.currency === "string" ? o.currency.toUpperCase() : null),
      changePercent: typeof o.changePercent === "number" && Number.isFinite(o.changePercent) ? o.changePercent : null,
    }];
  });
  const siniflar = Array.isArray(v.siniflar) ? v.siniflar.filter((x): x is string => typeof x === "string") : null;
  return data.length ? { siniflar, data } : null;
}

function anlikYokUyar(ne: string): void {
  if (!anahtar()) {
    birKez(`piyasa:anlik-yok:${ne}`,
      `[PIYASA] ${ne}: anlık görüntü yok ya da eski ve doğrudan okuma anahtarı da yok ` +
      "(panel › Sağlayıcılar'da bir piyasa sağlayıcısı açın; işçi birkaç dakikada doldurur)");
  }
}

/*
 * Tazelenme sürelerini belge veriyor:
 *   döviz  → iş günleri ~15:30, günde bir
 *   maden  → günlük kapanış
 *   kripto → dakikada bir
 *
 * Belge ayrıca "aynı veriyi saniyede birçok kez istemenin faydası
 * yok" diyor. Süreler ona göre seçildi.
 */
export const TAZELE = {
  doviz: 60 * 30,
  maden: 60 * 30,
  kripto: 60,
  hepsi: 60,
  /*
   * ⚠ SERİ UZUN ÖNBELLEKLENİYOR.
   * TCMB günlük veri yayınlıyor; altı saat bile fazlaydı.
   * Bir gün tutmak hem doğru hem sayfayı hızlandırıyor.
   */
  seri: 60 * 60 * 24,
} as const;

/*
 * ⚠ TEKRAR BASMIYOR. Piyasa şeridi her sayfa isteğinde
 * yenileniyor; kaynak kapalıysa aynı satır saniyede birkaç kez
 * yazılıyordu (ölçüldü: 10 saniyede ~40 satır). Artık aynı
 * sebep 10 dakikada bir, susturulan tekrar sayısıyla birlikte
 * yazılıyor.
 */
function piyasaHata(sebep: string, ayrinti?: unknown) {
  birKez(
    `piyasa:${sebep.replace(/[0-9]{2,}/g, "#")}`,
    `[PIYASA] ${sebep}${ayrinti === undefined ? "" : " " + String(ayrinti)}`,
    "error",
  );
}

/**
 * API'ye tek istek.
 *
 * ⚠ HER HATA DURUMU AYRI ELE ALINIYOR.
 * Belgedeki kodlar: 401 anahtar, 403 yetki/engel, 404 bilinmeyen
 * kayıt, 429 hız sınırı, 503 yoğunluk. Sessizce `null` dönmek
 * sorunu teşhis edilemez yapardı.
 */
async function iste<T>(
  yol: string,
  revalidate: number,
  denemeler = 1,
): Promise<T | null> {
  if (!anahtar()) {
    piyasaHata("piyasa API anahtarı yok (panel › Servisler › Piyasa) — piyasa bölümleri gizlendi");
    return null;
  }

  const adres = `${taban()}${yol}`;
  /*
   * 65: uç az önce yanıt vermediyse (zaman aşımı, 5xx, 429) bir süre hiç
   * istenmiyor — bkz. lib/soguma.ts. Anahtar uç başına (sorgusuz yol): kripto
   * ucu düşükken kurlar etkilenmiyor.
   */
  const servis = `piyasa:${yol.split("?")[0]}`;
  if (soguyor(servis)) return null;

  for (let i = 0; i <= denemeler; i++) {
    try {
      const res = await fetch(adres, {
        headers: { "x-api-key": anahtar(), accept: "application/json" },
        next: { revalidate },
        /* Sağlayıcı yavaşlarsa sayfa beklemesin */
        /*
       * Dört saniye uzundu: sağlayıcı yanıt vermiyorsa
       * beklemek yerine o bölümü atlamak daha iyi.
       */
      /*
       * ⚠ 2.5 SANİYE KISAYDI.
       * Kaynak TCMB ve kripto uçlarını kendisi çağırıyor;
       * soğuk başlangıçta 4-5 saniye sürebiliyor. Sayfa zaten
       * Suspense içinde, beklemek çizimi engellemiyor.
       */
      signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const govde = (await res.json()) as T;
        basarili(servis);
        return govde;
      }

      if (res.status === 401) {
        piyasaHata(`401 — piyasa API anahtarı geçersiz (panel › Servisler › Piyasa). Adres: ${adres}`);
        return null;
      }
      if (res.status === 403) {
        piyasaHata(`403 — anahtarın bu uca yetkisi yok ya da geçici engel. ${yol}`);
        return null;
      }
      if (res.status === 404) {
        /* Bilinmeyen kod/sembol — hata değil, veri yok */
        return null;
      }
      if (res.status === 429) {
        /*
         * Belge `retry-after` başlığını veriyor; ona uyuluyor.
         * 65: ama çizimin içinde uyuyarak değil — o süre soğuma
         * (hiç istek yok, bölüm atlanır), sayfa beklemiyor.
         */
        basarisiz(servis, retryAfterMs(res.headers.get("retry-after")));
        piyasaHata("429 — hız sınırı aşıldı");
        return null;
      }
      if (res.status >= 500) {
        if (i < denemeler) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        basarisiz(servis);
        piyasaHata(`${res.status} — servis yanıt vermiyor. ${yol}`);
        return null;
      }

      piyasaHata(`beklenmeyen ${res.status}. ${yol}`);
      return null;
    } catch (e) {
      if (i >= denemeler) {
        basarisiz(servis);
        piyasaHata(`bağlantı kurulamadı: ${adres}`,
          e instanceof Error ? e.message : e);
        return null;
      }
    }
  }
  return null;
}

/* ---------- yanıt biçimleri (belgeye göre) ---------- */

export interface Degisim { diff?: number | null; pct?: number | null }

export interface Kur {
  code: string;
  name?: string | null;
  forexBuying?: number | null;
  forexSelling?: number | null;
  banknoteBuying?: number | null;
  banknoteSelling?: number | null;
  /** Kaç birim üzerinden yayınlandığı — JPY'de 100 */
  unit?: number | null;
  /** 1 birimin TL karşılığı; hesaplarda BU kullanılmalı */
  oneUnitTry?: number | null;
  crossRateUsd?: number | null;
  change?: Degisim | null;
}

export interface Maden {
  id: string;
  name?: string | null;
  date?: string | null;
  spot?: {
    tryPerGram?: number | null;
    tryPerKg?: number | null;
    usdPerOunce?: number | null;
    changePct?: number | null;
  } | null;
  noData?: boolean;
}

export interface Kripto {
  symbol: string;
  name?: string | null;
  usd?: number | null;
  try?: number | null;
  changePct24h?: number | null;
  lastUpdated?: string | null;
}

export interface PiyasaHepsi {
  currencies?: { date?: string | null; data?: Kur[] } | null;
  metals?: { data?: Maden[] } | null;
  crypto?: { usdTry?: number | null; usdTryDate?: string | null; data?: Kripto[] } | null;
  unavailable?: string[];
  stale?: boolean;
  date?: string | null;
  /**
   * 73: bölümün kaynağı — panelde eklenen servis (Servisler › Piyasa): adı, türü, verinin alındığı an. Yalnız veri
   * işçinin anlık görüntüsünden geldiyse bilinir; doğrudan istekle (yedek yol) geldiyse null (yanlış ad yazılmaz).
   */
  kaynaklar?: { currencies: PiyasaKaynak | null; metals: PiyasaKaynak | null; crypto: PiyasaKaynak | null };
}

/** 73: piyasa bölümünü yazan sağlayıcı (panelde eklenen servisin adı; sırsız) */
export interface PiyasaKaynak { ad: string; tip: string; alindi: string | null }

/** piyasa_kaynaklari() → tür başına sağlayıcı (yama 351; okura açık, ayar ve sır dönmez) */
export const piyasaKaynaklari = cache(async (): Promise<Record<string, PiyasaKaynak>> => {
  const c = anlik();
  const out: Record<string, PiyasaKaynak> = {};
  if (!c) return out;
  try {
    const r = await fetch(`${c.url}/rest/v1/rpc/piyasa_kaynaklari`, {
      method: "POST",
      headers: { apikey: c.anahtar, Authorization: `Bearer ${c.anahtar}`, "content-type": "application/json", Accept: "application/json" },
      body: "{}",
      next: { revalidate: 300, tags: ["piyasa-anlik"] },
      signal: AbortSignal.timeout(5000),
    } as RequestInit & { next?: { revalidate?: number; tags?: string[] } });
    if (!r.ok) return out;
    const d = (await r.json()) as unknown;
    if (!d || typeof d !== "object" || Array.isArray(d)) return out;
    for (const [tur, v] of Object.entries(d as Record<string, unknown>)) {
      const o = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
      const ad = typeof o?.ad === "string" ? o.ad.trim().slice(0, 80) : "";
      if (!ad) continue;
      out[tur] = { ad, tip: typeof o?.tip === "string" ? o.tip : "", alindi: typeof o?.alindi === "string" ? o.alindi : null };
    }
  } catch {
    /* kaynak bilinmiyor: ad yazılmaz */
  }
  return out;
});

/** Bölüm anlık görüntüden (taze ve dolu) mu geldi; geldiyse kaynağı */
async function bolumKaynagi(tur: "kurlar" | "madenler" | "kripto" | "altinlar" | "teklif"): Promise<PiyasaKaynak | null> {
  const satir = tur === "teklif" ? await anlikTeklif() : (await anlikTurler()).get(tur);
  const v = tazeVeri<{ data?: unknown[] }>(satir, tur);
  if (!v?.data?.length) return null;
  return (await piyasaKaynaklari())[tur] ?? null;
}

/** 73: bütün bölümlerin kaynağı (uygulamalar ve sitenin piyasa sayfası) */
export async function piyasaKaynakOzeti(): Promise<Record<"currencies" | "metals" | "crypto" | "gold" | "watchlist", PiyasaKaynak | null>> {
  const [currencies, metals, crypto, gold, watchlist] = await Promise.all([
    bolumKaynagi("kurlar"), bolumKaynagi("madenler"), bolumKaynagi("kripto"), bolumKaynagi("altinlar"), bolumKaynagi("teklif"),
  ]);
  return { currencies, metals, crypto, gold, watchlist };
}

/* ---------- uç noktalar ---------- */

/**
 * Tek istekte döviz + maden + kripto.
 *
 * ⚠ BÖLÜMLER BAĞIMSIZ.
 * Belge: biri alınamazsa diğerleri yine döner ve sebep
 * `unavailable` dizisinde yazar. Bu yüzden tek bir bölümün
 * boş gelmesi tüm bloğu iptal etmiyor.
 */
/**
 * Tüm piyasa verisi.
 *
 * ┌─ `/v1/markets` DİYE BİR UÇ YOK ⚠️ ────────────────────────┐
 * │ Anahtarın yetkileri `rates`, `metals`, `crypto`, `gold`   │
 * │ ve `series`. `markets` bunların arasında değil; istek     │
 * │ yanıtsız kalıp zaman aşımına düşüyordu ("The operation    │
 * │ was aborted due to timeout").                               │
 * │                                                              │
 * │ Var olan üç uç paralel çağrılıp burada birleştiriliyor.   │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ BİRİ DÜŞERSE DİĞERLERİ GÖSTERİLİYOR.
 * `Promise.all` kullanılsaydı tek bir hata tüm piyasayı
 * boşaltıyordu. Ulaşılamayanlar `unavailable` içinde
 * bildiriliyor.
 */
type KurVeri = { date?: string | null; data?: Kur[] };
type MadenVeri = { data?: Maden[] };
type KriptoVeri = { usdTry?: number | null; usdTryDate?: string | null; data?: Kripto[] };

async function kurVerisi(): Promise<KurVeri | null> {
  const v = tazeVeri<KurVeri>((await anlikTurler()).get("kurlar"), "kurlar");
  if (v?.data?.length) return v;
  anlikYokUyar("döviz");
  return anahtar() ? iste<KurVeri>("/v1/rates", TAZELE.doviz) : null;
}

async function madenVerisi(): Promise<MadenVeri | null> {
  const v = tazeVeri<MadenVeri>((await anlikTurler()).get("madenler"), "madenler");
  if (v?.data?.length) return v;
  anlikYokUyar("maden");
  return anahtar() ? iste<MadenVeri>("/v1/metals", TAZELE.maden) : null;
}

async function kriptoVerisi(): Promise<KriptoVeri | null> {
  const v = tazeVeri<KriptoVeri>((await anlikTurler()).get("kripto"), "kripto");
  if (v?.data?.length) return v;
  anlikYokUyar("kripto");
  return anahtar() ? iste<KriptoVeri>("/v1/crypto", TAZELE.kripto) : null;
}

export async function piyasaHepsi(): Promise<PiyasaHepsi | null> {
  /* yama 278: önce anlık görüntü; bölüm yoksa ya da eskiyse eski yol */
  const [kur, maden, kripto] = await Promise.allSettled([
    kurVerisi(),
    madenVerisi(),
    kriptoVerisi(),
  ]);

  const al = <T,>(s: PromiseSettledResult<T | null>): T | null =>
    s.status === "fulfilled" ? s.value : null;

  const c = al(kur);
  const mt = al(maden);
  const k = al(kripto);

  const ulasilamayan: string[] = [];
  if (!c) ulasilamayan.push("currencies");
  if (!mt) ulasilamayan.push("metals");
  if (!k) ulasilamayan.push("crypto");

  /* Üçü de düştüyse gerçekten veri yok */
  if (ulasilamayan.length === 3) return null;

  const d: PiyasaHepsi = {
    currencies: c ? { date: c.date ?? null, data: c.data ?? [] } : null,
    metals: mt ? { data: mt.data ?? [] } : null,
    crypto: k
      ? {
        usdTry: k.usdTry ?? null,
        usdTryDate: k.usdTryDate ?? null,
        data: k.data ?? [],
      }
      : null,
    unavailable: ulasilamayan,
    date: c?.date ?? null,
  };
  const oz = await piyasaKaynakOzeti().catch(() => null);
  d.kaynaklar = { currencies: c ? oz?.currencies ?? null : null, metals: mt ? oz?.metals ?? null : null, crypto: k ? oz?.crypto ?? null : null };
  if (d?.unavailable?.length) {
    birKez(
      "piyasa:alinamayan",
      `[PIYASA] alınamayan bölümler: ${d.unavailable.join(", ")}`,
    );
  }
  return d;
}

export async function kurlar(kodlar?: string[]): Promise<Kur[]> {
  const anlik = tazeVeri<KurVeri>((await anlikTurler()).get("kurlar"), "kurlar");
  if (anlik?.data?.length) return kodlaSuz(anlik.data, (k) => k.code, kodlar);
  if (!anahtar()) { anlikYokUyar("döviz"); return []; }
  const q = kodlar?.length ? `?codes=${encodeURIComponent(kodlar.join(","))}` : "";
  const d = await iste<{ data?: Kur[] }>(`/v1/rates${q}`, TAZELE.doviz);
  return d?.data ?? [];
}

export async function madenler(): Promise<Maden[]> {
  const d = await madenVerisi();
  /*
   * ⚠ İŞLEM GÖRMEYEN MADEN GİZLENİYOR.
   * Belge: platin ve paladyum sık sık `noData: true` geliyor;
   * "arayüzünüzde bu kartları gizleyin" diyor.
   */
  return (d?.data ?? []).filter((m) => !m.noData && m.spot?.tryPerGram);
}

export async function kriptolar(semboller?: string[]): Promise<Kripto[]> {
  const anlik = tazeVeri<KriptoVeri>((await anlikTurler()).get("kripto"), "kripto");
  if (anlik?.data?.length) return kodlaSuz(anlik.data, (c) => c.symbol, semboller);
  if (!anahtar()) { anlikYokUyar("kripto"); return []; }
  const q = semboller?.length
    ? `?symbols=${encodeURIComponent(semboller.join(","))}` : "";
  const d = await iste<{ data?: Kripto[] }>(`/v1/crypto${q}`, TAZELE.kripto);
  return d?.data ?? [];
}

/* ---------- yardımcılar ---------- */

/**
 * Bir kurun 1 birim TL karşılığı.
 *
 * ┌─ JAPON YENİ TUZAĞI ⚠️ ─────────────────────────────────────┐
 * │ TCMB yeni 100 birim üzerinden yayınlıyor (`unit: 100`).    │
 * │ `forexSelling` doğrudan kullanılırsa yen 100 KAT PAHALI    │
 * │ görünür. Belge açıkça `oneUnitTry` kullanılmasını söylüyor.│
 * │                                                              │
 * │ `oneUnitTry` gelmezse satış kuru birime bölünerek aynı     │
 * │ sonuç elde ediliyor.                                         │
 * └──────────────────────────────────────────────────────────────┘
 */
export function birimTl(k: Kur): number | null {
  if (typeof k.oneUnitTry === "number" && Number.isFinite(k.oneUnitTry)) {
    return k.oneUnitTry;
  }
  const satis = k.forexSelling;
  const birim = k.unit && k.unit > 0 ? k.unit : 1;
  return typeof satis === "number" && Number.isFinite(satis)
    ? satis / birim
    : null;
}

/**
 * Kripto fiyatı için ondalık basamak sayısı.
 *
 * ⚠ MİKRO FİYATLI COİNLER.
 * Belge: PEPE ve SHIB gibi paralar 0.00000364 gibi değerler
 * alıyor; sabit iki ondalıkla gösterilirse fiyat SIFIR görünür.
 * Basamak sayısı büyüklüğe göre seçiliyor.
 */
export function kriptoBasamak(deger: number): number {
  const m = Math.abs(deger);
  if (m === 0) return 2;
  if (m >= 1000) return 0;
  if (m >= 1) return 2;
  if (m >= 0.01) return 4;
  if (m >= 0.0001) return 6;
  return 8;
}

/* ---------- geçmiş seri (mini grafik) ---------- */

export interface SeriNokta { tarih: string; deger: number }

/*
 * ┌─ MİNİ GRAFİK İÇİN GEÇMİŞ VERİ ⚠️ ─────────────────────────┐
 * │ API anlık fiyat veriyor; geçmiş yalnızca `/v1/series`     │
 * │ (TCMB EVDS) üzerinden alınabiliyor.                        │
 * │                                                              │
 * │ EVDS'te döviz ve altın serileri var, KRİPTO YOK. Bu yüzden │
 * │ kripto kartlarında grafik çizilmiyor — uydurma bir çizgi   │
 * │ göstermektense hiç göstermemek doğru.                       │
 * │                                                              │
 * │ Seri kodu bulunamazsa sessizce boş dönüyor; kart grafiksiz │
 * │ ama çalışır durumda kalıyor.                                 │
 * └──────────────────────────────────────────────────────────────┘
 */
const SERI_KOD: Record<string, string> = {
  USD: "TP.DK.USD.S.YTL",
  EUR: "TP.DK.EUR.S.YTL",
  GBP: "TP.DK.GBP.S.YTL",
  CHF: "TP.DK.CHF.S.YTL",
  JPY: "TP.DK.JPY.S.YTL",
};

/** ISO tarih, n gün önce */
function gunOnce(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export async function dovizSerisi(kod: string, gun = 30): Promise<number[]> {
  const a = tazeVeri<{ data?: TarihliNokta[] }>(await anlikSeri(kod.toUpperCase()), "seri");
  if (a?.data?.length) return seriKes(a.data, gun).map((n) => n.deger);
  if (!anahtar()) return [];
  const seri = SERI_KOD[kod.toUpperCase()];
  if (!seri) return [];

  /*
   * `frequency=1` günlük. Belge başlangıç tarihi kuralını
   * anlatıyor: istenen frekansın ilk günü verilmeli — günlük
   * seride herhangi bir gün geçerli.
   */
  const q = new URLSearchParams({
    codes: seri,
    start: gunOnce(gun),
    frequency: "1",
  });

  const d = await iste<{ data?: Record<string, unknown>[] }>(
    `/v1/series?${q}`, TAZELE.seri);
  if (!d?.data?.length) return [];

  const noktalar: number[] = [];
  for (const satir of d.data) {
    /*
     * ⚠ ALAN ADI SERİ KODUNDAN TÜRETİLİYOR.
     * EVDS yanıtında değer, kod içindeki noktalar alt çizgiye
     * çevrilmiş bir alanda geliyor. Bulunamazsa satırdaki ilk
     * sayısal değer kullanılıyor.
     */
    const anahtar = seri.replace(/\./g, "_");
    let v = satir[anahtar] ?? satir[seri];

    if (v === undefined) {
      for (const [ad, deger] of Object.entries(satir)) {
        if (ad.toLowerCase().includes("tarih") || ad.toLowerCase() === "date") continue;
        if (typeof deger === "number" || (typeof deger === "string" && deger.trim() !== "")) {
          v = deger; break;
        }
      }
    }

    const sayi = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
    if (Number.isFinite(sayi) && sayi > 0) noktalar.push(sayi);
  }

  return noktalar;
}

/* ══════════════════════════════════════════════════════════════
   iOS UYGULAMASI İÇİN EKLER (Adım 13)

   ┌─ ALTIN TÜRLERİ ⚠️ ─────────────────────────────────────────┐
   │ Anahtarın `gold` yetkisi var ama site bu ucu hiç          │
   │ kullanmıyordu. Yanıtın biçimi belgede net değil; bu yüzden │
   │ OLDUĞU GİBİ aktarılıyor (dizi ya da `data` dizisi).        │
   │ Uygulama bilinen alan adlarını sırayla deniyor; tanımazsa  │
   │ gram altından hesaplıyor ve ekranda "hesaplanan" yazıyor.  │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
export async function altinlar(): Promise<unknown[]> {
  const a = tazeVeri<{ data?: unknown[] }>((await anlikTurler()).get("altinlar"), "altinlar");
  if (a?.data?.length) return a.data;
  if (!anahtar()) return [];
  const d = await iste<unknown>("/v1/gold", TAZELE.maden);
  if (Array.isArray(d)) return d;
  if (d && typeof d === "object") {
    const ic = (d as { data?: unknown }).data;
    if (Array.isArray(ic)) return ic;
    if (ic && typeof ic === "object") return Object.values(ic as Record<string, unknown>);
  }
  return [];
}

export interface TarihliNokta { tarih: string; deger: number }

/*
 * ┌─ TARİHLİ SERİ ⚠️ ──────────────────────────────────────────┐
 * │ `dovizSerisi` yalnızca değer döndürüyor ve beş kodla       │
 * │ sınırlı. Uygulamanın grafiği ekseninde günleri gösteriyor; │
 * │ bu sürüm her TCMB kodu için EVDS serisini deniyor          │
 * │ (`TP.DK.<KOD>.S.YTL`) ve satırdaki tarihi de okuyor.        │
 * │                                                              │
 * │ ⚠ JPY gibi 100 birimle yayımlananlar: değer `birim`e       │
 * │   bölünür — uygulamadaki kurla aynı ölçek.                  │
 * │ Kod EVDS'te yoksa (404) boş dizi; uç veritabanına düşer.   │
 * └──────────────────────────────────────────────────────────────┘
 */
export async function dovizSerisiTarihli(kod: string, gun = 30, birim = 1): Promise<TarihliNokta[]> {
  const k = kod.toUpperCase();
  if (!/^[A-Z]{3}$/.test(k)) return [];
  const a = tazeVeri<{ data?: TarihliNokta[] }>(await anlikSeri(k), "seri");
  if (a?.data?.length) return seriKes(a.data, gun, birim);
  if (!anahtar()) return [];
  const seri = SERI_KOD[k] ?? `TP.DK.${k}.S.YTL`;
  const q = new URLSearchParams({ codes: seri, start: gunOnce(gun), frequency: "1" });
  const d = await iste<{ data?: Record<string, unknown>[] }>(`/v1/series?${q}`, TAZELE.seri);
  if (!d?.data?.length) return [];

  const alan = seri.replace(/\./g, "_");
  const bolen = birim > 0 ? birim : 1;
  const sonuc: TarihliNokta[] = [];
  for (const satir of d.data) {
    let tarihHam: unknown;
    for (const [ad, deger] of Object.entries(satir)) {
      const kucuk = ad.toLowerCase();
      if (kucuk.includes("tarih") || kucuk === "date") { tarihHam = deger; break; }
    }
    const tarih = isoGun(String(tarihHam ?? ""));
    const v = satir[alan] ?? satir[seri];
    const sayi = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
    if (tarih && Number.isFinite(sayi) && sayi > 0) sonuc.push({ tarih, deger: sayi / bolen });
  }
  return sonuc.sort((a, b) => a.tarih.localeCompare(b.tarih));
}

/** "10-11-2026" · "2026-11-10" · "2026-11-10T00:00:00" → "2026-11-10" */
function isoGun(ham: string): string | null {
  const t = ham.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{2})[-./](\d{2})[-./](\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}
