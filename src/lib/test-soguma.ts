/**
 * Dış servis soğuması (65): başarısız servis bir süre hiç istenmiyor; süre ardışık hatada katlanıyor,
 * Retry-After'a uyuluyor, başarıda sıfırlanıyor. Wikimedia çekiminde çizim içinde uyku yok.
 *   npx tsx src/lib/test-soguma.ts
 */
import { soguyor, basarisiz, basarili, retryAfterMs, sogumaSifirla, SOGUMA_TABAN_MS, SOGUMA_TAVAN_MS } from "./soguma";
import { wikiFetch, WikiError } from "./wiki/http";

let gecti = 0;
let kaldi = 0;
function esit(ad: string, gelen: unknown, beklenen: unknown) {
  if (JSON.stringify(gelen) === JSON.stringify(beklenen)) { gecti++; console.log(`  ok   ${ad}`); }
  else { kaldi++; console.log(`  FAIL ${ad} — ${JSON.stringify(gelen)} ≠ ${JSON.stringify(beklenen)}`); }
}

const T0 = 1_000_000;
esit("başta soğuma yok", soguyor("a", T0), false);
esit("ilk hata: 30 sn", basarisiz("a", 0, T0), SOGUMA_TABAN_MS);
esit("soğumada", soguyor("a", T0 + 29_999), true);
esit("süre dolunca açık", soguyor("a", T0 + 30_000), false);
esit("ardışık hata: 60 sn", basarisiz("a", 0, T0 + 30_000), 60_000);
esit("ardışık hata: 120 sn", basarisiz("a", 0, T0 + 90_000), 120_000);
esit("ardışık hata: 240 sn", basarisiz("a", 0, T0 + 210_000), 240_000);
esit("tavan: 5 dk", basarisiz("a", 0, T0 + 450_000), SOGUMA_TAVAN_MS);
esit("tavan aşılmaz", basarisiz("a", 0, T0 + 750_000), SOGUMA_TAVAN_MS);
basarili("a");
esit("başarı sıfırlar", soguyor("a", T0 + 750_001), false);
esit("başarıdan sonra yine 30 sn", basarisiz("a", 0, T0 + 800_000), SOGUMA_TABAN_MS);
esit("servisler ayrı", soguyor("b", T0 + 800_000), false);
esit("Retry-After daha uzunsa o", basarisiz("c", 90_000, T0), 90_000);
esit("Retry-After daha kısaysa katlanan", basarisiz("d", 5_000, T0), SOGUMA_TABAN_MS);
esit("Retry-After da tavanı aşamaz", basarisiz("e", 3_600_000, T0), SOGUMA_TAVAN_MS);
esit("Retry-After saniye", retryAfterMs("120"), 120_000);
esit("Retry-After sıfır", retryAfterMs("0"), 0);
esit("Retry-After eksi", retryAfterMs("-5"), 0);
esit("Retry-After bozuk", retryAfterMs("yarın"), 0);
esit("Retry-After yok", retryAfterMs(null), 0);
esit("Retry-After HTTP tarihi (ileri)", retryAfterMs(new Date(T0 + 45_000).toUTCString(), T0), 45_000);
esit("Retry-After HTTP tarihi (geçmiş)", retryAfterMs(new Date(T0 - 45_000).toUTCString(), T0), 0);
sogumaSifirla();
for (let i = 0; i < 200; i++) basarisiz(`sabit-olmayan-${i}`, 0, T0);
esit("harita sınırı: dolu ve hepsi soğumada → yeni anahtar eklenmez", basarisiz("fazla", 0, T0), 0);
esit("süresi dolanlar atılınca yer açılır", basarisiz("fazla", 0, T0 + SOGUMA_TABAN_MS), SOGUMA_TABAN_MS);
sogumaSifirla();

/* ── Wikimedia çekimi: sahte fetch ile istek sayısı ve süre ── */
const asil = globalThis.fetch;
let istek = 0;
function sahte(yanit: () => Response | Promise<Response>) {
  istek = 0;
  globalThis.fetch = (async () => { istek++; return yanit(); }) as typeof fetch;
}
async function hata(f: () => Promise<unknown>): Promise<string> {
  try { await f(); return "yok"; } catch (e) { return e instanceof WikiError ? e.kind : String(e); }
}

(async () => {
  const U = "https://tr.wikipedia.org/api/rest_v1/feed/onthisday/all/12/24";

  sahte(() => { throw new TypeError("fetch failed"); });
  esit("ağ hatası: ağ türü", await hata(() => wikiFetch(U, { revalidate: 60 })), "network");
  esit("ağ hatası: iki deneme", istek, 2);
  istek = 0;
  let t = Date.now();
  esit("soğumada: yine ağ türü", await hata(() => wikiFetch(U, { revalidate: 60 })), "network");
  esit("soğumada: hiç istek yok", istek, 0);
  esit("soğumada: beklemeden döner", Date.now() - t < 50, true);

  sogumaSifirla();
  sahte(() => new Response("{}", { status: 429, headers: { "retry-after": "120" } }));
  t = Date.now();
  esit("429: hız sınırı türü", await hata(() => wikiFetch(U, { revalidate: 60 })), "ratelimit");
  esit("429: tek deneme", istek, 1);
  esit("429: çizimin içinde uyumaz (Retry-After 120 sn)", Date.now() - t < 200, true);
  istek = 0;
  esit("429 sonrası soğumada: istek yok", (await hata(() => wikiFetch(U, { revalidate: 60 }))) === "network" && istek === 0, true);

  sogumaSifirla();
  sahte(() => new Response("{}", { status: 404 }));
  esit("404: veri yok türü", await hata(() => wikiFetch(U, { revalidate: 60 })), "notfound");
  sahte(() => new Response(JSON.stringify({ selected: [] }), { status: 200, headers: { "content-type": "application/json" } }));
  esit("404 soğuma başlatmaz: sonraki çağrı istek atar ve veriyi alır", JSON.stringify(await wikiFetch(U, { revalidate: 60 })) + "|" + istek, '{"selected":[]}|1');

  sogumaSifirla();
  let n = 0;
  sahte(() => (++n === 1 ? new Response("x", { status: 503 }) : new Response(JSON.stringify({ ok: 1 }), { status: 200 })));
  esit("5xx bir kez yeniden denenir, ikinci deneme başarılı", JSON.stringify(await wikiFetch(U, { revalidate: 60 })) + "|" + istek, '{"ok":1}|2');
  sahte(() => new Response(JSON.stringify({ ok: 2 }), { status: 200 }));
  esit("başarıdan sonra soğuma yok", JSON.stringify(await wikiFetch(U, { revalidate: 60 })) + "|" + istek, '{"ok":2}|1');

  globalThis.fetch = asil;
  console.log(`\n  SOĞUMA SINAVI: ${gecti}/${gecti + kaldi}`);
  if (kaldi) process.exit(1);
})();
