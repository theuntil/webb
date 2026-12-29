/* ══════════════════════════════════════════════════════════════
   WEB YAPILANDIRMA SINAVI (30m)        çalıştır: npx tsx src/lib/test-yapilandirma.ts

   Ortam değişkensiz site: kurulum kipi, bağlantı koduyla eşleşme,
   ayar paketi (doğrulama, son sağlam paket), panelden kesilme,
   eski ortamla kodsuz bağlanma ve taşıma, sunucu tarafı ayarlar,
   dosya izinleri, içerik güvenlik politikası. Ağ yok: sahte kimlik
   servisi yerel bir HTTP sunucusu.
   ══════════════════════════════════════════════════════════════ */
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const KOK = fs.mkdtempSync(path.join(os.tmpdir(), "kbweb-"));
process.env.VERI_DIZIN = path.join(KOK, "veri");
for (const ad of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "MAIL_API_URL", "MAIL_API_KEY", "SKOR_API_KEY", "ECZANE_API_KEY", "ANDROID_CERT_SHA256", "S3_ENDPOINT",
  "IZLEME_OLAY_ANAHTARI", "REVALIDATE_SECRET", "SITE_URL", "ADMIN_URL", "YONETIM_ADRESI"]) delete process.env[ad];

let ok = 0;
let top = 0;
function check(ad: string, kosul: boolean, ek?: unknown): void {
  top++;
  if (kosul) { ok++; return; }
  console.log(`  ✗ ${ad}`, ek ?? "");
}

/* ── sahte kimlik servisi ── */
const SITE_ID = "11111111-2222-4333-8444-555555555555";
const KOD = "KBW-ABCD-EFGH-JKMN-PQRS";
const ESKI = "eski-posta-anahtari-0123456789";
const FP = "AA:" + "BB:".repeat(30) + "CC";
const PAKET = {
  surum: 1, uretildi: "2026-12-05T10:00:00Z",
  genel: {
    supabaseUrl: "https://sb.ornek.com", supabaseAnonKey: "eyJhbon.anon.imza", siteUrl: "https://site.ornek.com",
    cdnBase: "https://cdn.ornek.com/medya", adminUrl: "https://panel.ornek.com", vapidPublicKey: "B" + "a".repeat(86),
    appStoreId: "1234567890", androidSha256: [FP, "bozuk"],
  },
  gizli: {
    r2: { endpoint: "https://hesap.r2.cloudflarestorage.com", region: "auto", bucket: "haber-medya", accessKeyId: "AKID", secretAccessKey: "GIZLI" },
    izlemeOlayAnahtari: "olay-anahtari-1", yenilemeSirri: "f".repeat(64),
    skor: { adres: "https://skor.ornek.com/", anahtar: "skor-anahtar" }, eczane: null, piyasa: { adres: "javascript:alert(1)", anahtar: "x" },
  },
};
let paketYaniti: { durum: number; govde: unknown } = { durum: 200, govde: PAKET };
const istekler: { yol: string; anahtar: string | null; govde: Record<string, unknown> }[] = [];
let kayitliOzet: string | null = null;

const kimlik = createServer((req: IncomingMessage, res) => {
  let g = "";
  req.on("data", (p) => (g += p));
  req.on("end", () => {
    const govde = (g ? JSON.parse(g) : {}) as Record<string, unknown>;
    const anahtar = (req.headers["x-api-key"] as string | undefined) ?? null;
    istekler.push({ yol: req.url ?? "", anahtar, govde });
    const js = (d: number, o: unknown) => { res.writeHead(d, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.url === "/health") return js(200, { ok: true });
    if (req.url === "/web/v1/eslestir") {
      if (typeof govde.kod === "string") {
        if (govde.kod !== KOD) return js(403, { ok: false, sebep: "kod_yanlis" });
        kayitliOzet = String(govde.sir_ozet);
        return js(200, { ok: true, istemci: SITE_ID });
      }
      if (anahtar === ESKI) { kayitliOzet = String(govde.sir_ozet); return js(200, { ok: true, istemci: SITE_ID }); }
      return js(401, { error: "unauthorized" });
    }
    if (req.url === "/web/v1/yapilandirma") {
      const m = /^kbw1\.([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(anahtar ?? "");
      if (!m || m[1] !== SITE_ID || createHash("sha256").update(m[2]!).digest("hex") !== kayitliOzet) return js(401, { error: "unauthorized" });
      return js(paketYaniti.durum, paketYaniti.govde);
    }
    if (req.url === "/web/v1/tasima") return js(200, { skor: "tasindi", android_sha256: "dolu" });
    return js(404, {});
  });
});
await new Promise<void>((r) => kimlik.listen(0, "127.0.0.1", r));
process.env.YONETIM_ADRESI = `http://127.0.0.1:${(kimlik.address() as AddressInfo).port}`;

const S = await import("./yapilandirma/sunucu");
const P = await import("./yapilandirma/paket");
const A = await import("./yapilandirma/ayar");
const C = await import("./config");
const CSP = await import("./csp");

const dosya = (ad: string) => path.join(process.env.VERI_DIZIN!, ad);
const izin = (ad: string) => fs.statSync(dosya(ad)).mode & 0o777;
const temizle = () => { S._sifirla(); fs.rmSync(process.env.VERI_DIZIN!, { recursive: true, force: true }); istekler.length = 0; };

/* ── 1. paket doğrulama (saf) ── */
const p = P.paketDogrula(PAKET);
check("paket: geçerli paket kabul", !!p && p.genel.supabaseUrl === "https://sb.ornek.com");
check("paket: bozuk parmak izi atılır", p?.genel.androidSha256.length === 1);
check("paket: javascript: adresli servis düşer", p?.gizli.piyasa === null);
check("paket: sondaki / atılır", p?.gizli.skor?.adres === "https://skor.ornek.com");
check("paket: Supabase yoksa tümü reddedilir", P.paketDogrula({ ...PAKET, genel: { ...PAKET.genel, supabaseUrl: "ftp://x" } }) === null);
check("paket: sürüm 2 reddedilir", P.paketDogrula({ ...PAKET, surum: 2 }) === null);
check("paket: boşluklu anahtar reddedilir", P.paketDogrula({ ...PAKET, genel: { ...PAKET.genel, supabaseAnonKey: "a b" } }) === null);

/* ── 2. kurulum kipi ── */
temizle();
await S.yapilandirmaBaslat({ bekle: 2000 });
check("kurulum: dosya ve ortam yoksa kip kurulum", S.kip() === "kurulum");
check("kurulum: veri dizini 0700", (fs.statSync(process.env.VERI_DIZIN!).mode & 0o777) === 0o700);
check("kurulum: posta ayarı yok", A.postaAyari() === null);
process.env.SUPABASE_URL = "https://eski.ornek.com"; process.env.SUPABASE_ANON_KEY = "eski-anon";
check("eski ortam: kip eski", S.kip() === "eski");
check("eski ortam: publicConfig ortamdan", C.publicConfig().supabaseUrl === "https://eski.ornek.com");
check("ulaşılabilirlik: /health", await S.yonetimeUlasiliyor());

/* ── 3. bağlantı koduyla eşleşme ── */
check("kod: biçim", (await S.kodlaBaglan("KBW-12", null)).ok === false);
check("kod: normalleştirme", S.kodNormal(" kbw-abcd-efgh-jkmn-pqrs ") === KOD && S.kodNormal("ABCDEFGHJKMNPQRS") === KOD);
const yanlis = await S.kodlaBaglan("KBW-0000-0000-0000-0000", "https://site.ornek.com");
check("kod: yanlış kod", !yanlis.ok && yanlis.sebep === "kod_yanlis", yanlis);
check("kod: yanlışta dosya yazılmaz", !fs.existsSync(dosya("baglanti.json")));
const dogru = await S.kodlaBaglan(KOD, "https://site.ornek.com");
check("kod: doğru kod bağlar ve paketi alır", dogru.ok && dogru.paket, dogru);
const b = JSON.parse(fs.readFileSync(dosya("baglanti.json"), "utf8")) as { id: string; sir: string; yontem: string };
check("kod: baglanti.json 0600", izin("baglanti.json") === 0o600);
check("kod: paket.json 0600", izin("paket.json") === 0o600);
check("kod: yönetime yalnız sırrın özeti gitti", kayitliOzet === createHash("sha256").update(b.sir).digest("hex")
  && !JSON.stringify(istekler.find((x) => x.yol === "/web/v1/eslestir" && x.govde.kod === KOD)).includes(b.sir));
check("kod: site adresi gönderildi", istekler.some((x) => x.govde.adres === "https://site.ornek.com"));
check("bağlı: kip bagli", S.kip() === "bagli");
check("bağlı: paket ortamı ezer", C.publicConfig().supabaseUrl === "https://sb.ornek.com" && C.publicConfig().cdnBase === "https://cdn.ornek.com/medya");
check("bağlı: ikinci eşleşme reddedilir", (await S.kodlaBaglan(KOD, null)).ok === false);

/* ── 4. sunucu tarafı ayarlar ── */
check("ayar: R2 paketten", A.r2Ayari()?.bucket === "haber-medya" && A.r2Ayari()?.secretAccessKey === "GIZLI");
check("ayar: olay anahtarı", A.olayAnahtari() === "olay-anahtari-1");
check("ayar: yenileme sırrı", A.yenilemeSirri() === "f".repeat(64));
check("ayar: skor", A.skorAyari()?.anahtar === "skor-anahtar");
process.env.ECZANE_API_KEY = "eski-eczane";
check("ayar: panelde boş olan değer için eski ortam (geçiş)", A.eczaneAyari()?.anahtar === "eski-eczane" && A.eczaneAyari()?.adres === "https://api.nobetecza.com");
delete process.env.ECZANE_API_KEY;
check("ayar: piyasa bozuk adres paketten düştü → yok", A.piyasaAyari() === null);
check("ayar: android", A.androidIzleri().length === 1 && A.androidIzleri()[0] === FP);
check("ayar: App Store kimliği", A.appStoreKimligi() === "1234567890");
check("ayar: site adresi", A.ayarliSiteAdresi() === "https://site.ornek.com");
const posta = A.postaAyari();
check("ayar: posta sitenin anahtarıyla, iç adrese", posta?.anahtar === `kbw1.${SITE_ID}.${b.sir}` && posta?.url === process.env.YONETIM_ADRESI);

/* ── 5. son sağlam paket ── */
paketYaniti = { durum: 503, govde: { error: "gecici" } };
await S._birTur();
check("geçici hata: paket korunur", S.kip() === "bagli" && P.webDurumu().son === "gecici");
paketYaniti = { durum: 200, govde: { ...PAKET, genel: { ...PAKET.genel, supabaseAnonKey: "" } } };
await S._birTur();
check("bozuk paket: son sağlam paket korunur", C.publicConfig().supabaseAnonKey === "eyJhbon.anon.imza");
paketYaniti = { durum: 200, govde: PAKET };

/* ── 6. panelden kesilme ── */
const gercekOzet = kayitliOzet;
kayitliOzet = "x";          // yönetim artık bu sırrı tanımıyor
await S._birTur(); await S._birTur(); await S._birTur();
check("kesilme: 3 ret ama 2 dk dolmadı → bağlı kalır", S.kip() === "bagli" && fs.existsSync(dosya("paket.json")));
S._redSaatiniKaydir(121_000);
await S._birTur();
check("kesilme: 2 dk sonra kurulum kipi", S.kip() === "kurulum" && P.webDurumu().iptal);
check("kesilme: anahtarlar diskten silindi", !fs.existsSync(dosya("baglanti.json")) && !fs.existsSync(dosya("paket.json")));
check("kesilme: işaret dosyası 0600", izin("iptal") === 0o600);
check("kesilme: bellekten de düştü", A.r2Ayari() === null && A.postaAyari() === null);
process.env.MAIL_API_KEY = ESKI;
const once = istekler.length;
await S._birTur();
check("kesilme: eski anahtarla kendiliğinden yeniden BAĞLANMAZ", !istekler.slice(once).some((x) => x.yol === "/web/v1/eslestir"));
delete process.env.MAIL_API_KEY;
kayitliOzet = gercekOzet;
const yeniden = await S.kodlaBaglan(KOD, null);
check("kesilme: yeni kodla yeniden bağlanır, işaret silinir", yeniden.ok && !fs.existsSync(dosya("iptal")) && S.kip() === "bagli");

/* ── 7. eski kurulumdan kodsuz geçiş ── */
temizle();
process.env.MAIL_API_KEY = ESKI;
process.env.SKOR_API_KEY = "eski-skor";
process.env.ANDROID_CERT_SHA256 = FP;
process.env.SITE_URL = "https://kuzeybati.ornek.com";
await S._birTur();
const b2 = JSON.parse(fs.readFileSync(dosya("baglanti.json"), "utf8")) as { yontem: string; tasindi?: boolean };
const es = istekler.find((x) => x.yol === "/web/v1/eslestir");
check("geçiş: eski anahtarla kodsuz eşleşme", es?.anahtar === ESKI && es.govde.kod === undefined && b2.yontem === "eski_anahtar");
const ts = istekler.find((x) => x.yol === "/web/v1/tasima");
check("geçiş: eski değerler panele taşındı", !!ts && (ts.govde.skor as { anahtar?: string })?.anahtar === "eski-skor" && ts.govde.android_sha256 === FP && ts.govde.site_url === "https://kuzeybati.ornek.com");
check("geçiş: taşıma işaretlendi", b2.tasindi === true);
check("geçiş: taşıma isteği sitenin kendi anahtarıyla", ts?.anahtar?.startsWith("kbw1.") === true);
const n = istekler.filter((x) => x.yol === "/web/v1/tasima").length;
await S._birTur();
check("geçiş: taşıma bir kez", istekler.filter((x) => x.yol === "/web/v1/tasima").length === n);
check("geçiş: paket ortamı ezer", C.publicConfig().supabaseUrl === "https://sb.ornek.com");
for (const ad of ["MAIL_API_KEY", "SKOR_API_KEY", "ANDROID_CERT_SHA256", "SITE_URL", "SUPABASE_URL", "SUPABASE_ANON_KEY"]) delete process.env[ad];

/* ── 8. yönetim kapalıyken açılış: diskteki son paket ── */
S._sifirla();
const eskiAdres = process.env.YONETIM_ADRESI;
process.env.YONETIM_ADRESI = "http://127.0.0.1:9";
await S.yapilandirmaBaslat({ bekle: 3000 });
check("kapalı yönetim: diskteki paketle açılır", S.kip() === "bagli" && C.publicConfig().supabaseUrl === "https://sb.ornek.com");
check("kapalı yönetim: durum erisilemiyor", P.webDurumu().son === "erisilemiyor");
process.env.YONETIM_ADRESI = eskiAdres;

/* ── 9. adres süzgeci ── */
check("adres: geçici/iç adresler gönderilmez",
  S.gonderilecekAdres("https://web-abc.traefik.me") === null && S.gonderilecekAdres("http://site.com") === null
  && S.gonderilecekAdres("https://10.0.0.5") === null && S.gonderilecekAdres("https://localhost:3000") === null
  && S.gonderilecekAdres("https://kuzeybatihaber.com.tr/yol?x") === "https://kuzeybatihaber.com.tr");
check("adres: yönetim adresi biçimsizse iç ağ takma adı", (() => {
  const e = process.env.YONETIM_ADRESI; process.env.YONETIM_ADRESI = "javascript:x";
  const s = S.yonetimAdresi(); process.env.YONETIM_ADRESI = e; return s === "http://kuzeybati-kimlik:8081";
})());

/* ── 10. içerik güvenlik politikası ── */
const csp = CSP.siteCsp("https://sb.ornek.com/", "https://cdn.ornek.com/medya");
const y = (ad: string) => csp.split("; ").find((x) => x.startsWith(ad + " ")) ?? "";
check("csp: Supabase + wss", y("connect-src").includes("https://sb.ornek.com") && y("connect-src").includes("wss://sb.ornek.com"));
check("csp: yollu CDN sonda /", y("img-src").includes("https://cdn.ornek.com/medya/") && y("media-src").includes("https://cdn.ornek.com/medya/"));
check("csp: http CDN eklenmez", !CSP.siteCsp(null, "http://cdn.x.com").includes("cdn.x.com"));
/* 43: haber görselleri (ajans, takım logosu, kaynak logosu) her https kaynaktan; düz http yok; betik hâlâ dar */
check("csp: görseller her https kaynaktan", y("img-src").split(" ").includes("https:"));
check("csp: düz http görsel yok", !y("img-src").split(" ").includes("http:"));
check("csp: betik kaynağı gevşemedi", !y("script-src").split(" ").includes("https:"));
check("csp: kurulum ekranı yalnız kendi kökeni", CSP.kurulumCsp().includes("connect-src 'self'") && !CSP.kurulumCsp().includes("https:"));

S._sifirla();
kimlik.close();
fs.rmSync(KOK, { recursive: true, force: true });
console.log(`web yapılandırma: ${ok}/${top}`);
if (ok !== top) process.exit(1);
process.exit(0);
