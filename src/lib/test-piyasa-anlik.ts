/**
 * Piyasa anlık görüntü sınavı (yama 278).
 *
 *   npx tsx src/lib/test-piyasa-anlik.ts
 */
import { anlikAyar, anlikOku, kodlaSuz, seriKes, tazeVeri, EN_ESKI_SN } from "./piyasa/anlik";

let pass = 0, fail = 0;
function check(ad: string, kosul: boolean, ayrinti?: unknown) {
  if (kosul) { pass++; console.log(`  ok   ${ad}`); }
  else { fail++; console.log(`  FAIL ${ad}`, ayrinti ?? ""); }
}

async function main() {
  console.log("\n=== PİYASA ANLIK ===");
  check("ayar: adres + anon", anlikAyar({ NEXT_PUBLIC_SUPABASE_URL: "https://base.ornek.cloud/", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" })?.url === "https://base.ornek.cloud");
  check("ayar: eksikse kapalı", anlikAyar({ NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "x" }) === null);

  const simdi = Date.parse("2026-11-29T12:00:00Z");
  const satirlar = [
    { tur: "kurlar", veri: { date: "2026-11-29", data: [{ code: "USD" }, { code: "EUR" }] }, saglayici: "piyasalar", alindi: "2026-11-29T11:55:00Z" },
    { tur: "kripto", veri: { data: [{ symbol: "BTC" }] }, saglayici: "marketcore", alindi: "2026-11-29T10:00:00Z" },
  ];
  let istek = "";
  let basliklar: Record<string, string> = {};
  let nextAyari: unknown = null;
  const sahte = async (u: string, i: RequestInit & { next?: unknown }) => {
    istek = u;
    basliklar = i.headers as Record<string, string>;
    nextAyari = i.next;
    return new Response(JSON.stringify(satirlar), { status: 200, headers: { "content-type": "application/json" } });
  };
  const ayar = { url: "https://base.ornek.cloud", anahtar: "anon-anahtar" };
  const h = await anlikOku("tur=in.(kurlar,madenler,kripto,altinlar)", 30, ayar, sahte);
  check("tek istek, PostgREST süzgeci", istek === "https://base.ornek.cloud/rest/v1/piyasa_anlik?select=tur,veri,saglayici,alindi&tur=in.(kurlar,madenler,kripto,altinlar)", istek);
  check("anon başlıkları (sır yok)", basliklar.apikey === "anon-anahtar" && basliklar.Authorization === "Bearer anon-anahtar");
  check("Next önbelleği 30 sn + etiket", JSON.stringify(nextAyari) === JSON.stringify({ revalidate: 30, tags: ["piyasa-anlik"] }));
  check("satırlar haritada", h.size === 2 && h.get("kurlar")?.saglayici === "piyasalar");

  check("taze kur kullanılıyor", tazeVeri<{ data: unknown[] }>(h.get("kurlar"), "kurlar", simdi)?.data.length === 2);
  check("2 saatlik kripto eski sayılıyor (30 dk sınırı)", tazeVeri(h.get("kripto"), "kripto", simdi) === null);
  check("olmayan tür null", tazeVeri(h.get("madenler"), "madenler", simdi) === null);
  check("geleceğe ait damga reddediliyor", tazeVeri({ tur: "kurlar", veri: {}, saglayici: "x", alindi: "2026-11-29T13:00:00Z" }, "kurlar", simdi) === null);
  check("sınırlar belgedekiyle", EN_ESKI_SN.kurlar === 21600 && EN_ESKI_SN.kripto === 1800);

  const hataVeren = async () => new Response("{}", { status: 404 });
  check("tablo yok (eski veritabanı) → boş", (await anlikOku("x", 30, ayar, hataVeren)).size === 0);
  const atan = async () => { throw new Error("ağ"); };
  check("ağ hatası → boş (eski yola düşer)", (await anlikOku("x", 30, ayar, atan)).size === 0);
  check("ayar yoksa istek yok", (await anlikOku("x", 30, null, sahte)).size === 0);

  const seri = [
    { tarih: "2026-10-01", deger: 40 }, { tarih: "2026-11-20", deger: 41 },
    { tarih: "2026-11-28", deger: 42 }, { tarih: "2026-11-27", deger: 0 },
  ];
  const k = seriKes(seri, 30, 1, simdi);
  check("seri: son 30 gün, sıfır atıldı, sıralı", k.length === 2 && k[0].tarih === "2026-11-20" && k[1].deger === 42, k);
  check("seri: birim bölüyor (JPY 100)", seriKes(seri, 30, 100, simdi)[1].deger === 0.42);
  check("kod süzgeci büyük/küçük harf", kodlaSuz([{ code: "USD" }, { code: "EUR" }], (x) => x.code, ["usd"]).length === 1);
  check("kod yoksa hepsi", kodlaSuz([{ code: "USD" }, { code: "EUR" }], (x) => x.code).length === 2);

  console.log(`\n  PİYASA ANLIK SINAVI: ${pass}/${pass + fail}`);
  if (fail > 0) process.exit(1);
}

void main();
