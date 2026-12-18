import Icon, { type IconName } from "@/components/ui/Icon";
import { getPrayerTimes } from "@/lib/services";
import type { Dictionary } from "@/i18n/get-dictionary";

/* ══════════════════════════════════════════════════════════════
   NAMAZ VAKİTLERİ KARTI

   Haber sayfasının yan sütununda, hava durumunun altında.
   Aynı görsel dili kullanıyor: kart, üst etiket, büyük vurgu.

   ┌─ İKON SEÇİMİ ⚠️ ──────────────────────────────────────────┐
   │ Her vakit günün farklı bir anını gösteriyor; ikon buna    │
   │ uymalı, yoksa yanlış bilgi verir:                          │
   │                                                              │
   │   İmsak   → ay      (gün doğmadan önce, karanlık)         │
   │   Güneş   → güneş   (gün doğuşu)                           │
   │   Öğle    → güneş   (en tepede)                            │
   │   İkindi  → parçalı (güneş alçalıyor)                      │
   │   Akşam   → bulutlu (gün batıyor)                          │
   │   Yatsı   → ay      (gece)                                 │
   │                                                              │
   │ İkon seti gün doğumu/batımı simgesi taşımıyor; en yakın    │
   │ anlamı veren mevcut ikonlar seçildi.                        │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/*
 * ┌─ VAKİT ADLARI HAM ANAHTAR OLARAK ÇIKIYORDU ⚠️ (43) ─────────┐
 * │ `getPrayerTimes` vakitleri zaten sözlük anahtarıyla veriyor │
 * │ (imsak, gunes, ogle…); bu kart ise Aladhan adlarını         │
 * │ (Imsak, Sunrise…) arıyordu → eşleşme yok, kartta "gunes",   │
 * │ "ogle" yazıyordu ve ikon hep varsayılandı. Tek harita artık │
 * │ sözlük anahtarlarında.                                       │
 * └──────────────────────────────────────────────────────────────┘
 */
const VAKITLER = ["imsak", "gunes", "ogle", "ikindi", "aksam", "yatsi"] as const satisfies readonly (keyof Dictionary["services"])[];
type Vakit = (typeof VAKITLER)[number];

const VAKIT_IKON: Record<Vakit, IconName> = {
  imsak:  "moon",
  gunes:  "sun",
  ogle:   "sun",
  ikindi: "wPartly",
  aksam:  "wCloudy",
  yatsi:  "moon",
};

function vakitMi(key: string): key is Vakit {
  return (VAKITLER as readonly string[]).includes(key);
}

/** Vakit anahtarının o dildeki adı; tanınmayan anahtar olduğu gibi */
function vakitAdi(key: string, dict: Dictionary): string {
  return vakitMi(key) ? dict.services[key] : key;
}

/**
 * "HH:MM" biçimindeki vakte kalan süre.
 *
 * ⚠ SUNUCUDA HESAPLANIYOR ve sayfa saatte bir yenileniyor.
 * Dakika dakika doğru olması gerekmiyor; "2 sa 15 dk" gibi
 * bir yaklaşıklık okur için yeterli ve istemci JavaScript'i
 * gerektirmiyor.
 */
function kalanSure(hhmm: string, dict: Dictionary): string | null {
  const [s, d] = hhmm.split(":").map(Number);
  if (!Number.isFinite(s) || !Number.isFinite(d)) return null;

  /*
   * ⚠ İSTANBUL SAATİYLE (43). Vakitler Türkiye saatinde; sunucu çoğu
   * kurulumda UTC çalışıyor ve `setHours` sunucunun saatini kullandığı
   * için kalan süre üç saat kayıyordu.
   */
  const parca = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Istanbul",
  }).formatToParts(new Date());
  const simdiDk = Number(parca.find((p) => p.type === "hour")?.value ?? 0) * 60
    + Number(parca.find((p) => p.type === "minute")?.value ?? 0);
  let dk = s * 60 + d - simdiDk;
  /* Vakit geçmişse ertesi güne ait demektir */
  if (dk <= 0) dk += 24 * 60;

  if (dk < 1) return dict.services.soon;
  if (dk < 60) return `${dk} dk`;

  const saat = Math.floor(dk / 60);
  const kalanDk = dk % 60;
  return kalanDk === 0 ? `${saat} sa` : `${saat} sa ${kalanDk} dk`;
}

export default async function PrayerCard({
  city, dict,
}: {
  city: string;
  dict: Dictionary;
}) {
  const veri = await getPrayerTimes(city).catch(() => null);

  /* Veri yoksa kart hiç basılmıyor — boş kutu güven kaybettirir */
  if (!veri || veri.times.length === 0) return null;

  const sonraki = veri.next ?? veri.times[0];
  if (!sonraki) return null;

  const kalan = kalanSure(sonraki.time, dict);
  const ikon: IconName = vakitMi(sonraki.key) ? VAKIT_IKON[sonraki.key] : "mosque";

  return (
    <aside
      style={{
        border: "1px solid var(--bd-kart)", borderRadius: 22,
        background: "var(--s1)", padding: 22,
      }}
    >
      <div className="eyebrow muted" style={{ marginBottom: 10 }}>
        {dict.services.prayer} · {veri.city}
      </div>

      {/* ---- Sıradaki vakit ---- */}
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{
          display: "grid", placeItems: "center", flexShrink: 0,
          width: 52, height: 52, borderRadius: 18,
          background: "var(--s2)", color: "var(--tx)",
        }}>
          <Icon name={ikon} size={28} strokeWidth={1.4} />
        </span>

        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, color: "var(--mu)", fontWeight: 600 }}>
            {dict.services.until.replace(
              "{name}", vakitAdi(sonraki.key, dict))}
          </div>
          {/* Vurgulu ve büyük — kartın asıl bilgisi */}
          <div style={{
            fontSize: 28, fontWeight: 800, lineHeight: 1.1,
            letterSpacing: "-.02em", marginTop: 2,
          }}>
            {kalan ?? sonraki.time}
          </div>
        </div>
      </div>

      {/* ---- Günün tüm vakitleri ---- */}
      <div style={{
        display: "grid", gap: 6, marginTop: 14,
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
      }}>
        {veri.times.map((v) => {
          const aktif = v.key === sonraki.key;
          return (
            <div
              key={v.key}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center",
                gap: 3, padding: "9px 4px", borderRadius: 14,
                background: aktif ? "var(--s3)" : "var(--s2)",
                border: aktif ? "1px solid var(--bd)" : "1px solid transparent",
              }}
            >
              <span style={{
                fontSize: 10.5, fontWeight: 700, color: "var(--mu)",
                letterSpacing: ".02em",
              }}>
                {vakitAdi(v.key, dict)}
              </span>
              <span style={{
                fontSize: 13.5, fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
              }}>
                {v.time}
              </span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
