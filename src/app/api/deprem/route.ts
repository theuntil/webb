import { NextResponse, type NextRequest } from "next/server";
import { istekKimligi } from "@/lib/rate-limit";
import { birKez } from "@/lib/gunluk";
import { soguyor, basarisiz, basarili } from "@/lib/soguma";
import { getSiteSettings } from "@/lib/settings";
import { hizmetAyarOku } from "@/lib/hizmet-ayar";

export const dynamic = "force-dynamic";

/**
 * SON DEPREMLER — AFAD
 *
 * ┌─ NEDEN SUNUCUDAN GEÇİYOR ⚠️ ──────────────────────────────┐
 * │ Tarayıcı AFAD'ı doğrudan çağıramıyor: servis CORS başlığı │
 * │ göndermiyor. Ayrıca her ziyaretçinin ayrı ayrı istek       │
 * │ atması AFAD'ı gereksiz yorardı.                            │
 * │                                                              │
 * │ Bu uç, veriyi bir kez çekip 60 saniye önbellekte tutuyor.  │
 * │ Deprem verisi zaten dakikada bir güncelleniyor; daha sık   │
 * │ sormanın karşılığı yok.                                     │
 * └──────────────────────────────────────────────────────────────┘
 */

const AFAD = "https://deprem.afad.gov.tr/apiv2/event/filter";

/** Sunucu belleğinde tutulan son yanıt (36: panel ayarıyla anahtarlı — ayar değişince yeniden çekilir) */
let onbellek: { anahtar: string; veri: Deprem[]; zaman: number } | null = null;
const ONBELLEK_MS = 60_000;

/*
 * ┌─ SON BAŞARILI VERİ HİÇ SİLİNMİYOR ⚠️ ──────────────────────┐
 * │ `onbellek` 60 saniyede tazeliğini yitiriyor ve AFAD o anda│
 * │ yanıt vermezse elde hiçbir şey kalmıyordu: sayfa "veri    │
 * │ alınamıyor" diyordu.                                        │
 * │                                                              │
 * │ Bu değişken en son başarılı yanıtı süresiz tutuyor. AFAD  │
 * │ ne kadar süre düşerse düşsün okur boş ekran görmüyor,     │
 * │ verinin eski olduğu belirtiliyor.                           │
 * └──────────────────────────────────────────────────────────────┘
 */
let sonIyi: { anahtar: string; veri: Deprem[]; zaman: number } | null = null;

/*
 * ⚠ TARAYICI TANITICISI GÖNDERİLİYOR.
 * AFAD, tanıtıcısı olmayan isteklere zaman zaman yanıt
 * vermiyor. Sunucudan sunucuya konuşurken de tanıtmak gerekiyor.
 */
const TANITICI =
  "Mozilla/5.0 (compatible; KuzeybatiHaber/1.0; +https://kuzeybatihaber.com.tr)";

/*
 * ⚠ PENCERE KISALDI: 7 GÜN → 3 GÜN.
 * 500 kayıtlık yedi günlük sorgu bazen 12 saniyeyi aşıyor ve
 * zaman aşımına düşüyordu. Sayfa zaten son depremleri
 * gösteriyor; üç gün fazlasıyla yetiyor.
 */
/* 36: dönem ve en küçük büyüklük panelden (Servisler › Deprem); yazılmamışsa 3 gün, 1.0 */
const LIMIT = 300;

export interface Deprem {
  id: string;
  tarih: string;
  buyukluk: number;
  derinlik: number;
  enlem: number;
  boylam: number;
  yer: string;
  il: string | null;
  ilce: string | null;
}

/* Kendi hız sınırımız — uç herkese açık */
const PENCERE_MS = 60_000;
const PENCERE_MAX = 20;
const vurus = new Map<string, { n: number; sifir: number }>();

function sinirAsildi(ip: string): boolean {
  const simdi = Date.now();
  const k = vurus.get(ip);
  if (!k || simdi > k.sifir) {
    vurus.set(ip, { n: 1, sifir: simdi + PENCERE_MS });
    if (vurus.size > 5000) {
      for (const [a, b] of vurus) if (simdi > b.sifir) vurus.delete(a);
    }
    return false;
  }
  k.n += 1;
  return k.n > PENCERE_MAX;
}

/** AFAD `YYYY-MM-DD HH:mm:ss` bekliyor */
function afadTarih(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
         `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

interface AfadKayit {
  eventID?: string; date?: string; magnitude?: string | number;
  depth?: string | number; latitude?: string | number;
  longitude?: string | number; location?: string;
  province?: string; district?: string;
}

function donustur(ham: AfadKayit[]): Deprem[] {
  return ham
    .map((x): Deprem | null => {
      const buyukluk = Number(x.magnitude);
      const enlem = Number(x.latitude);
      const boylam = Number(x.longitude);

      /*
       * ⚠ BOZUK KAYIT ATLANIYOR.
       * AFAD ara sıra boş koordinat ya da metin büyüklük
       * gönderiyor; haritaya `NaN` koymak tüm çizimi bozuyordu.
       */
      if (!Number.isFinite(buyukluk) || !Number.isFinite(enlem)
          || !Number.isFinite(boylam) || !x.date) return null;

      return {
        id: String(x.eventID ?? `${x.date}-${enlem}-${boylam}`),
        tarih: String(x.date),
        buyukluk,
        derinlik: Number(x.depth) || 0,
        enlem, boylam,
        yer: String(x.location ?? "").trim() || "Bilinmiyor",
        il: x.province ? String(x.province).trim() : null,
        ilce: x.district ? String(x.district).trim() : null,
      };
    })
    .filter((x): x is Deprem => x !== null)
    /* En yeni üstte */
    .sort((a, b) => b.tarih.localeCompare(a.tarih));
}

export async function GET(req: NextRequest) {
  /*
   * ⚠ ZİNCİRİN SONU — bkz. `src/lib/rate-limit.ts` içindeki
   * `istekKimligi` notu. İlk değeri okumak, isteği gönderenin
   * yazdığı dizgeyi anahtar yapmak demekti: başlığı her
   * istekte değiştiren biri sınırı tamamen atlıyordu.
   */
  const ip = istekKimligi(req) ?? "yok";
  if (sinirAsildi(ip)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const ayar = hizmetAyarOku((await getSiteSettings().catch(() => null))?.hizmet_ayar).quake;
  const anahtar = `${ayar.min}|${ayar.gun}`;

  /* Önbellek taze mi */
  if (onbellek && onbellek.anahtar === anahtar && Date.now() - onbellek.zaman < ONBELLEK_MS) {
    return NextResponse.json(
      { depremler: onbellek.veri, onbellek: true },
      { headers: { "Cache-Control": "public, max-age=30" } },
    );
  }

  /*
   * Son 7 gün, 1.0 üstü.
   * Daha geniş aralık yanıtı büyütüyor ve listede işe
   * yaramayan yüzlerce mikro sarsıntı oluşturuyor.
   */
  /*
   * ⚠ İKİ DENEME.
   * İlk istek zaman aşımına düşerse daha dar bir pencereyle
   * bir kez daha deneniyor; AFAD yoğunken küçük sorgu
   * genelde dönüyor.
   */
  const denemeler: { gun: number; limit: number; sure: number }[] = [
    { gun: ayar.gun, limit: LIMIT, sure: 9000 },
    { gun: 1, limit: 100, sure: 6000 },
  ];

  let sonHata = "";

  /*
   * 65: AFAD az önce iki denemede de yanıt vermediyse bir süre hiç istenmiyor
   * (bkz. lib/soguma.ts): kesintide her ziyaretçinin isteği 15 sn'ye kadar
   * (9 + 6) asılı kalıyor, AFAD da her istekte yeniden çağrılıyordu. Soğumada
   * doğrudan eski veriye (ya da 502'ye) geçiliyor.
   */
  const soguk = soguyor("afad");

  for (const d of soguk ? [] : denemeler) {
    const bitis = new Date();
    const baslangic = new Date(bitis.getTime() - d.gun * 24 * 60 * 60 * 1000);

    const adres = `${AFAD}?start=${encodeURIComponent(afadTarih(baslangic))}`
      + `&end=${encodeURIComponent(afadTarih(bitis))}`
      + `&minmag=${ayar.min.toFixed(1)}&orderby=timedesc&limit=${d.limit}`;

    try {
      const kontrol = new AbortController();
      const zaman = setTimeout(() => kontrol.abort(), d.sure);

      const yanit = await fetch(adres, {
        signal: kontrol.signal,
        headers: { Accept: "application/json", "User-Agent": TANITICI },
        cache: "no-store",
      });

      clearTimeout(zaman);

      if (!yanit.ok) {
        sonHata = `afad ${yanit.status}`;
        continue;
      }

      const ham = (await yanit.json()) as AfadKayit[];
      const veri = donustur(Array.isArray(ham) ? ham : []);

      /* Boş liste de başarısızlık sayılıyor; ikinci deneme şansı kalsın */
      if (veri.length === 0) {
        sonHata = "bos yanit";
        continue;
      }

      onbellek = { anahtar, veri, zaman: Date.now() };
      sonIyi = onbellek;
      basarili("afad");

      return NextResponse.json(
        { depremler: veri },
        { headers: { "Cache-Control": "public, max-age=30" } },
      );
    } catch {
      sonHata = "zaman asimi";
    }
  }

  if (!soguk) basarisiz("afad");

  /*
   * ⚠ ESKİ VERİ HATADAN İYİDİR.
   * Deprem listesi saatlik değişiyor; birkaç saat eski liste
   * boş ekrandan çok daha kullanışlı.
   */
  if (sonIyi) {
    const yasSaat = Math.round((Date.now() - sonIyi.zaman) / 3_600_000);

    return NextResponse.json({
      depremler: sonIyi.veri.filter((x) => x.buyukluk >= ayar.min),
      bayat: true,
      yasSaat,
    });
  }

  /* AFAD saatlerce kapalı kalabiliyor; her istekte yazmasın (soğumada hiç istenmedi, yazacak yeni bir şey yok) */
  if (!soguk) birKez("deprem:afad", `[DEPREM] AFAD yanıt vermedi: ${String(sonHata)}`, "error");

  return NextResponse.json({ error: "afad_error" }, { status: 502 });
}
