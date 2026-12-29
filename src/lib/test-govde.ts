/**
 * İstek gövdesi sınırı (32 · G-10): beyan edilen ve akan bayt ayrı ayrı sayılır; bozuk ve aşırı gövde hata verir.
 *   npx tsx src/lib/test-govde.ts
 */
import { GOVDE_SINIRI, GovdeHatasi, govdeMetni, jsonGovde } from "./govde";

let gecti = 0;
let kaldi = 0;
function dogru(ad: string, kosul: boolean, ek = "") {
  if (kosul) { gecti++; console.log(`  ok   ${ad}`); }
  else { kaldi++; console.log(`  FAIL ${ad}${ek ? ` — ${ek}` : ""}`); }
}

/** content-length başlığı olmadan parça parça akan gövde */
function akanIstek(parcalar: Uint8Array[]): Request {
  const akis = new ReadableStream<Uint8Array>({
    start(c) { for (const p of parcalar) c.enqueue(p); c.close(); },
  });
  return new Request("http://yerel/api", { method: "POST", body: akis, duplex: "half" } as RequestInit);
}

async function hataNedeni(is: Promise<unknown>): Promise<string> {
  try { await is; return "yok"; } catch (e) { return e instanceof GovdeHatasi ? e.neden : `baska: ${String(e)}`; }
}

async function main() {
  const kucuk = new Request("http://yerel/api", { method: "POST", body: JSON.stringify({ a: 1, b: "ç" }) });
  const g = await jsonGovde<{ a: number; b: string }>(kucuk);
  dogru("küçük gövde okunur (UTF-8)", g.a === 1 && g.b === "ç");

  const beyanli = new Request("http://yerel/api", { method: "POST", body: "x", headers: { "content-length": String(GOVDE_SINIRI + 1) } });
  dogru("beyan sınırı aşarsa okumadan reddedilir", (await hataNedeni(govdeMetni(beyanli))) === "buyuk");

  const parca = new Uint8Array(16 * 1024).fill(0x61);
  dogru("başlıksız akan gövde sınırda kesilir", (await hataNedeni(govdeMetni(akanIstek([parca, parca, parca, parca, parca])))) === "buyuk");
  dogru("başlıksız akan gövde sınırın altında okunur", (await govdeMetni(akanIstek([parca, parca]))).length === 32 * 1024);
  dogru("özel sınır uygulanır", (await hataNedeni(govdeMetni(akanIstek([parca]), 1024))) === "buyuk");

  dogru("bozuk JSON → bozuk", (await hataNedeni(jsonGovde(new Request("http://yerel/api", { method: "POST", body: "{a" })))) === "bozuk");
  dogru("boş gövde → bozuk (req.json() gibi)", (await hataNedeni(jsonGovde(new Request("http://yerel/api", { method: "POST" })))) === "bozuk");
  const yakalanan = await jsonGovde(new Request("http://yerel/api", { method: "POST", body: "{a" })).catch(() => null);
  dogru(".catch(() => null) kalıbı aynen çalışır", yakalanan === null);

  console.log(`\nGEÇTİ: ${gecti}  KALDI: ${kaldi}`);
  if (kaldi) process.exit(1);
}
void main();
