import "server-only";
import type { Quote, TickerSymbol } from "@/lib/types";
import {
  piyasaHepsi, piyasaHazir, birimTl, dovizSerisi, mcTeklifler,
  type Kur, type Maden, type Kripto, type McTeklif,
} from "./client";
import { hizmetYok } from "@/lib/tanilama";
import { cozumle, pariteDegeri, seciliSeriKodu } from "./sembol";
import { birKez } from "@/lib/gunluk";

/*
 * ══════════════════════════════════════════════════════════════
 *  ŞERİT VE WIDGET İÇİN FİYAT LİSTESİ
 *
 *  ┌─ ARAYÜZ AYNI KALIYOR ⚠️ ───────────────────────────────────┐
 *  │ Eski `fetchQuotes` Yahoo Finance'ten çekiyordu ve lisans   │
 *  │ açısından sorunluydu. Yeni kaynak Piyasa API.              │
 *  │                                                              │
 *  │ Dönüş tipi (`Quote`) DEĞİŞMEDİ: şerit, widget ve piyasa   │
 *  │ sayfası olduğu gibi çalışmaya devam ediyor. Değişen        │
 *  │ yalnızca verinin nereden geldiği.                           │
 *  └──────────────────────────────────────────────────────────────┘
 *
 *  ⚠ TEK İSTEK.
 *  `/v1/markets` döviz, maden ve kriptoyu birlikte veriyor.
 *  Sembol başına ayrı istek atmak hız sınırını gereksiz yere
 *  zorlardı.
 * ══════════════════════════════════════════════════════════════
 */

/**
 * Panelden gelen anahtarı API kodlarına eşliyor.
 *
 * ┌─ PANELDEKİ ANAHTARLAR YAHOO BİÇİMİNDE ⚠️ ──────────────────┐
 * │ Sembol listesi eski kaynağa göre kaydedilmiş:              │
 * │   USDTRY=X · EURTRY=X · BTC-USD · GC=F · XU100 · BZ=F      │
 * │                                                              │
 * │ İlk eşleştirici yalnızca sade kodları (USD, BTC) tanıyordu.│
 * │ Sonuç: şeritte ve widget'ta yalnızca birkaç değer          │
 * │ görünüyordu, gram altın da bozuktu.                         │
 * │                                                              │
 * │ Artık Yahoo biçimleri de çözülüyor. Panelde hiçbir şey     │
 * │ değiştirmen gerekmiyor.                                      │
 * │                                                              │
 * │ ⚠ BIST ENDEKSLERİ (XU100) BU API'DE YOK.                   │
 * │ Kaynak TCMB, Borsa İstanbul kıymetli madenler ve kripto.   │
 * │ Endeks isteyen sembol sessizce atlanıyor — uydurma değer   │
 * │ göstermektense göstermemek doğru.                           │
 * └──────────────────────────────────────────────────────────────┘
 */
/* 31: çözüm kuralları sembol.ts'de (sınanabilir; panel aynı kuralları kullanır) */

/** 78: seçilen değer kendi serisiyle (MC öneki) ve birimiyle — grafik ve uygulama bunları okur */
function mcTeklif(s: TickerSymbol, f: McTeklif): Quote {
  return {
    key: s.key, label: s.label, value: f.price, changePercent: f.changePercent ?? 0, kod: seciliSeriKodu(f.symbol),
    ...(f.birim ? { currency: f.birim } : {}), ...(f.sinif ? { sinif: f.sinif } : {}), sembol: f.symbol,
  };
}

export async function piyasaQuotes(
  symbols: TickerSymbol[],
  secenek?: {
    /*
     * Mini grafik (sparkline) verisi çekilsin mi.
     *
     * ⚠ HER DÖVİZ SEMBOLÜ İÇİN AYRI İSTEK.
     * Grafiği çizmeyen yerler (ana sayfadaki tek satırlık
     * piyasa kartı) bunu kapatıyor; boşuna istek atılmıyor.
     */
    grafik?: boolean;
  },
): Promise<Quote[]> {
  /*
   * ┌─ SESSİZCE BOŞ DÖNÜYORDU ⚠️ ────────────────────────────────┐
   * │ Bu üç `return []` ana sayfadaki piyasa kartını yok       │
   * │ ediyor ama günlüğe hiçbir şey yazmıyordu. Kart kayboluyor│
   * │ ve sebebi hiçbir yerde görünmüyordu.                      │
   * │                                                              │
   * │ Üç sebep çok farklı çözüm istiyor; artık hangisi olduğu  │
   * │ günlükte yazıyor.                                           │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (!piyasaHazir()) {
    hizmetYok("Piyasa", "piyasa API anahtarı yok",
      "panelde Servisler › Piyasa'da bir sağlayıcı açın");
    return [];
  }

  if (symbols.length === 0) {
    /*
     * ⚠ KOLAY GÖZDEN KAÇAN BAĞ.
     * Semboller panelde "Piyasa şeridi" ayarında tutuluyor.
     * Liste boşaltılınca yalnızca üstteki kayan şerit değil,
     * ana sayfadaki piyasa KARTI da kayboluyor — ikisi aynı
     * listeden besleniyor.
     */
    hizmetYok("Piyasa", "sembol listesi boş",
      "Panel → Ayarlar → Piyasa şeridi'nden en az bir sembol ekle");
    return [];
  }

  /* 36: MarketCore'dan seçilenler kendi fiyat görüntüsünden (sıra panelde seçildiği gibi) */
  const mc = symbols.some((s) => s.source === "marketcore") ? await mcTeklifler() : null;
  const mcFiyat = new Map((mc?.data ?? []).map((x) => [x.symbol, x]));

  const hepsi = await piyasaHepsi();
  if (!hepsi && symbols.every((s) => s.source === "marketcore")) {
    return symbols.flatMap((s) => {
      const f = mcFiyat.get(s.key.toUpperCase());
      return f ? [mcTeklif(s, f)] : [];
    });
  }
  if (!hepsi) {
    hizmetYok("Piyasa", "sağlayıcıdan veri gelmedi",
      "yukarıdaki [PIYASA] satırları sebebi söylüyor");
    return [];
  }

  const kurlar = new Map<string, Kur>();
  for (const k of hepsi.currencies?.data ?? []) {
    if (k?.code) kurlar.set(k.code.toUpperCase(), k);
  }

  const madenler = new Map<string, Maden>();
  for (const m of hepsi.metals?.data ?? []) {
    if (m?.id) madenler.set(m.id.toLowerCase(), m);
  }

  const kriptolar = new Map<string, Kripto>();
  for (const c of hepsi.crypto?.data ?? []) {
    if (c?.symbol) kriptolar.set(c.symbol.toUpperCase(), c);
  }

  const cikti: Quote[] = [];

  /*
   * ⚠ GRAFİK VERİSİ PARALEL ÇEKİLİYOR.
   * Döviz kartlarında mini grafik vardı ve kaldırılınca
   * eksik görünüyordu. Geçmiş yalnızca EVDS'te var; istekler
   * sırayla atılsa şerit yavaşlardı.
   */
  const grafikGereken = (secenek?.grafik === false ? [] : symbols.filter((s) => s.source !== "marketcore"))
    .map((s) => cozumle(s.key))
    .filter((c): c is { tur: "doviz"; kod: string } => c.tur === "doviz")
    .map((c) => c.kod);

  const grafikler = new Map<string, number[]>();
  await Promise.all(
    [...new Set(grafikGereken)].map(async (kod) => {
      const seri = await dovizSerisi(kod).catch(() => []);
      if (seri.length > 1) grafikler.set(kod, seri);
    }),
  );

  const atlanan: string[] = [];

  for (const s of symbols) {
    if (s.source === "marketcore") {
      const f = mcFiyat.get(s.key.toUpperCase());
      if (f) cikti.push(mcTeklif(s, f));
      else atlanan.push(s.key);
      continue;
    }
    const cz = cozumle(s.key);
    const { tur, kod } = cz;

    if (tur === "yok") {
      atlanan.push(s.key);
      continue;
    }

    if (cz.tur === "parite") {
      /* 31: yurt dışı parite (EUR/USD …) iki TCMB kurunun oranından; TRY'nin karşılığı 1 */
      const tl = (kd: string): { tl: number; pct: number } | null => {
        if (kd === "TRY") return { tl: 1, pct: 0 };
        const k = kurlar.get(kd);
        const d = k ? birimTl(k) : null;
        return k && d !== null ? { tl: d, pct: k.change?.pct ?? 0 } : null;
      };
      const a = tl(cz.kod), b = tl(cz.karsi);
      const p = a && b ? pariteDegeri(a, b) : null;
      if (p) {
        cikti.push({ key: s.key, label: s.label, value: p.deger, changePercent: p.pct, currency: cz.karsi, kod: cz.kod + cz.karsi });
      } else {
        atlanan.push(s.key);
      }
      continue;
    }

    if (tur === "doviz") {
      const k = kurlar.get(kod);
      /*
       * ⚠ `birimTl` ŞART.
       * TCMB yeni 100 birim üzerinden yayınlıyor; ham satış
       * kuru kullanılsaydı yen 100 kat pahalı görünürdü.
       */
      const deger = k ? birimTl(k) : null;
      if (k && deger !== null) {
        cikti.push({
          key: s.key, label: s.label, value: deger,
          changePercent: k.change?.pct ?? 0,
          currency: "TRY",
          spark: grafikler.get(kod),
          kod,
        });
      }
      continue;
    }

    if (tur === "maden") {
      const m = madenler.get(kod);
      /*
       * ⚠ FİYAT `spot`TAN OKUNUYOR, `closing`DEN DEĞİL.
       * Belge: TL/gram serisi seyrek işlem görüyor ve günlerce
       * eski kalabiliyor; `spot` hepsini aynı tarihe hizalıyor.
       */
      const gram = m?.spot?.tryPerGram;
      if (m && !m.noData && typeof gram === "number") {
        cikti.push({
          key: s.key, label: s.label, value: gram,
          changePercent: m.spot?.changePct ?? 0,
          currency: "TRY",
          kod,
        });
      }
      continue;
    }

    const c = kriptolar.get(kod);
    const tl = c?.try;
    if (c && typeof tl === "number") {
      cikti.push({
        key: s.key, label: s.label, value: tl,
        changePercent: c.changePct24h ?? 0,
        currency: "TRY",
        kod,
      });
    }
  }

  if (atlanan.length) {
    /*
     * Hangi sembollerin karşılığı olmadığı günlüğe yazılıyor:
     * yönetici panelden listeyi güncellemek isteyebilir.
     */
    /*
     * ⚠ BU BİR YAPILANDIRMA TESPİTİ, HATA DEĞİL.
     * Sembol listesi sabit; kaynakta karşılığı olmayanlar her
     * istekte aynı. Bir kez söylenmesi yeterli.
     */
    birKez(
      "piyasa:karsiligi-yok",
      `[PIYASA] bu kaynakta karşılığı yok: ${atlanan.join(", ")}`,
    );
  }

  return cikti;
}
