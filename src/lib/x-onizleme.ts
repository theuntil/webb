import "server-only";
import { xGonderisiAyristir, xNoGecerli, type XGonderisi } from "@/lib/x-ayristir";

/* ══════════════════════════════════════════════════════════════
   X GÖNDERİSİ — UYGULAMADA YERLİ KART (73)

   ┌─ UYGULAMADA X GÖNDERİSİ "WEB SAYFASI GİBİ" DURUYORDU ⚠️ ─────┐
   │ iOS uygulaması X gönderisini X'in kendi çerçevesiyle (web    │
   │ görünümü) gösteriyordu: yükseklik çerçevenin mesajıyla geç   │
   │ geliyor, kart içinde ikinci bir kart duruyor, kaydırırken     │
   │ yer değiştiriyordu. Artık sunucu gönderinin herkese açık      │
   │ özetini (X'in gömme hizmeti: ad, kullanıcı adı, metin,        │
   │ fotoğraflar, video kapağı, tarih) alıp süzülmüş JSON olarak    │
   │ veriyor; uygulama kartı kendisi çiziyor (sitenin kart düzeni). │
   │ Alınamazsa uygulama eski çerçeveye döner (gönderi yine görünür).│
   └────────────────────────────────────────────────────────────────┘

   ⚠ GÜVENLİK: istek yalnız sunucunun kurduğu adrese gider
     (`cdn.syndication.twimg.com/tweet-result?id=<no>`, no biçimce
     denetli); yönlendirme izlenmez. Boyut (1 MB), süre (6 sn) sınırlı.
     Yanıttaki her alan süzülür (x-ayristir.ts): metin düz, adresler
     yalnız https ve yalnız X'in görsel sunucusu (pbs.twimg.com).
   ⚠ ÖNCEKİ SONUÇ BELLEKTE: başarı 30 dakika, başarısızlık 5 dakika;
     en çok 300 gönderi. Aynı gönderiye eşzamanlı istekler tek
     isteğe iniyor.
   ══════════════════════════════════════════════════════════════ */

const SURE_MS = 6000;
const EN_FAZLA = 1_000_000;
const BASARI_OMRU = 30 * 60_000;
const HATA_OMRU = 5 * 60_000;
const EN_FAZLA_KAYIT = 300;

const bellek = new Map<string, { bitis: number; deger: XGonderisi | null }>();
const yolda = new Map<string, Promise<XGonderisi | null>>();

/** X'in gömme hizmetinin istediği belirteç (gönderi numarasından türetilir; gizli değil) */
function belirtec(no: string): string {
  return ((Number(no) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

async function getir(no: string, dil: string): Promise<XGonderisi | null> {
  const adres = `https://cdn.syndication.twimg.com/tweet-result?id=${no}&lang=${dil}&token=${belirtec(no)}`;
  const r = await fetch(adres, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(SURE_MS),
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; KuzeybatiHaber/1.0)" },
  });
  if (!r.ok) return null;
  const tur = r.headers.get("content-type") ?? "";
  if (!/application\/json/i.test(tur)) return null;
  const bildirilen = Number(r.headers.get("content-length") ?? "0");
  if (bildirilen > EN_FAZLA) return null;
  const metin = await r.text();
  if (metin.length > EN_FAZLA) return null;
  let ham: unknown;
  try {
    ham = JSON.parse(metin);
  } catch {
    return null;
  }
  return xGonderisiAyristir(ham, no);
}

export async function xGonderisi(no: string, dil = "tr"): Promise<XGonderisi | null> {
  if (!xNoGecerli(no)) return null;
  const d = /^[a-z]{2}$/.test(dil) ? dil : "tr";
  const anahtar = `${no}:${d}`;
  const simdi = Date.now();
  const kayit = bellek.get(anahtar);
  if (kayit && kayit.bitis > simdi) return kayit.deger;
  const suren = yolda.get(anahtar);
  if (suren) return suren;
  const is = getir(no, d)
    .catch(() => null)
    .then((deger) => {
      if (bellek.size >= EN_FAZLA_KAYIT) {
        const ilk = bellek.keys().next().value;
        if (ilk !== undefined) bellek.delete(ilk);
      }
      bellek.set(anahtar, { bitis: Date.now() + (deger ? BASARI_OMRU : HATA_OMRU), deger });
      return deger;
    })
    .finally(() => { yolda.delete(anahtar); });
  yolda.set(anahtar, is);
  return is;
}
