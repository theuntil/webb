"use client";
import { useMemo, useState } from "react";
import Icon from "./Icon";
import Tabaka from "./Tabaka";
import { useSozluk } from "@/i18n/SozlukBaglami";

export interface CityOption {
  slug: string;
  name: string;
  plate: number | null;
  /** 50: yurt dışı (ülke) — seçicide bayraklı kart olarak en altta */
  yurtdisi?: boolean;
  /** ISO ülke kodu (küçük harf) */
  ulke?: string | null;
  /** Bayrak dosyasının adı (`/assets/flags/<ad>.svg`; sunucu bakıyor). Yoksa genel bayrak simgesi */
  bayrak?: string | null;
}

/**
 * GLOBAL ŞEHİR SEÇİCİ
 *
 * TEK BİLEŞEN, HER YERDE. Kayıt formu, hesap ayarları, hizmet
 * sayfaları, header ve bülten formu aynı bileşeni kullanır.
 * Tasarımı değiştirmek istediğinde yalnızca burayı değiştirirsin.
 *
 * Cihazın kendi `<select>` menüsü kullanılmıyordu çünkü her
 * platformda farklı görünüyor ve 81 il arasında arama yapılamıyor.
 *
 * Pencerenin kabuğu `Tabaka` bileşeninde: masaüstünde ORTADA kart,
 * mobilde ALTTAN kayan tabaka. Kabuk ortak, içerik burada.
 *
 * ┌─ ÇOKLU SEÇİM KİPİ KALDIRILDI ⚠️ ───────────────────────────┐
 * │ Bülten en fazla ÜÇ il alıyordu; kural TEK İL'e indi, yani  │
 * │ `cok`, `secili`, `hepsiEtiket`, `bitirEtiket`, `enFazla`   │
 * │ alanlarının tek kullanıcısı kalmadı. Kullanılmayan kip     │
 * │ bırakmak, ileride birinin onu yeniden açıp iki ayrı seçim  │
 * │ davranışıyla uğraşması demekti.                             │
 * │                                                              │
 * │ ⚠ "TÜM TÜRKİYE" SATIRI DA YOK. Şehir seçmemek zaten        │
 * │   "tüm Türkiye" demek; iki ayrı yoldan aynı şeyi anlatmak  │
 * │   okuru "hangisi?" diye düşündürüyordu. Seçimi kaldırmak   │
 * │   için seçili ilin üstüne basmak yetiyor (aşağıda).        │
 * └────────────────────────────────────────────────────────────┘
 */
/**
 * ŞEHİR LİSTESİ — arama kutusu ve iller, KABUKSUZ.
 *
 * `CityPickerSheet` bunu `Tabaka` içinde gösteriyor; bülten
 * penceresi (42) kendi içinde ikinci sayfa olarak. Tasarım tek
 * yerde kalsın diye liste ayrı bileşen.
 *
 * ⚠ ARAMA METNİ BURADA: liste her açılışta yeniden kuruluyor
 *   (Tabaka kapanınca içeriği kaldırıyor), arama boş başlıyor.
 */
export function SehirListesi({
  cities, current, onPick, searchPlaceholder, emptyText, temizlenebilir,
  aramaOdak = true, yukleniyor,
}: {
  cities: CityOption[];
  current: string | null;
  /** Seçilen ilin slug'ı; `temizlenebilir` iken seçili ile basılırsa "" */
  onPick: (slug: string) => void;
  searchPlaceholder: string;
  emptyText: string;
  temizlenebilir?: boolean;
  /** Açılışta odak arama kutusuna (telefonda klavye açılmasın diye kapatılabiliyor) */
  aramaOdak?: boolean;
  /** Liste henüz gelmediyse "sonuç yok" yerine bekleme işareti */
  yukleniyor?: boolean;
}) {
  const d = useSozluk();
  const [q, setQ] = useState("");

  /*
   * ┌─ 50: İLLER SATIR, ÜLKELER BAYRAKLI KART ⚠️ ───────────────────┐
   * │ Plaka rozetleri kalktı (okur ili adıyla arıyor; plakayla arama │
   * │ yine çalışıyor). Ülkeler en altta, satırda üç bayraklı kart.   │
   * │ Bayrak dosyası olmayan ülkede genel bayrak simgesi.             │
   * └──────────────────────────────────────────────────────────────────┘
   */
  const { iller, ulkeler } = useMemo(() => {
    const terim = q.trim().toLocaleLowerCase("tr");
    const uyan = !terim ? cities : cities.filter(
      (c) =>
        c.name.toLocaleLowerCase("tr").includes(terim) ||
        /* plakayla arama ("59", "05") — rozet görünmese de çalışıyor */
        (c.plate !== null && /^\d+$/.test(terim) && String(c.plate).startsWith(terim.replace(/^0+(?=\d)/, ""))),
    );
    const yurtdisi = (c: CityOption) => c.yurtdisi ?? c.plate === null;
    return {
      iller: uyan.filter((c) => !yurtdisi(c)),
      ulkeler: uyan.filter(yurtdisi),
    };
  }, [q, cities]);

  const sec = (c: CityOption) => {
    /* Seçiliye yeniden basmak seçimi kaldırıyor. */
    onPick(temizlenebilir && c.slug === current ? "" : c.slug);
  };

  return (
    <>
      <div className="kb-sehir-arama">
        <span className="kb-sehir-arama-simge" aria-hidden>
          <Icon name="searchAlt" size={16} />
        </span>
        <input
          className="field"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          autoFocus={aramaOdak}
        />
      </div>

      <div className="kb-sehir-liste" aria-busy={yukleniyor || undefined}>
        {yukleniyor && cities.length === 0 ? (
          <div className="kb-liste-bekle" aria-hidden><span /></div>
        ) : iller.length === 0 && ulkeler.length === 0 ? (
          <p className="kb-sehir-bos">{emptyText}</p>
        ) : (
          <>
            {iller.length > 0 && (
              <>
                {ulkeler.length > 0 && <h3 className="kb-sehir-bolum">{d.konum.iller}</h3>}
                <ul className="kb-il-liste">
                  {iller.map((c) => {
                    const secili = c.slug === current;
                    return (
                      <li key={c.slug}>
                        <button type="button" className="kb-il-satir" aria-pressed={secili} onClick={() => sec(c)}>
                          <span className="kb-il-ad">{c.name}</span>
                          {secili && <Icon name="check" size={17} strokeWidth={2} />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {ulkeler.length > 0 && (
              <>
                <h3 className="kb-sehir-bolum">{d.konum.ulkeler}</h3>
                <ul className="kb-ulke-izgara">
                  {ulkeler.map((c) => {
                    const secili = c.slug === current;
                    const bayrak = c.bayrak && /^[a-z0-9-]{2,40}$/.test(c.bayrak) ? c.bayrak : null;
                    return (
                      <li key={c.slug}>
                        <button type="button" className="kb-ulke-kart" aria-pressed={secili} onClick={() => sec(c)}>
                          <span className="kb-ulke-bayrak" aria-hidden>
                            {bayrak
                              ? <img src={`/assets/flags/${bayrak}.svg`} alt="" loading="lazy" decoding="async" />
                              : <Icon name="flag" size={18} strokeWidth={1.8} />}
                          </span>
                          <span className="kb-ulke-ad">{c.name}</span>
                          {secili && (
                            <span className="kb-ulke-secili" aria-hidden><Icon name="check" size={13} strokeWidth={2.4} /></span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}

/**
 * ┌─ 42: SEÇİNCE KAYARAK KAPANIYOR ⚠️ ─────────────────────────┐
 * │ Eskiden il seçilince `onClose` doğrudan çağrılıyordu;       │
 * │ pencere bir karede yok oluyordu. Seçim hemen işleniyor,     │
 * │ pencere Tabaka'nın kendi kapanışıyla (240 ms) iniyor.       │
 * └────────────────────────────────────────────────────────────┘
 */
export function CityPickerSheet({
  open, onClose, cities, current, onPick, title, searchPlaceholder, emptyText,
  temizlenebilir,
}: {
  open: boolean;
  onClose: () => void;
  cities: CityOption[];
  current: string | null;
  onPick: (slug: string) => void;
  title: string;
  searchPlaceholder: string;
  emptyText: string;
  /**
   * Seçili ile yeniden basınca seçim kalkıyor ve `onPick("")`
   * gidiyor.
   *
   * ⚠ VARSAYILAN KAPALI: sitenin şehri (header, hizmetler) boş
   *   kalamaz — orada okur bir ile basıp yanlışlıkla seçimi
   *   silerse sayfa şehirsiz kalırdı. Bülten formunda ise şehir
   *   isteğe bağlı, orada açık.
   */
  temizlenebilir?: boolean;
}) {
  return (
    <Tabaka acik={open} kapat={onClose} baslik={title}>
      {(kapan) => (
        <SehirListesi
          cities={cities}
          current={current}
          onPick={(slug) => { onPick(slug); kapan(); }}
          searchPlaceholder={searchPlaceholder}
          emptyText={emptyText}
          temizlenebilir={temizlenebilir}
        />
      )}
    </Tabaka>
  );
}

/**
 * ŞEHİR ALANI
 *
 * Form içinde kullanılan hazır alan: etiket + seçili şehri
 * gösteren düğme + seçici. Her formda ayrı ayrı state yönetmek
 * yerine bu kullanılır.
 */
export default function CityField({
  label, value, cities, onChange, hint,
  title, searchPlaceholder, emptyText, gorunum,
}: {
  label: string;
  value: string | null;
  cities: CityOption[];
  onChange: (slug: string) => void;
  hint?: string;
  /** 43: "akis" → giriş/kayıt akışındaki alanlarla aynı görünüm (etiket ve 56 px alan) */
  gorunum?: "akis";
  /*
   * ⚠ VARSAYILANLAR GÖVDEDE, İMZADA DEĞİL.
   * Eskiden imzada sabit Türkçe metinlerdi. Sözlük bir kancadan
   * geldiği için parametre varsayılanı olarak yazılamıyor;
   * verilmediğinde gövdede sözlükten dolduruluyor. Prop'lar
   * isteğe bağlı kaldı — çağıran yerlerin değişmesi gerekmiyor.
   */
  title?: string;
  searchPlaceholder?: string;
  emptyText?: string;
}) {
  const d = useSozluk();
  const [open, setOpen] = useState(false);
  const selected = cities.find((c) => c.slug === value);

  const baslik = title ?? d.srv.pickCity;
  const aramaIpucu = searchPlaceholder ?? d.srv.searchCity;
  const bosMetin = emptyText ?? d.srv.noResult;

  const akis = gorunum === "akis";

  return (
    <div className={akis ? "kb-akis-alan" : undefined}>
      {akis ? (
        <span className="kb-akis-etiket">{label}</span>
      ) : (
        <span style={{
          display: "block", fontSize: 12.5, fontWeight: 600,
          color: "var(--mu)", marginBottom: 7,
        }}>{label}</span>
      )}

      <button
        type="button"
        onClick={() => setOpen(true)}
        className={akis ? "field kb-akis-girdi kb-akis-sehir" : undefined}
        data-bos={akis && !selected ? "1" : undefined}
        aria-haspopup="dialog"
        style={akis ? undefined : {
          display: "flex", alignItems: "center", gap: 10, width: "100%",
          height: 52, padding: "0 14px", borderRadius: 18,
          background: "var(--s1)", border: "1px solid var(--bd-alan)",
          color: "var(--tx)", fontSize: 16, fontWeight: 500,
          textAlign: "start",
        }}
      >
        <Icon name="pin" size={16} />
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selected?.name ?? baslik}
        </span>
        <Icon name="chevronRight" size={15} />
      </button>

      {hint && (
        <span style={{ display: "block", fontSize: 12, color: "var(--mu)", marginTop: 6 }}>
          {hint}
        </span>
      )}

      <CityPickerSheet
        open={open}
        onClose={() => setOpen(false)}
        cities={cities}
        current={value}
        onPick={onChange}
        title={baslik}
        searchPlaceholder={aramaIpucu}
        emptyText={bosMetin}
      />
    </div>
  );
}
