/**
 * İSTEK GÖVDESİ — BOYUT SINIRLI (32 · G-10)
 *
 * `req.json()` gövdenin tamamını belleğe alıyordu: sınırsız bir gövde (ya da başlıksız, parça parça akan
 * bir gövde) süreci yorabilirdi. Bu okuyucu `content-length` beyanını ve OKUNAN baytı birlikte sayar; sınır
 * aşılınca akışı keser ve `req.json()` gibi hata fırlatır (rotaların mevcut `.catch` / `try` yolları aynen
 * çalışır: bozuk gövde ile aşırı gövde aynı yanıtı alır — 400). Öntanım 64 KB; sitenin en büyük JSON gövdesi
 * (yorum: 2000 karakter) bunun çok altında.
 */
export const GOVDE_SINIRI = 64 * 1024;

export class GovdeHatasi extends Error {
  constructor(readonly neden: "buyuk" | "bozuk") {
    super(neden === "buyuk" ? "Gövde çok büyük" : "Gövde okunamadı");
  }
}

/** Gövdeyi en çok `sinir` bayt okur; aşarsa ya da JSON değilse GovdeHatasi fırlatır. */
export async function govdeMetni(req: Request, sinir = GOVDE_SINIRI): Promise<string> {
  const beyan = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(beyan) && beyan > sinir) throw new GovdeHatasi("buyuk");
  if (!req.body) return "";
  const okuyucu = req.body.getReader();
  const parcalar: Uint8Array[] = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    toplam += value.byteLength;
    if (toplam > sinir) {
      await okuyucu.cancel().catch(() => undefined);
      throw new GovdeHatasi("buyuk");
    }
    parcalar.push(value);
  }
  const hepsi = new Uint8Array(toplam);
  let i = 0;
  for (const p of parcalar) { hepsi.set(p, i); i += p.byteLength; }
  return new TextDecoder().decode(hepsi);
}

/** `req.json()` yerine: aynı davranış (bozuk gövdede hata), boyut sınırıyla. */
export async function jsonGovde<T = unknown>(req: Request, sinir = GOVDE_SINIRI): Promise<T> {
  const metin = await govdeMetni(req, sinir);
  try {
    return JSON.parse(metin) as T;
  } catch {
    throw new GovdeHatasi("bozuk");
  }
}
