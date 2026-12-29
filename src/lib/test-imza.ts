/* 43: künye görseli — yazar fotoğrafı, ajans logosu (hazır logo dahil), kurum logosu ve yedekleri; oynatılabilir video */
process.env.CDN_BASE = "https://cdn.ornek.test";

let fail = 0, okSay = 0;
function check(ad: string, kosul: boolean) {
  if (kosul) okSay++; else { fail++; console.log("FAIL", ad); }
}

async function main() {
  const { imzaCoz, kurumGorseli, kaynakGorseli } = await import("./imza");
  type Kaynak = import("./imza").ImzaKaynagi;
  const { assetUrl } = await import("./media");

  check("assetUrl: anahtar CDN'e", assetUrl("brand/x.png") === "https://cdn.ornek.test/brand/x.png");

  const aa: Kaynak = { id: "a1", slug: "aa", logo_key: null, logo_dark_key: null, is_agency: true };
  const iha: Kaynak = { id: "a2", slug: "iha", logo_key: "brand/iha.png", logo_dark_key: null, is_agency: true };
  const kb: Kaynak = { id: "k1", slug: "kuzeybati", logo_key: "brand/kb.png", logo_dark_key: "brand/kb-koyu.png", is_agency: false };
  const ek: Kaynak = { id: "k2", slug: "ek-kurum", logo_key: "brand/ek.png", logo_dark_key: null, is_agency: false };
  const logosuz: Kaynak = { id: "k3", slug: "kuzeybati", logo_key: null, logo_dark_key: null, is_agency: false };

  const aaG = kaynakGorseli(aa);
  check("ajans: hazır AA logosu", aaG?.acik === "/ajans/aa.png" && aaG?.koyu === "/ajans/aa-beyaz.png" && aaG?.foto === false);
  const ihaG = kaynakGorseli(iha);
  check("ajans: yüklenen logo hazırın önünde", ihaG?.acik === "https://cdn.ornek.test/brand/iha.png");
  check("ajans: koyu yoksa yüklenen açık logo (hazır beyaz değil)", ihaG?.koyu === ihaG?.acik);

  const kurum = kurumGorseli([aa, ek, kb], null);
  check("kurum: sistem kaydı önce", kurum?.acik === "https://cdn.ornek.test/brand/kb.png" && kurum?.koyu === "https://cdn.ornek.test/brand/kb-koyu.png");
  check("kurum: sistem kaydı yoksa ilk kurum", kurumGorseli([aa, ek], null)?.acik === "https://cdn.ornek.test/brand/ek.png");
  check("kurum: logosuz → uygulama simgesi", kurumGorseli([logosuz], { app_icon_key: "brand/simge.png" })?.acik === "https://cdn.ornek.test/brand/simge.png");
  const fav = kurumGorseli([logosuz], { favicon_key: "brand/fav.png", favicon_dark_key: "brand/fav-koyu.png" });
  check("kurum: simge yoksa favicon (açık/koyu)", fav?.acik === "https://cdn.ornek.test/brand/fav.png" && fav?.koyu === "https://cdn.ornek.test/brand/fav-koyu.png");
  check("kurum: hiçbiri yoksa boş", kurumGorseli([logosuz], { app_icon_key: null, favicon_key: null }) === null);
  check("kurum: kurum kaydı yoksa simge", kurumGorseli([aa], { app_icon_key: "brand/simge.png" })?.acik === "https://cdn.ornek.test/brand/simge.png");

  const harita = new Map<string, Kaynak>([[aa.id, aa], [iha.id, iha], [kb.id, kb]]);
  const yazar = imzaCoz({ author_username: "ayse", author_avatar: "avatar/ayse.webp", source_id: kb.id }, harita, kurum);
  check("yazar: fotoğraf, kırpılır", yazar?.foto === true && yazar.acik === "https://cdn.ornek.test/avatar/ayse.webp");
  check("yazar: fotoğrafsız → boş (kurum logosu değil)", imzaCoz({ author_username: "ayse", author_avatar: null }, harita, kurum) === null);
  check("ajans haberi: ajans logosu", imzaCoz({ source_id: aa.id }, harita, kurum)?.acik === "/ajans/aa.png");
  check("bilinmeyen kaynak: boş", imzaCoz({ source_id: "yok" }, harita, kurum) === null);
  check("kurum haberi: kurum logosu", imzaCoz({}, harita, kurum) === kurum);

  /* 43: oynatılabilir video (iOS ve panelle aynı kural) */
  const { videoOynatilabilir } = await import("./media");
  type Satir = Parameters<typeof videoOynatilabilir>[0];
  const sat = (x: Record<string, unknown>): Satir => ({ id: "m", article_id: "a", sort_order: 0, ...x }) as unknown as Satir;
  check("video: bot hazır (variants.video)", videoOynatilabilir(sat({ type: "video", storage_key: "media/v/1", variants: { video: { f: "mp4" }, poster: { f: "webp" } } })));
  check("video: panel yüklemesi (direct)", videoOynatilabilir(sat({ type: "video", storage_key: "haber/a.mp4", variants: { direct: true } })));
  check("video: atlanmış (afiş var, video yok) oynamaz", !videoOynatilabilir(sat({ type: "video", storage_key: "media/v/2", variants: { poster: { f: "webp" } } })));
  check("video: eski varyantsız kayıt oynar", videoOynatilabilir(sat({ type: "video", storage_key: "media/v/3", variants: null })));
  check("video: anahtarsız oynamaz", !videoOynatilabilir(sat({ type: "video", storage_key: null, variants: { video: {} } })));
  check("görsel video sayılmaz", !videoOynatilabilir(sat({ type: "image", storage_key: "media/i/1", variants: { card: {} } })) && !videoOynatilabilir(null));

  console.log(`imza: ${okSay} ok, ${fail} fail`);
  if (fail) process.exit(1);
}
void main();
