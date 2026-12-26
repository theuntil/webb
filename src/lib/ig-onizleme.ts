import "server-only";
import { igGorselAdresiCoz, igGorselAdresiIzinli, igGorselTuruIzinli, igKoduGecerli } from "@/lib/ig-ayristir";

/* ══════════════════════════════════════════════════════════════
   INSTAGRAM GÖNDERİSİ — YALNIZ GÖRSEL (50)

   ┌─ GÖNDERİ "WEB SAYFASI GİBİ" AÇILIYORDU ⚠️ ──────────────────┐
   │ Instagram gönderisi kendi gömme çerçevesiyle gösteriliyordu: │
   │ başlık, beğeni ve yorum satırları, "Instagram'da daha fazla" │
   │ — sayfanın içinde ayrı bir site gibi. Instagram bu çerçevede │
   │ yorumları ve düğmeleri kapatmaya izin vermiyor; Meta 2025'te │
   │ resmî oEmbed yanıtından küçük resmi de kaldırdı.             │
   │                                                                │
   │ Artık sunucu gönderinin herkese açık gömme sayfasından yalnız │
   │ GÖRSELİ alıp kendi kökeninden veriyor; sitede sade bir kart   │
   │ (görsel + hesap + "Instagram'da aç"). Okurun tarayıcısına      │
   │ Instagram betiği, çerezi ya da konsol uyarısı gelmiyor.        │
   │ Görsel alınamazsa kart Instagram'ın kendi çerçevesine dönüyor  │
   │ (gönderi yine görünür).                                        │
   └────────────────────────────────────────────────────────────────┘

   ⚠ GÜVENLİK: istek yalnız sunucunun kendi kurduğu adrese
     (`www.instagram.com/p/<kod>/embed/`, kod biçimce denetli) ve
     sayfadan çıkan YALNIZ Instagram görsel sunucusu adresine
     (`*.cdninstagram.com`, `*.fbcdn.net`, https) gidiyor; görselde
     yönlendirme izlenmiyor. Boyut (sayfa 2 MB, görsel 8 MB), süre
     (7 sn) ve tür (yalnız resim) sınırlı.
   ⚠ ÖNCEKİ SONUÇ BELLEKTE: başarı 12 saat, başarısızlık 10 dakika;
     en çok 150 gönderi. Aynı gönderiye eşzamanlı istekler tek
     isteğe iniyor.

   Yönetim panelinde (kuzeybati-admin › src/lib/ig-onizleme.ts) aynı
   dosyanın kopyası var; biri değişirse öbürü de.
   ══════════════════════════════════════════════════════════════ */

export interface IgGorsel { govde: Uint8Array; tur: string }

const SURE_MS = 7000;
const EN_FAZLA_SAYFA = 2_000_000;
const EN_FAZLA_GORSEL = 8_000_000;
const BASARI_OMRU = 12 * 3600_000;
const HATA_OMRU = 10 * 60_000;
const EN_FAZLA_KAYIT = 150;
const TARAYICI = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const bellek = new Map<string, { bitis: number; deger: IgGorsel | null }>();
const yolda = new Map<string, Promise<IgGorsel | null>>();

async function sinirliOku(r: Response, enFazla: number): Promise<Uint8Array | null> {
  const bildirilen = Number(r.headers.get("content-length") ?? "0");
  if (bildirilen > enFazla) return null;
  if (!r.body) return null;
  const okuyucu = r.body.getReader();
  const parcalar: Uint8Array[] = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    toplam += value.byteLength;
    if (toplam > enFazla) { await okuyucu.cancel().catch(() => undefined); return null; }
    parcalar.push(value);
  }
  const govde = new Uint8Array(toplam);
  let i = 0;
  for (const p of parcalar) { govde.set(p, i); i += p.byteLength; }
  return govde;
}

/** Gömme sayfası: yalnız www.instagram.com içinde en çok iki yönlendirme */
async function sayfaGetir(kod: string): Promise<string | null> {
  let adres = `https://www.instagram.com/p/${kod}/embed/`;
  for (let adim = 0; adim < 3; adim++) {
    const r = await fetch(adres, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(SURE_MS),
      headers: { "User-Agent": TARAYICI, "Accept": "text/html", "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" },
    });
    if (r.status >= 300 && r.status < 400) {
      const hedef = r.headers.get("location");
      if (!hedef) return null;
      const u = new URL(hedef, adres);
      if (u.protocol !== "https:" || u.hostname !== "www.instagram.com") return null;
      adres = u.toString();
      continue;
    }
    if (!r.ok) return null;
    const govde = await sinirliOku(r, EN_FAZLA_SAYFA);
    return govde ? new TextDecoder().decode(govde) : null;
  }
  return null;
}

async function getir(kod: string): Promise<IgGorsel | null> {
  const html = await sayfaGetir(kod);
  if (!html) return null;
  const adres = igGorselAdresiCoz(html);
  if (!adres || !igGorselAdresiIzinli(adres)) return null;
  const r = await fetch(adres, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(SURE_MS),
    headers: { "User-Agent": TARAYICI, "Accept": "image/avif,image/webp,image/jpeg,image/*;q=0.8" },
  });
  if (!r.ok) return null;
  const tur = r.headers.get("content-type");
  if (!igGorselTuruIzinli(tur)) return null;
  const govde = await sinirliOku(r, EN_FAZLA_GORSEL);
  return govde && govde.byteLength > 0 ? { govde, tur: String(tur).split(";")[0]!.trim().toLowerCase() } : null;
}

export async function igGorsel(kod: string): Promise<IgGorsel | null> {
  if (!igKoduGecerli(kod)) return null;
  const simdi = Date.now();
  const kayit = bellek.get(kod);
  if (kayit && kayit.bitis > simdi) return kayit.deger;
  const sure = yolda.get(kod);
  if (sure) return sure;
  const is = getir(kod)
    .catch(() => null)
    .then((deger) => {
      if (bellek.size >= EN_FAZLA_KAYIT) {
        const ilk = bellek.keys().next().value;
        if (ilk !== undefined) bellek.delete(ilk);
      }
      bellek.set(kod, { bitis: Date.now() + (deger ? BASARI_OMRU : HATA_OMRU), deger });
      return deger;
    })
    .finally(() => { yolda.delete(kod); });
  yolda.set(kod, is);
  return is;
}
