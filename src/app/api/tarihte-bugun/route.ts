import { NextResponse, type NextRequest } from "next/server";
import { tarihteBugun, stripHtml, type OlayKaydi, type WikiSayfa } from "@/lib/wiki/onthisday";
import { dayMonthNow, vikiDili, WIKI_LANG } from "@/lib/wiki/config";
import { getSiteSettings } from "@/lib/settings";
import { hizmetAyarOku, vikiListeleri, type OlayTuru } from "@/lib/hizmet-ayar";
import { asiriIstekYaniti, hizSiniri, istekKimligi } from "@/lib/rate-limit";

/**
 * GET /api/tarihte-bugun?dil=tr&kapsam=kart|tumu — 69
 *
 * Mobil uygulamanın "Tarihte bugün" kaynağı: sitedeki widget ve hizmet sayfasıyla AYNI veri ve AYNI panel ayarı
 * (Servisler › Tarihte bugün: içerik türleri ve kayıt sayısı). Uygulama Vikipedi'ye doğrudan gitmiyor; besleme
 * sunucuda önbellekte (saatlik), gün İstanbul gününe göre.
 *
 *   kapsam=kart  → `kart`: ana sayfa kartının olayları (önce Vikipedi'nin seçtikleri, yoksa paneldeki listeler;
 *                  paneldeki kayıt sayısı kadar).
 *   kapsam=tumu  → `gruplar`: panelde açık türler (olaylar · doğumlar · ölümler), her biri en çok 30 kayıt.
 *
 * Panelde hizmet kapalıysa 404 `kapali`; veri alınamadıysa 502.
 */

interface Sayfa {
  baslik: string;
  aciklama: string | null;
  ozet: string | null;
  kucuk: string | null;
  buyuk: string | null;
  buyukGenislik: number | null;
  adres: string | null;
}

interface Olay { yil: number; metin: string; sayfalar: Sayfa[] }

function sayfaCevir(p: WikiSayfa): Sayfa {
  return {
    baslik: (p.normalizedtitle ?? p.title).replace(/_/g, " ").trim(),
    aciklama: p.description?.trim() || null,
    ozet: p.extract?.trim() || null,
    kucuk: p.thumbnail?.source ?? null,
    buyuk: p.originalimage?.source ?? null,
    buyukGenislik: typeof p.originalimage?.width === "number" ? p.originalimage.width : null,
    adres: p.content_urls?.desktop?.page ?? null,
  };
}

function olayCevir(o: OlayKaydi): Olay | null {
  const metin = stripHtml(o.text);
  if (!metin || typeof o.year !== "number") return null;
  return { yil: o.year, metin, sayfalar: (o.pages ?? []).map(sayfaCevir).filter((s) => s.baslik) };
}

const liste = (l: OlayKaydi[]) => l.map(olayCevir).filter((x): x is Olay => x !== null);

export async function GET(req: NextRequest) {
  const bekle = hizSiniri("hizmet-tarih", istekKimligi(req), 240, 60_000);
  if (bekle !== null) return asiriIstekYaniti(bekle);

  const ayarlar = await getSiteSettings().catch(() => null);
  if (ayarlar && ayarlar.onthisday_enabled === false) {
    return NextResponse.json({ error: "kapali" }, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  }
  const ayar = hizmetAyarOku(ayarlar?.hizmet_ayar).onthisday;

  const sp = req.nextUrl.searchParams;
  const dil = vikiDili(sp.get("dil") ?? WIKI_LANG);
  const kapsam = sp.get("kapsam") === "tumu" ? "tumu" : "kart";
  const { month, day, isoDate } = dayMonthNow();

  const oku = (listeler: readonly string[], limit: number) =>
    tarihteBugun({ month, day, lang: dil, limit, listeler })
      .catch(() => ({ olaylar: [] as OlayKaydi[], lang: dil, bozuk: true }));

  const basliklar = { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" };

  if (kapsam === "kart") {
    /* sitedeki widget: Vikipedi'nin seçtiği yıl dönümleri önce; o gün yoksa paneldeki listeler */
    const listeler = vikiListeleri(ayar.turler);
    const secilmis = listeler.includes("selected") ? await oku(["selected"], ayar.adet) : null;
    const sonuc = secilmis && secilmis.olaylar.length ? secilmis : await oku(listeler, ayar.adet);
    if (sonuc.bozuk && !sonuc.olaylar.length) {
      return NextResponse.json({ error: "alinamadi" }, { status: 502 });
    }
    return NextResponse.json({ tarih: isoDate, dil: sonuc.lang, kart: liste(sonuc.olaylar), adet: ayar.adet }, { headers: basliklar });
  }

  /* hizmet sayfası: panelde açık türler ayrı gruplarda (aynı besleme, sunucu önbelleğinden) */
  const TUR_LISTESI: Record<OlayTuru, string[]> = { olaylar: ["selected", "events"], dogumlar: ["births"], olumler: ["deaths"] };
  const sonuclar = await Promise.all(ayar.turler.map((t) => oku(TUR_LISTESI[t], 30).then((r) => [t, r] as const)));
  if (sonuclar.length && sonuclar.every(([, r]) => r.bozuk && !r.olaylar.length)) {
    return NextResponse.json({ error: "alinamadi" }, { status: 502 });
  }
  const gruplar: Partial<Record<OlayTuru, Olay[]>> = {};
  let kod = dil;
  for (const [t, r] of sonuclar) {
    gruplar[t] = liste(r.olaylar);
    if (r.olaylar.length) kod = r.lang;
  }
  return NextResponse.json({ tarih: isoDate, dil: kod, turler: ayar.turler, gruplar }, { headers: basliklar });
}
