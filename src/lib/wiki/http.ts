import { USER_AGENT, FETCH_TIMEOUT_MS } from "./config";
import { soguyor, basarisiz, basarili, retryAfterMs } from "../soguma";

/*
 * ══════════════════════════════════════════════════════════════
 *  WIKIMEDIA HTTP KATMANI
 *
 *  Zaman aşımı, yeniden deneme ve hata sınıflandırma burada.
 *  Çağıran taraf yalnızca "veri" ya da "boş" görüyor.
 * ══════════════════════════════════════════════════════════════
 */

export type WikiHataTuru =
  | "notfound"      // o güne kayıt yok
  | "unsupported"   // dil desteklenmiyor (501)
  | "ratelimit"     // 429
  | "server"        // 5xx ya da bozuk gövde
  | "network";      // bağlantı kurulamadı / zaman aşımı

export class WikiError extends Error {
  constructor(public status: number, public kind: WikiHataTuru) {
    super(`WikiError ${status} (${kind})`);
    this.name = "WikiError";
  }
}

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 65: soğuma anahtarı — bkz. lib/soguma.ts */
const SERVIS = "wikimedia";

export async function wikiFetch(
  url: string,
  /* Varsayılan tek deneme — bütçe için, bkz. FETCH_TIMEOUT_MS */
  { revalidate, retries = 1 }: { revalidate: number; retries?: number },
): Promise<unknown> {
  /*
   * 65: Wikimedia az önce yanıt vermediyse bir süre hiç denenmiyor (soğuma).
   * Önceden her sayfa çizimi iki deneme ve bekleme yapıyordu — bkz. lib/soguma.ts.
   */
  if (soguyor(SERVIS)) throw new WikiError(0, "network");

  let sonHata: unknown;

  for (let deneme = 0; deneme <= retries; deneme++) {
    try {
      const res = await fetch(url, {
        next: { revalidate },
        /*
         * ⚠ ZAMAN AŞIMI ŞART.
         * Wikimedia yavaşladığında istek süresiz asılı kalıyor
         * ve sayfa hiç açılmıyordu.
         */
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          accept: "application/json",
          "user-agent": USER_AGENT,
          "api-user-agent": USER_AGENT,
        },
      });

      if (res.ok) {
        let govde: unknown;
        try {
          govde = await res.json();
        } catch {
          /* Gövde bozuksa sunucu hatası sayılıyor — yeniden denenebilir */
          throw new WikiError(200, "server");
        }
        basarili(SERVIS);
        return govde;
      }

      /*
       * ⚠ BU İKİSİ YENİDEN DENENMİYOR.
       * 404 "o güne veri yok", 501 "bu dil desteklenmiyor"
       * demek; tekrar istemek sonucu değiştirmez, yalnızca
       * Wikimedia'yı gereksiz yorar.
       */
      if (res.status === 404 || res.status === 501) {
        /* Servis ayakta; yalnız o güne ya da dile veri yok */
        basarili(SERVIS);
        throw new WikiError(res.status, res.status === 404 ? "notfound" : "unsupported");
      }

      if (res.status === 429) {
        /*
         * 65: ÇİZİMİN İÇİNDE UYUNMUYOR.
         * Retry-After kadar beklemek sayfayı da o kadar bekletiyordu.
         * Sunucunun istediği süre artık soğuma: o süre boyunca hiç
         * istek atılmıyor, kart boş kalıyor; yeniden denenmiyor.
         */
        basarisiz(SERVIS, retryAfterMs(res.headers.get("retry-after")));
        throw new WikiError(429, "ratelimit");
      }

      /* 5xx ve beklenmeyen durumlar: aşağıda bekleyip bir kez daha (300 · 600 ms) */
      throw new WikiError(res.status, "server");
    } catch (e) {
      if (e instanceof WikiError
          && (e.kind === "notfound" || e.kind === "unsupported" || e.kind === "ratelimit")) {
        throw e;
      }
      sonHata = e instanceof WikiError ? e : new WikiError(0, "network");
      if (deneme < retries) await bekle(300 * 2 ** deneme);
    }
  }

  basarisiz(SERVIS);
  throw sonHata ?? new WikiError(0, "network");
}
