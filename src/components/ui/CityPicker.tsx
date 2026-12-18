"use client";
import { useMemo, useState } from "react";
import Icon from "./Icon";
import Tabaka from "./Tabaka";
import { useSozluk } from "@/i18n/SozlukBaglami";

export interface CityOption { slug: string; name: string; plate: number | null }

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
  const [q, setQ] = useState("");

  const liste = useMemo(() => {
    const terim = q.trim().toLocaleLowerCase("tr");
    if (!terim) return cities;
    return cities.filter(
      (c) =>
        c.name.toLocaleLowerCase("tr").includes(terim) ||
        String(c.plate ?? "").startsWith(terim),
    );
  }, [q, cities]);

  return (
    <>
      <div style={{ padding: "12px var(--kb-tabaka-x, 20px)" }}>
        <div style={{ position: "relative" }}>
          <span style={{
            position: "absolute", insetInlineStart: 12, top: "50%",
            transform: "translateY(-50%)", color: "var(--mu)", display: "flex",
          }}>
            <Icon name="searchAlt" size={16} />
          </span>
          <input
            className="field"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            autoFocus={aramaOdak}
            style={{ paddingInlineStart: 38, height: 46, fontSize: 16, borderRadius: 18 }}
          />
        </div>
      </div>

      <div style={{ padding: "0 calc(var(--kb-tabaka-x, 20px) - 14px) 16px" }} aria-busy={yukleniyor || undefined}>
        {yukleniyor && cities.length === 0 ? (
          <div className="kb-liste-bekle" aria-hidden><span /></div>
        ) : liste.length === 0 ? (
          <p style={{ padding: 20, color: "var(--mu)", fontSize: 14, textAlign: "center" }}>
            {emptyText}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {liste.map((c) => {
              const secili = c.slug === current;
              return (
                <li key={c.slug}>
                  <button
                    type="button"
                    aria-pressed={secili}
                    onClick={() => {
                      /* Seçiliye yeniden basmak seçimi kaldırıyor. */
                      onPick(temizlenebilir && secili ? "" : c.slug);
                    }}
                    style={{
                      display: "flex", alignItems: "center", gap: 12, width: "100%",
                      padding: "12px 14px", borderRadius: 18,
                      background: secili ? "var(--s3)" : "transparent",
                      fontSize: 15, fontWeight: secili ? 700 : 500, color: "var(--tx)",
                    }}
                  >
                    {c.plate !== null && (
                      <span style={{
                        minWidth: 30, textAlign: "center", fontSize: 11.5,
                        fontWeight: 800, color: "var(--mu)",
                        background: "var(--s2)", borderRadius: 12, padding: "3px 0",
                      }}>
                        {String(c.plate).padStart(2, "0")}
                      </span>
                    )}
                    <span style={{ flex: 1, textAlign: "start" }}>{c.name}</span>
                    {secili && <Icon name="check" size={16} />}
                  </button>
                </li>
              );
            })}
          </ul>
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
