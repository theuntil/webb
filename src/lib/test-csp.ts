/* 32 · G-01/G-02: sitenin içerik güvenlik politikası (nonce, kip, rapor), CSP rapor biçimleri, biberli IP özeti */
import { siteCsp, nonceUret, cspBaslikAdi } from "./csp";
import { cspRaporlariniOku } from "./csp-rapor";
import { ipOzeti, eskiOzet, ipGecisBasligi } from "./ip-ozet";
import { createHash, createHmac } from "node:crypto";

let ok = 0, top = 0;
const dogru = (ad: string, kosul: boolean, ek?: unknown) => { top++; if (kosul) ok++; else console.error(`  ✗ ${ad}`, ek ?? ""); };
const yonerge = (c: string, ad: string) => c.split("; ").find((x) => x.startsWith(ad + " ")) ?? "";

const n = nonceUret();
const z = siteCsp("https://sb.ornek.com", "https://medya.ornek.com/haber", { nonce: n, kip: "zorla", rapor: "/api/csp-rapor", https: true });
dogru("nonce + strict-dynamic", yonerge(z, "script-src").startsWith(`script-src 'self' 'nonce-${n}' 'strict-dynamic'`), yonerge(z, "script-src"));
dogru("zorla: upgrade + rapor", z.includes("upgrade-insecure-requests") && z.includes("report-uri /api/csp-rapor") && z.includes("report-to csp"));
const r = siteCsp("https://sb.ornek.com", null, { nonce: n, kip: "rapor", rapor: "/api/csp-rapor" });
dogru("rapor kipinde upgrade yok", !r.includes("upgrade-insecure-requests"));
/* 33: düz HTTP ile açılan sitede upgrade yok (kendi dosyaları https'e çevrilip bozulmasın); http Supabase'e ws:// */
const duz = siteCsp("http://10.0.0.5:8000", null, { nonce: n, kip: "zorla", rapor: "/api/csp-rapor", https: false });
dogru("http sayfada upgrade yok", !duz.includes("upgrade-insecure-requests"));
dogru("http Supabase için ws://, https için wss://", duz.includes("ws://10.0.0.5:8000") && !duz.includes("wss://10.0.0.5")
  && z.includes("wss://sb.ornek.com"));
const eski = siteCsp("https://sb.ornek.com", null);
dogru("nonce'suz: eski politika (unsafe-inline, strict-dynamic yok)", !eski.includes("strict-dynamic") && yonerge(eski, "script-src").includes("'unsafe-inline'"));
dogru("frame-src: reklam çerçevesi aynı köken", yonerge(z, "frame-src").startsWith("frame-src 'self'"));
/* 34: tarayıcıdan doğrudan R2 yüklemesi (imzalı PUT) her kipte izinli; AB kovası da (<hesap>.eu.r2…) aynı jokerle */
dogru("connect-src: R2 imzalı yükleme", [z, r, duz, eski].every((c) => yonerge(c, "connect-src").split(" ").includes("https://*.r2.cloudflarestorage.com")));
dogru("başlık adı: öntanım rapor", cspBaslikAdi(undefined) === "Content-Security-Policy-Report-Only" && cspBaslikAdi("zorla") === "Content-Security-Policy");
dogru("bozuk nonce yok sayılır", !siteCsp(null, null, { nonce: "x' 'unsafe-eval" }).includes("nonce-"));
const rap = cspRaporlariniOku({ "csp-report": { "document-uri": "https://site.test/haber/a?utm=1", "blocked-uri": "inline", "effective-directive": "script-src-elem" } });
dogru("rapor: sorgu atılır", rap.length === 1 && rap[0].belge === "https://site.test/haber/a" && rap[0].engellenen === "inline");

/* G-02: biberli HMAC — veritabanının ip_ozetle'siyle aynı tanım */
const biber = "ab".repeat(32);
const beklenen = createHmac("sha256", biber).update("203.0.113.7").digest("hex").slice(0, 32);
dogru("HMAC özeti", ipOzeti(" 203.0.113.7 ", biber) === beklenen, ipOzeti("203.0.113.7", biber));
dogru("biber yoksa eski biçim", ipOzeti("203.0.113.7", null) === createHash("sha256").update("203.0.113.7").digest("hex").slice(0, 32));
dogru("bozuk biber eski biçime düşer", ipOzeti("203.0.113.7", "kisa") === eskiOzet("203.0.113.7"));
dogru("HMAC ≠ eski", ipOzeti("203.0.113.7", biber) !== eskiOzet("203.0.113.7"));
dogru("geçiş başlığı yalnız biber varken", ipGecisBasligi("1.2.3.4", biber)["x-kb-ip-eski"] === eskiOzet("1.2.3.4")
  && Object.keys(ipGecisBasligi("1.2.3.4", null)).length === 0 && Object.keys(ipGecisBasligi(null, biber)).length === 0);

console.log(`site CSP ve IP özeti: ${ok}/${top}`);
if (ok !== top) process.exit(1);
