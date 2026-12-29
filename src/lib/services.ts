import "server-only";
import { hizmetYok, servisUlasilmaz } from "@/lib/tanilama";
import { soguyor, basarisiz, basarili, retryAfterMs } from "@/lib/soguma";
import { getSiteSettings } from "@/lib/settings";
import { hizmetAyarOku, namazYontemAdi } from "@/lib/hizmet-ayar";
import type { Dictionary } from "@/i18n/get-dictionary";

/**
 * HAVA DURUMU — Open-Meteo (anahtar gerekmez, ticari kullanım serbest)
 * NAMAZ VAKTİ  — Aladhan (anahtar gerekmez), method 13 = Diyanet
 *
 * İkisi de şehir adıyla çalışır; haber sayfası haberin şehrini
 * geçirir, böylece okunan haberin şehrinin havası gösterilir.
 */

export interface Weather {
  city: string;
  temp: number;
  feels: number;
  humidity: number;
  code: number;
  high: number;
  low: number;
  wind?: number;
  daily: { date: string; high: number; low: number; code: number }[];
  /** Önümüzdeki saatler — hava durumu sayfası kullanır */
  hourly?: { time: string; temp: number; code: number }[];
}

interface GeoHit { latitude: number; longitude: number; name: string }

async function geocode(city: string): Promise<GeoHit | null> {
  /* 65: koordinat arama ucu az önce yanıt vermediyse bekletmeden geç — bkz. lib/soguma.ts */
  if (soguyor("open-meteo-geo")) return null;
  try {
    const url =
      "https://geocoding-api.open-meteo.com/v1/search?" +
      new URLSearchParams({ name: city, count: "1", country: "TR", language: "tr", format: "json" });
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: 60 * 60 * 24 * 30 } });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) basarisiz("open-meteo-geo", retryAfterMs(res.headers.get("retry-after")));
      return null;
    }
    const json = (await res.json()) as { results?: GeoHit[] };
    basarili("open-meteo-geo");
    return json.results?.[0] ?? null;
  } catch (e) {
    basarisiz("open-meteo-geo");
    servisUlasilmaz("Hava durumu (koordinat arama)",
      "geocoding-api.open-meteo.com", e);
    return null;
  }
}

export async function getWeather(
  city: string,
  lat?: number | null,
  lon?: number | null,
): Promise<Weather | null> {
  /* 36: tahmin günü ve saatlik tahmin panelden (Servisler › Hava durumu); yazılmamışsa 7 gün + saatlik */
  const ayar = hizmetAyarOku((await getSiteSettings().catch(() => null))?.hizmet_ayar).weather;
  let latitude = lat ?? null;
  let longitude = lon ?? null;
  let name = city;

  // cities tablosunda koordinat varsa geocoding'e hiç gitmiyoruz.
  if (latitude == null || longitude == null) {
    const hit = await geocode(city);
    if (!hit) {
      /*
       * ⚠ SESSİZCE null DÖNÜYORDU.
       * Hava paneli kayboluyor ve sebebi hiçbir yerde
       * görünmüyordu. İki ayrı sebep var ve çözümleri farklı:
       * şehrin koordinatı yok ya da geocoding adresine
       * çıkılamıyor.
       */
      hizmetYok("Hava durumu", `"${city}" için koordinat bulunamadı`,
        "Panel → Şehirler'den enlem/boylam gir ya da sunucunun "
        + "geocoding-api.open-meteo.com çıkışını aç");
      return null;
    }
    latitude = hit.latitude;
    longitude = hit.longitude;
    name = hit.name;
  }

  /* 65: tahmin ucu az önce yanıt vermediyse bekletmeden geç — bkz. lib/soguma.ts */
  if (soguyor("open-meteo")) return null;

  try {
    const url =
      "https://api.open-meteo.com/v1/forecast?" +
      new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
        ...(ayar.saatlik ? { hourly: "temperature_2m,weather_code" } : {}),
        daily: "temperature_2m_max,temperature_2m_min,weather_code",
        timezone: "Europe/Istanbul",
        forecast_days: String(ayar.gun + 1),
      });
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: 1800 } });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) basarisiz("open-meteo", retryAfterMs(res.headers.get("retry-after")));
      hizmetYok("Hava durumu", `open-meteo HTTP ${res.status} döndü`);
      return null;
    }
    const j = (await res.json()) as {
      current: {
        temperature_2m: number; apparent_temperature: number;
        relative_humidity_2m: number; weather_code: number; wind_speed_10m?: number;
      };
      hourly?: { time: string[]; temperature_2m: number[]; weather_code: number[] };
      daily: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; weather_code: number[] };
      utc_offset_seconds?: number;
    };
    basarili("open-meteo");

    /*
     * 44: SAATLİK SAATLER KAYIYORDU.
     *   open-meteo saatleri istenen dilimin YEREL saati olarak, dilim
     *   eki olmadan veriyor ("2026-12-17T14:00"). `new Date()` bunu
     *   sunucunun diliminde okuyordu: kapsayıcıda (UTC) liste üç saat
     *   geriden başlıyor, sayfa da her saati üç saat ileri yazıyordu.
     *   Yanıttaki `utc_offset_seconds` ile gerçek ana (UTC) çevriliyor.
     */
    const fark = (j.utc_offset_seconds ?? 10800) * 1000;
    const an = (t: string) => Date.parse(`${t}${t.length === 16 ? ":00" : ""}Z`) - fark;

    // Saatlik: şu andan itibaren 24 saat
    const now = Date.now();
    const hourly = (j.hourly?.time ?? [])
      .map((t, i) => ({
        time: new Date(an(t)).toISOString(),
        temp: Math.round(j.hourly!.temperature_2m[i]),
        code: j.hourly!.weather_code[i],
      }))
      .filter((x) => Number.isFinite(Date.parse(x.time)) && Date.parse(x.time) >= now - 3600_000)
      .slice(0, 24);

    return {
      city: name,
      temp: Math.round(j.current.temperature_2m),
      feels: Math.round(j.current.apparent_temperature),
      humidity: Math.round(j.current.relative_humidity_2m),
      code: j.current.weather_code,
      wind: j.current.wind_speed_10m ? Math.round(j.current.wind_speed_10m) : undefined,
      hourly,
      high: Math.round(j.daily.temperature_2m_max[0]),
      low: Math.round(j.daily.temperature_2m_min[0]),
      daily: j.daily.time.slice(1, ayar.gun + 1).map((d, i) => ({
        date: d,
        high: Math.round(j.daily.temperature_2m_max[i + 1]),
        low: Math.round(j.daily.temperature_2m_min[i + 1]),
        code: j.daily.weather_code[i + 1],
      })),
    };
  } catch (e) {
    /*
     * ⚠ `catch {}` HER ŞEYİ YUTUYORDU.
     * Zaman aşımı, DNS hatası, çıkış engeli — hepsi aynı
     * sessiz `null`du. Panel kayboluyor, sebep kayıp.
     */
    basarisiz("open-meteo");
    servisUlasilmaz("Hava durumu", "api.open-meteo.com", e);
    return null;
  }
}

/**
 * WMO hava kodu → HugeIcons ikon adı.
 *
 * Emoji KULLANILMIYOR: emoji her işletim sisteminde farklı çizilir,
 * tema rengini almaz ve boyutu kontrol edilemez. İkon adı
 * `components/ui/Icon.tsx` içindeki HugeIcons kaydına işaret eder.
 *
 * ┌─ ETİKET ARTIK SÖZLÜKTEN ⚠️ ────────────────────────────────┐
 * │ Bu işlev eskiden `{ icon, tr }` döndürüyordu ve `tr` alanı │
 * │ ekranda GÖSTERİLİYORDU — yani Rusça ya da Arapça okuyan    │
 * │ ziyaretçi "Gök gürültülü" görüyordu.                        │
 * │                                                              │
 * │ `tr` alanı KALDIRILDI; yerine `weatherText(code, dict)`     │
 * │ geldi. Alanı bırakıp yanına yenisini eklemek daha az iz     │
 * │ bırakırdı ama eski alanı okuyan yerler sessizce Türkçe      │
 * │ göstermeye devam ederdi; kaldırmak onları derleme hatasına  │
 * │ çeviriyor, yani hiçbiri gözden kaçmıyor.                     │
 * │                                                              │
 * │ Sözlük anahtarı doğrudan İKON ADI (`srv.wClear`). Ayrı bir  │
 * │ kod→anahtar tablosu tutulmadı: o tablo bu listeyle ayrı     │
 * │ bakımlanır ve yeni bir hava kodu eklendiğinde biri          │
 * │ güncellenip diğeri atlanır. Tek liste, tek yer; tip de      │
 * │ `Record<WeatherIcon, string>` olduğu için eksik anahtar     │
 * │ derlemede yakalanıyor.                                       │
 * └──────────────────────────────────────────────────────────────┘
 */
export type WeatherIcon =
  | "wClear" | "wPartly" | "wCloudy" | "wFog" | "wDrizzle"
  | "wRain" | "wSnow" | "wShower" | "wSnowShower" | "wStorm";

export function weatherLabel(code: number): { icon: WeatherIcon } {
  if (code === 0) return { icon: "wClear" };
  if (code <= 2) return { icon: "wPartly" };
  if (code === 3) return { icon: "wCloudy" };
  if (code <= 48) return { icon: "wFog" };
  if (code <= 57) return { icon: "wDrizzle" };
  if (code <= 67) return { icon: "wRain" };
  if (code <= 77) return { icon: "wSnow" };
  if (code <= 82) return { icon: "wShower" };
  if (code <= 86) return { icon: "wSnowShower" };
  return { icon: "wStorm" };
}

/** WMO hava kodunun okura gösterilecek adı. */
export function weatherText(code: number, dict: Dictionary): string {
  return dict.srv[weatherLabel(code).icon];
}

export interface PrayerTimes {
  city: string;
  date: string;
  times: { key: string; time: string }[];
  next: { key: string; time: string } | null;
  /** 36: hesaplama yönteminin adı (kaynak satırı) */
  yontem: string;
  /** 43: yarının imsakı (yatsıdan sonra "sıradaki" için); alınamazsa null */
  yarinImsak: string | null;
}

const ORDER = ["Imsak", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;
const KEYS: Record<string, string> = {
  Imsak: "imsak", Sunrise: "gunes", Dhuhr: "ogle",
  Asr: "ikindi", Maghrib: "aksam", Isha: "yatsi",
};

export async function getPrayerTimes(city: string): Promise<PrayerTimes | null> {
  /* 65: sağlayıcı az önce yanıt vermediyse bekletmeden geç — bkz. lib/soguma.ts */
  if (soguyor("aladhan")) return null;
  try {
    /* 36: yöntem ve ikindi hesabı panelden (Servisler › Namaz vakitleri); yazılmamışsa Diyanet, standart ikindi */
    const ayar = hizmetAyarOku((await getSiteSettings().catch(() => null))?.hizmet_ayar).prayer;
    const url =
      "https://api.aladhan.com/v1/timingsByCity?" +
      new URLSearchParams({ city, country: "Turkey", method: String(ayar.yontem), school: ayar.ikindi === "hanefi" ? "1" : "0" });
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: 3600 } });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) basarisiz("aladhan", retryAfterMs(res.headers.get("retry-after")));
      hizmetYok("Namaz vakti", `aladhan HTTP ${res.status} döndü`);
      return null;
    }
    const j = (await res.json()) as {
      data?: { timings: Record<string, string>; date: { readable: string } };
    };
    basarili("aladhan");
    if (!j.data) return null;

    const times = ORDER.map((k) => ({
      key: KEYS[k],
      time: (j.data!.timings[k] ?? "").slice(0, 5),
    })).filter((x) => x.time);

    const now = new Date().toLocaleTimeString("tr-TR", {
      hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul",
    });
    const next = times.find((x) => x.time > now) ?? null;

    /*
     * 43: yarının imsakı — yatsıdan sonra şerit "sıradaki"yi yarının imsakıyla
     *     gösteriyor (önceden kart gece boyunca hiç çizilmiyordu). Ayrı istek,
     *     aynı önbellek süresi; alınamazsa sayfa bugünün imsakına düşüyor.
     */
    let yarinImsak: string | null = null;
    try {
      const yarin = new Date(Date.now() + 86_400_000);
      const p = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" })
        .formatToParts(yarin);
      const al = (t: string) => p.find((x) => x.type === t)?.value ?? "";
      const yurl = `https://api.aladhan.com/v1/timingsByCity/${al("day")}-${al("month")}-${al("year")}?` +
        new URLSearchParams({ city, country: "Turkey", method: String(ayar.yontem), school: ayar.ikindi === "hanefi" ? "1" : "0" });
      const yr = await fetch(yurl, { signal: AbortSignal.timeout(4000), next: { revalidate: 3600 } });
      if (yr.ok) {
        const yj = (await yr.json()) as { data?: { timings?: Record<string, string> } };
        const v = (yj.data?.timings?.Imsak ?? "").slice(0, 5);
        yarinImsak = /^\d{2}:\d{2}$/.test(v) ? v : null;
      }
    } catch { /* yarının vakti alınamadı: bugünün imsakı kullanılır */ }

    return { city, date: j.data.date.readable, times, next, yontem: namazYontemAdi(ayar.yontem), yarinImsak };
  } catch (e) {
    basarisiz("aladhan");
    servisUlasilmaz("Namaz vakti", "api.aladhan.com", e);
    return null;
  }
}
