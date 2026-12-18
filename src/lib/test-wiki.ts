/* "Tarihte bugün" adresi (30l): api.wikimedia.org kapanırken vikinin kendi REST ucuna geçildi. */
import { FEED_URL } from "./wiki/config";

let ok = 0, top = 0;
function dogru(ad: string, k: boolean, a?: unknown) {
  top++; if (k) ok++; else console.error("  HATA", ad, a ?? "");
}
delete process.env.WIKI_FEED_BASE;
delete process.env.WIKI_REST_BASE;
dogru("öntanım: vikinin REST ucu", FEED_URL("tr", "all", "03", "07") === "https://tr.wikipedia.org/api/rest_v1/feed/onthisday/all/03/07", FEED_URL("tr", "all", "03", "07"));
dogru("api.wikimedia.org kullanılmıyor", !FEED_URL("en", "selected", "12", "31").includes("api.wikimedia.org"));
process.env.WIKI_FEED_BASE = "https://ornek.vekil/feed/v1/wikipedia/";
dogru("eski düzen yalnız açıkça verilirse", FEED_URL("tr", "events", "01", "02") === "https://ornek.vekil/feed/v1/wikipedia/tr/onthisday/events/01/02", FEED_URL("tr", "events", "01", "02"));
delete process.env.WIKI_FEED_BASE;
process.env.WIKI_REST_BASE = "https://yansi.ornek/{lang}/rest";
dogru("REST tabanı değiştirilebilir", FEED_URL("de", "all", "05", "06") === "https://yansi.ornek/de/rest/feed/onthisday/all/05/06", FEED_URL("de", "all", "05", "06"));
console.log(`  VİKİ ADRES SINAVI: ${ok}/${top}`);
if (ok !== top) process.exit(1);
