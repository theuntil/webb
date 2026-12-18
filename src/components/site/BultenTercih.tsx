"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { bultenYolu } from "@/lib/bulten-yol";
import { CityPickerSheet, type CityOption } from "@/components/ui/CityPicker";
import KategoriSecici, { type KategoriSecenek } from "@/components/ui/KategoriSecici";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Locale } from "@/i18n/config";

/* ══════════════════════════════════════════════════════════════
   BÜLTEN TERCİHLERİ

   Maildeki bağlantıdan açılıyor; oturum YOK. Tek kimlik
   `confirm_token` ve o da yalnızca abonenin kendi postasında.
   Okuma/yazma `newsletter_tercih_oku` / `newsletter_tercih_yaz`
   üzerinden: jeton tutmazsa iki fonksiyon da hiçbir şey
   döndürmüyor, tabloya doğrudan erişim yok.
   ══════════════════════════════════════════════════════════════ */

/*
 * ┌─ ÜÇ İL DEĞİL, TEK İL ⚠️ ───────────────────────────────────┐
 * │ Sınır 3'ten 1'e indi ve bununla birlikte çoklu seçim       │
 * │ tamamen kalktı: sayaç, "en fazla 3" notu, "Tüm Türkiye"    │
 * │ satırı ve soluk satır mantığı. Bir ilden fazlası seçilince │
 * │ okur "hangisi ağır basıyor?" diye düşünüyordu; tek il      │
 * │ sorulacak bir şey bırakmıyor.                               │
 * │                                                              │
 * │ ⚠ SON SÖZ YİNE SQL'İN (YAMA 270): `newsletter_tercih_yaz`  │
 * │   gelen listeyi 1'e kırpıyor. Buradaki tekillik arayüz      │
 * │   için; doğrudan API'ye giden bir istemci için değil.       │
 * │                                                              │
 * │ ⚠ ESKİ ÇOK ŞEHİRLİ ABONELER BOZULMUYOR: yama eski satırlara│
 * │   dokunmuyor. Bu ekranda ilk ili gösteriyoruz; okur kaydet  │
 * │   dediğinde seçim tekilleşiyor.                             │
 * └────────────────────────────────────────────────────────────┘
 */

interface Il { id: string; slug: string; name: string; plate_code: number | null }
interface Kategori { id: string; slug: string; name: string }

interface Tercih {
  bulundu: boolean;
  eposta?: string;
  ad?: string | null;
  onayli?: boolean;
  cikti?: boolean;
  sehir_ids?: string[];
  kategori_ids?: string[];
  siklik?: string;
  son_dakika?: boolean;
  min_onem?: number;
  gonderim_saati?: number;
  haftanin_gunu?: number;
}

export default function BultenTercih({
  locale, dict, token,
}: {
  locale: Locale;
  dict: Dictionary;
  token: string;
}) {
  const t = dict.bulten;

  const [yukleniyor, setYukleniyor] = useState(true);
  const [bulundu, setBulundu] = useState(false);
  const [eposta, setEposta] = useState("");

  const [sehirIds, setSehirIds] = useState<string[]>([]);
  const [iller, setIller] = useState<Il[]>([]);
  const [secAcik, setSecAcik] = useState(false);
  const [kategoriler, setKategoriler] = useState<Kategori[]>([]);
  const [katIds, setKatIds] = useState<string[]>([]);
  const [katAcik, setKatAcik] = useState(false);
  /** Abone çıkmış; tercih yerine "tekrar abone ol" ekranı. */
  const [cikti, setCikti] = useState(false);
  const [geriDonuyor, setGeriDonuyor] = useState(false);
  const [siklik, setSiklik] = useState("gunluk");
  const [sonDakika, setSonDakika] = useState(true);
  const [saat, setSaat] = useState(8);
  const [gun, setGun] = useState(1);

  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [mesaj, setMesaj] = useState("");

  useEffect(() => {
    let iptal = false;
    void (async () => {
      const sb = supabaseBrowser();
      /*
       * ⚠ İL LİSTESİ BURADA DEĞİL, SEÇİCİ AÇILINCA ÇEKİLİYOR.
       *   81 satır küçük ama okurların çoğu seçiciyi hiç
       *   açmıyor; her açılışta fazladan bir istek atmanın
       *   karşılığı yok. Kategori listesi ise hiç çekilmiyor:
       *   bu ekranda kategori seçimi yok.
       */
      const tercih = await sb.rpc("newsletter_tercih_oku", { p_token: token });
      if (iptal) return;

      const d = tercih.data as Tercih | null;
      if (d?.bulundu) {
        setBulundu(true);
        setCikti(Boolean(d.cikti));
        setEposta(d.eposta ?? "");
        setSehirIds(d.sehir_ids ?? []);
        setKatIds(d.kategori_ids ?? []);
        setSiklik(d.siklik ?? "gunluk");
        setSonDakika(d.son_dakika ?? true);
        setSaat(d.gonderim_saati ?? 8);
        setGun(d.haftanin_gunu ?? 1);
      }
      setYukleniyor(false);
    })();
    return () => { iptal = true; };
  }, [token]);

  /*
   * İl listesi iki durumda çekiliyor: seçici açıldığında ya da
   * okurun zaten seçili ili varsa.
   *
   * ⚠ İKİNCİSİ ŞART. Yalnızca seçici açılınca çekiliyordu ve
   *   satırda "2 il seçili" yazıyordu — hangi iller olduğu
   *   görünmüyordu. Okur adları görmek için seçiciyi açmak
   *   zorunda kalıyordu.
   */
  useEffect(() => {
    if ((!secAcik && sehirIds.length === 0) || iller.length > 0) return;
    let iptal = false;
    void (async () => {
      const { data } = await supabaseBrowser()
        .from("public_iller").select("id,slug,name,plate_code");
      if (!iptal && data) setIller(data as Il[]);
    })();
    return () => { iptal = true; };
  }, [secAcik, iller.length, sehirIds.length]);

  /*
   * Kategori listesi de aynı kuralla: seçici açıldığında ya da
   * okurun zaten seçili kategorisi varsa. İkincisi olmadan satır
   * "2 kategori" yazar, hangileri olduğu görünmezdi.
   */
  useEffect(() => {
    if ((!katAcik && katIds.length === 0) || kategoriler.length > 0) return;
    let iptal = false;
    void (async () => {
      const { data } = await supabaseBrowser()
        .from("public_categories").select("id,slug,name").order("sort_order");
      if (!iptal && data) setKategoriler(data as Kategori[]);
    })();
    return () => { iptal = true; };
  }, [katAcik, kategoriler.length, katIds.length]);

  const secenekler: CityOption[] = useMemo(
    () => iller.map((i) => ({ slug: i.id, name: i.name, plate: i.plate_code })),
    [iller],
  );

  const katSecenekleri: KategoriSecenek[] = useMemo(
    () => kategoriler.map((k) => ({ id: k.id, slug: k.slug, ad: k.name })),
    [kategoriler],
  );

  /** ⚠ TEK İL: dizinin ilk öğesi; eski çok şehirli kayıtlar da okunabilsin. */
  const seciliIlId = sehirIds[0] ?? null;
  const seciliIlAdi = useMemo(
    () => iller.find((i) => i.id === seciliIlId)?.name ?? null,
    [seciliIlId, iller],
  );

  const seciliKatAdlari = useMemo(
    () => katIds
      .map((id) => kategoriler.find((k) => k.id === id)?.name)
      .filter((x): x is string => Boolean(x)),
    [katIds, kategoriler],
  );

  /*
   * ⚠ SEÇİCİ KİMLİKLE ÇALIŞIYOR, SLUG İLE DEĞİL.
   *   `CityPickerSheet` anahtar olarak `slug` alanını kullanıyor;
   *   buraya `id` konuluyor çünkü `newsletter_tercih_yaz` uuid
   *   bekliyor. Araya bir eşleme koymak, listeyi henüz
   *   çekmediğimiz anda kaydetmeyi bozardı.
   */
  function ilCevir(id: string) {
    /* Boş dize: seçiliye yeniden basıldı, seçim kalkıyor. */
    setSehirIds(id === "" ? [] : [id]);
  }

  /** Çıkmış aboneyi geri aç; başarılıysa tercihler kendiliğinden açılır. */
  async function tekrarAbone() {
    setGeriDonuyor(true);
    const { data, error } = await supabaseBrowser()
      .rpc("newsletter_geri_al", { p_token: token });
    setGeriDonuyor(false);
    if (error || data !== true) { setMesaj(dict.common.error); return; }
    setCikti(false);
    setMesaj(t.tekrarAcildi);
  }

  const gunler = useMemo(() => [
    t.pazartesi, t.sali, t.carsamba, t.persembe, t.cuma, t.cumartesi, t.pazar,
  ], [t]);

  async function kaydet() {
    setKaydediliyor(true);
    setMesaj("");
    /*
     * ⚠ ŞEHİRLER ARTIK HER KAYITTA GÖNDERİLİYOR.
     *   Ekranda seçici yokken `null` gönderiliyordu ("dokunma")
     *   çünkü boş dizi "hepsini temizle" demek ve okurun eski
     *   seçimi silinirdi. Seçici geri geldiğine göre ekrandaki
     *   liste artık doğrunun kendisi.
     *
     *   ⚠ KATEGORİLER DE ARTIK GÖNDERİLİYOR. Önce `null`du
     *   ("dokunma") çünkü bu ekranda kategori seçimi yoktu ve
     *   boş dizi panelden gelen tercihi silerdi. Seçim ekrana
     *   geldiğine göre buradaki liste artık doğrunun kendisi.
     */
    const { data, error } = await supabaseBrowser().rpc("newsletter_tercih_yaz", {
      p_token: token,
      p_sehir_ids: sehirIds,
      p_kategori_ids: katIds,
      p_siklik: siklik,
      p_son_dakika: sonDakika,
      p_saat: saat,
      p_gun: gun,
    });
    setKaydediliyor(false);
    setMesaj(error || data !== true ? dict.common.error : t.tercihKaydedildi);
  }

  if (yukleniyor) {
    return <p className="muted" style={{ padding: "60px var(--gut)", textAlign: "center" }}>
      {t.yukleniyor}
    </p>;
  }

  if (!bulundu) {
    return <p className="muted" style={{ padding: "60px var(--gut)", textAlign: "center" }}>
      {t.onayHata}
    </p>;
  }

  /*
   * ┌─ ÇIKMIŞ ABONEYE TERCİH EKRANI GÖSTERİLMİYOR ⚠️ ───────────┐
   * │ Önce tercihler açılıyordu: okur saatini, sıklığını        │
   * │ ayarlıyor, "Kaydet"e basıyor ve hiçbir mail gelmiyordu —  │
   * │ çünkü zaten abonelikten çıkmıştı ve bunu hiçbir yerde     │
   * │ görmüyordu. Önce durum, sonra ayar.                        │
   * │                                                              │
   * │ ⚠ GERİ DÖNÜNCE TERCİHLER KENDİLİĞİNDEN AÇILIYOR: ayrı bir │
   * │   sayfa yüklemesi yok, `cikti` false oluyor ve aşağıdaki   │
   * │   ekran yerine geçiyor.                                      │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (cikti) {
    return (
      <div style={{
        background: "var(--s1)", border: "1px solid var(--bd-kart)",
        borderRadius: 28, padding: "36px 26px 28px", textAlign: "center",
      }}>
        <span style={{
          width: 68, height: 68, borderRadius: 999, margin: "0 auto 20px",
          display: "grid", placeItems: "center",
          background: "var(--s2)", color: "var(--mu)",
        }}>
          <Icon name="mail" size={30} />
        </span>

        <h1 style={{ fontSize: 23, fontWeight: 800, letterSpacing: "-.02em", lineHeight: 1.25 }}>
          {t.cikmisBaslik}
        </h1>
        <p style={{ fontSize: 14.5, color: "var(--mu)", marginTop: 10, lineHeight: 1.6 }}>
          {t.cikmisMetin}
        </p>
        <p style={{ fontSize: 13.5, marginTop: 10, overflowWrap: "anywhere" }}>{eposta}</p>

        <button
          onClick={() => void tekrarAbone()}
          disabled={geriDonuyor}
          className="btn-pill"
          style={{ width: "100%", minHeight: 50, marginTop: 24 }}
        >
          {geriDonuyor ? t.gonderiliyor : t.tekrarAbone}
        </button>

        {mesaj && (
          <p role="status" style={{
            fontSize: 13, marginTop: 12, color: "var(--dn)",
          }}>{mesaj}</p>
        )}
      </div>
    );
  }

  return (
    <>
      {/*
        ┌─ BAŞLIK KARTI ⚠️ ─────────────────────────────────────┐
        │ Okur bu sayfaya maildeki bağlantıdan, oturum açmadan  │
        │ geliyor. İlk sorduğu şey "doğru hesap mı": adres       │
        │ başlığın altında küçük gri bir satır değil, kartın     │
        │ kendisi.                                                │
        └──────────────────────────────────────────────────────────┘
      */}
      {/*
        ⚠ BAŞLIK KART DEĞİL ARTIK. Kabuk zaten logoyu ve ortalamayı
          veriyor; üstte ikinci bir çerçeve ekranın yüksekliğini
          boşuna yiyor ve sayfayı kaydırmaya zorluyordu.
      */}
      <header style={{ marginBottom: 14, textAlign: "center" }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-.025em" }}>
          {t.tercihBaslik}
        </h1>
        <p style={{
          fontSize: 13.5, marginTop: 6, color: "var(--mu)",
          overflowWrap: "anywhere",
        }}>{eposta}</p>
      </header>

      <Kart>
        <Satir baslik={t.siklik}>
          <Segment
            secili={siklik}
            sec={setSiklik}
            secenekler={[
              { deger: "gunluk", etiket: t.siklikGunluk },
              { deger: "haftalik", etiket: t.siklikHaftalik },
            ]}
          />
        </Satir>

        <Satir baslik={t.saat}>
          <select
            className="field"
            value={saat}
            onChange={(e) => setSaat(Number(e.target.value))}
            style={{ width: 128, textAlign: "center" }}
          >
            {Array.from({ length: 24 }, (_, i) => (
              <option key={i} value={i}>{String(i).padStart(2, "0")}:00</option>
            ))}
          </select>
        </Satir>

        {siklik === "haftalik" && (
          <Satir baslik={t.gun}>
            <select
              className="field"
              value={gun}
              onChange={(e) => setGun(Number(e.target.value))}
              style={{ width: 146 }}
            >
              {gunler.map((g, i) => <option key={g} value={i + 1}>{g}</option>)}
            </select>
          </Satir>
        )}

        {/*
          ⚠ ONAY KUTUSU DEĞİL ANAHTAR. Çıplak `<input type=checkbox>`
            telefonda 18 piksellik bir hedef; satırın tamamı
            tıklanabilir bir anahtar satırı oldu.
        */}
        <Anahtar
          baslik={t.sonDakika}
          acik={sonDakika}
          degistir={() => setSonDakika((v) => !v)}
          son
        />
      </Kart>

      {/*
        ┌─ ŞEHİR VE KATEGORİ: İKİ SATIR, İKİ PENCERE ⚠️ ────────┐
        │ Önce burada 81 illik bir çip listesi vardı ve ekranın │
        │ yarısını kaplıyordu; sonra tamamen kaldırıldı ve okur │
        │ seçtiği ili DEĞİŞTİREMEZ oldu. Şimdi iki satır: ne    │
        │ seçili olduğu yazıyor, listeler pencerede açılıyor.    │
        │                                                          │
        │ ⚠ KATEGORİ SEÇİMİ BURAYA YENİ GELDİ. Abone olurken     │
        │   seçilebiliyordu ama sonradan değiştirmenin hiçbir    │
        │   yolu yoktu; tercih ekranının işi tam olarak bu.      │
        │                                                          │
        │ ⚠ "Tüm Türkiye"/"Tüm kategoriler" birer SEÇENEK değil, │
        │   seçim yapılmadığında yazan DURUM. Listede böyle bir  │
        │   satır yok — seçmemek zaten odur.                     │
        └──────────────────────────────────────────────────────────┘
      */}
      <Kart>
        <SecimSatiri
          ikon="pin"
          baslik={t.sehirler}
          deger={seciliIlAdi ?? t.sehirHepsi}
          dolu={Boolean(seciliIlId)}
          ac={() => setSecAcik(true)}
          etiket={t.sehirDegistir}
        />
        <SecimSatiri
          ikon="grid"
          baslik={t.kategoriSec}
          deger={
            katIds.length === 0
              ? t.kategoriHepsi
              : (seciliKatAdlari.length > 0
                ? seciliKatAdlari.join(" · ")
                : t.kategoriAdet.replace("{n}", String(katIds.length)))
          }
          dolu={katIds.length > 0}
          ac={() => setKatAcik(true)}
          etiket={t.sehirDegistir}
          son
        />
      </Kart>

      {/*
        ⚠ ÇIKIŞ, KAYDET'İN YANINDA DEĞİL. İkisi yan yana duran
          iki düğmeydi ve yanlışlıkla çıkmak bir piksel meselesiydi.
          Çıkış artık kaydet şeridinin üstünde sessiz bir bağlantı.
      */}
      <div style={{ textAlign: "center", margin: "22px 0 8px" }}>
        <a
          href={bultenYolu(locale, "bulten-cikis", token)}
          style={{
            fontSize: 13.5, color: "var(--mu)",
            textDecoration: "underline", textUnderlineOffset: 3,
          }}
        >{t.cikisYap}</a>
      </div>

      {/*
        ┌─ KAYDET ŞERİDİ EKRANIN ALTINA YAPIŞIK ⚠️ ─────────────┐
        │ `position: sticky; bottom: 0` — `fixed` DEĞİL.         │
        │ `fixed` ekranın altına çiviler ve kabuğun dikey        │
        │ ortalamasını bozar: kısa içerikte şerit ortadaki       │
        │ karttan kopuk durur. `sticky` içerik ekrana sığarken   │
        │ kartın hemen altında kalıyor, sığmayınca ekranın       │
        │ altına yapışıp orada duruyor — mobil uygulamadaki      │
        │ davranışın aynısı, ortalamayı bozmadan.                 │
        │                                                          │
        │ ⚠ ARKASI DOLU: saydam bırakılırsa altından kayan       │
        │   içerik düğmenin içinden geçip okunuyordu.             │
        └──────────────────────────────────────────────────────────┘
      */}
      <div className="kb-tercih-serit">
        <button
          onClick={() => void kaydet()}
          disabled={kaydediliyor}
          className="btn-pill"
          style={{ width: "100%", minHeight: 54, borderRadius: 999 }}
        >
          {kaydediliyor ? t.gonderiliyor : t.tercihKaydet}
        </button>
        {/*
          ⚠ YÜKSEKLİK SABİT: mesaj gelip gidince sayfa zıplıyor
            ve ortalanmış düzen kayıyordu.
        */}
        <p role="status" style={{
          fontSize: 13, marginTop: 8, textAlign: "center", minHeight: 18,
          transition: "color .18s",
          color: mesaj === t.tercihKaydedildi || mesaj === t.tekrarAcildi
            ? "var(--ac2)" : "var(--dn)",
        }}>{mesaj}</p>
      </div>

      <CityPickerSheet
        open={secAcik}
        onClose={() => setSecAcik(false)}
        cities={secenekler}
        current={seciliIlId}
        onPick={ilCevir}
        title={t.sehirSec}
        searchPlaceholder={t.sehirAra}
        emptyText={dict.srv.noResult}
        temizlenebilir
      />

      <KategoriSecici
        acik={katAcik}
        kapat={() => setKatAcik(false)}
        kategoriler={katSecenekleri}
        secili={katIds}
        degistir={setKatIds}
        baslik={t.kategoriSec}
        aramaIpucu={t.kategoriAra}
        bosMetin={dict.srv.noResult}
        temizleEtiketi={t.secimiTemizle}
        bitirEtiketi={t.tamam}
      />

      <style>{`
        .kb-tercih-serit {
          position: sticky; bottom: 0; z-index: 5;
          margin-top: 4px;
          padding-bottom: calc(10px + env(safe-area-inset-bottom));
          padding-top: 10px;
          background: var(--bg);
        }
      `}</style>
    </>
  );
}

/* ---------------- küçük parçalar ---------------- */

function Kart({ children }: { children: React.ReactNode }) {
  return (
    <section style={{
      background: "var(--s1)", border: "1px solid var(--bd-kart)",
      /* Köşeler bilinçli olarak bol: kart mobil uygulamadaki gibi okunsun. */
      borderRadius: 28, padding: "4px 18px", marginBottom: 14,
    }}>{children}</section>
  );
}

/**
 * Pencere açan seçim satırı: başlık, seçili değer ve "Değiştir".
 *
 * ⚠ SATIRIN TAMAMI TIKLANABİLİR.
 *   Önce yalnızca sağdaki küçük düğme açıyordu; telefonda
 *   okurlar değerin kendisine basıp hiçbir şey olmamasıyla
 *   karşılaşıyordu. Düğme görünür kalıyor (ne yapılacağını
 *   söylüyor) ama hedef satırın tamamı.
 */
function SecimSatiri({ ikon, baslik, deger, dolu, ac, etiket, son }: {
  ikon: "pin" | "grid";
  baslik: string;
  deger: string;
  dolu: boolean;
  ac: () => void;
  etiket: string;
  son?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={ac}
      style={{
        width: "100%", display: "flex", alignItems: "center",
        justifyContent: "space-between", gap: 12, minHeight: 64,
        padding: "10px 0", border: 0, background: "none", font: "inherit",
        cursor: "pointer", textAlign: "start",
        borderBottom: son ? "0" : "1px solid var(--bd)",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
        <span style={{ display: "flex", flexShrink: 0, color: "var(--mu)" }}>
          <Icon name={ikon} size={16} />
        </span>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 14.5, fontWeight: 600 }}>
            {baslik}
          </span>
          <span style={{
            display: "block", fontSize: 12.5, marginTop: 2,
            color: dolu ? "var(--tx)" : "var(--mu)",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {deger}
          </span>
        </span>
      </span>

      <span style={{
        flex: "none", height: 38, padding: "0 15px", borderRadius: 999,
        background: "var(--s2)", color: "var(--tx)",
        fontSize: 13, fontWeight: 600,
        display: "flex", alignItems: "center",
      }}>
        {etiket}
      </span>
    </button>
  );
}

/*
 * ⚠ ETİKET SOLDA, DEĞER SAĞDA — ÜST ÜSTE DEĞİL.
 *   Önceki düzen her ayarı "küçük büyük harf başlık + altında
 *   alan" olarak diziyordu; beş ayar ekranın tamamını
 *   kaplıyordu. Tek satırda okunan ayar hem kısa hem tanıdık
 *   (telefon ayarları böyle).
 */
function Satir({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      gap: 14, minHeight: 56, padding: "8px 0",
      borderBottom: "1px solid var(--bd)",
    }}>
      <span style={{ fontSize: 14.5, fontWeight: 600 }}>{baslik}</span>
      {children}
    </div>
  );
}

function Anahtar({ baslik, acik, degistir, son }: {
  baslik: string; acik: boolean; degistir: () => void; son?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={acik}
      onClick={degistir}
      style={{
        width: "100%", display: "flex", alignItems: "center",
        justifyContent: "space-between", gap: 14, minHeight: 56,
        padding: "8px 0", border: 0, background: "none", font: "inherit",
        cursor: "pointer", textAlign: "start",
        borderBottom: son ? "0" : "1px solid var(--bd)",
      }}
    >
      <span style={{ fontSize: 14.5, fontWeight: 600 }}>{baslik}</span>
      <span style={{
        flex: "none", width: 48, height: 29, borderRadius: 999, padding: 3,
        background: acik ? "var(--ac2)" : "var(--s3)",
        transition: "background .18s",
      }}>
        <span style={{
          display: "block", width: 23, height: 23, borderRadius: "50%",
          background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.2)",
          transform: acik ? "translateX(19px)" : "none",
          transition: "transform .18s cubic-bezier(.4,0,.2,1)",
        }} />
      </span>
    </button>
  );
}

function Segment({ secili, sec, secenekler }: {
  secili: string;
  sec: (d: string) => void;
  secenekler: { deger: string; etiket: string }[];
}) {
  return (
    <div style={{
      display: "inline-flex", background: "var(--s2)", borderRadius: 999, padding: 3, gap: 3,
    }}>
      {secenekler.map((o) => (
        <button
          key={o.deger}
          type="button"
          onClick={() => sec(o.deger)}
          style={{
            border: 0, cursor: "pointer", borderRadius: 999, padding: "8px 16px",
            font: "inherit", fontSize: 13.5, fontWeight: 600,
            background: secili === o.deger ? "var(--bg)" : "transparent",
            color: secili === o.deger ? "var(--tx)" : "var(--mu)",
            boxShadow: secili === o.deger ? "0 1px 3px rgba(0,0,0,.1)" : "none",
            transition: "background .18s, color .18s",
          }}
        >{o.etiket}</button>
      ))}
    </div>
  );
}
