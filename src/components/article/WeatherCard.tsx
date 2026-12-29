import { getWeather, weatherLabel, type Weather } from "@/lib/services";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/get-dictionary";

/**
 * Haberin ŞEHRİNİN havası.
 *
 * Ankara'daki bir okur Trabzon haberini açtığında Trabzon'un
 * havasını görür — sayfa neredeyse o yerin bağlamını taşımalı.
 * Okurun kendi konumu istenmiyor, izin de sorulmuyor.
 */
export default async function WeatherCard({
  city, lat, lon, dict, preloaded,
}: {
  city: string;
  lat?: number | null;
  lon?: number | null;
  dict: Dictionary;
  /** Sayfa zaten çektiyse tekrar istek atma */
  preloaded?: Weather | null;
}) {
  // Servis yanıt vermezse kutu yok (uydurma değer gösterilmez).
  const w = preloaded ?? (await getWeather(city, lat, lon));
  if (!w) return null;

  const label = weatherLabel(w.code);
  /* 54: sade — yalnız sonraki üç gün (en yüksek / en düşük satırı yok) */
  const gunler = w.daily.slice(0, 3);

  /*
   * 54 · DAR ALANDA MİNİ (telefonda haberin altında ikişerli dizilim): kart kendi genişliğine bakıyor
   * (`.kb-hk` kapsayıcı) — hissedilen/nem satırı gizli, derece ve üç gün sığacak ölçüde
   * (globals.css › .kb-hk). Başlıkta yalnız il adı; ekran okuyucu tam adı `aria-label`dan duyuyor.
   */
  return (
    <aside className="kb-hk" data-hava-kart aria-label={`${dict.services.weather} · ${w.city}`}>
      <div data-hava-baslik className="eyebrow muted kb-hk-sehir">{w.city}</div>

      <div className="kb-hk-simdi">
        <span data-hava-ikon className="kb-hk-ikon" aria-hidden>
          <Icon name={label.icon} size={38} strokeWidth={1.4} />
        </span>
        <div className="kb-hk-yazi">
          <div data-hava-derece className="kb-hk-derece">{w.temp}°</div>
          <div data-hava-detay className="muted kb-hk-detay">
            {dict.services.feelsLike} {w.feels}° · {dict.services.humidity} %{w.humidity}
          </div>
        </div>
      </div>

      {/*
        Günlük tahmin şeridi.

        ⚠ `data-hava-gunler` CSS için TUTAMAK.
        Şehir sayfasında bu kart mobilde en üste alınıyor ve
        orada tam boy yer kaplıyordu; bu şerit CSS ile
        gizleniyor. İşaret olmadan gizlemenin güvenli bir yolu
        yoktu — sınıf adları üretilmiş olabilir.
      */}
      {gunler.length > 0 && (
        <div data-hava-gunler className="kb-hk-gunler">
          {gunler.map((d) => (
            <div key={d.date} className="kb-hk-gun">
              <span className="kb-hk-gun-ad">
                {new Date(d.date).toLocaleDateString("tr-TR", { weekday: "short" })}
              </span>
              <span className="kb-hk-gun-ikon" aria-hidden>
                <Icon name={weatherLabel(d.code).icon} size={18} strokeWidth={1.5} />
              </span>
              <span className="kb-hk-gun-derece">{d.high}°</span>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
