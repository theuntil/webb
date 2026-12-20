"use client";
import { useEffect, useLayoutEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { sayiEtiketi, type Locale } from "@/i18n/config";
import { useGiris } from "@/components/auth/GirisPenceresi";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import { bildirimHatasi, type BildirimHataAnahtari } from "@/lib/bildirim-kutu";
import { useOzellik } from "@/components/site/SozlesmeSaglayici";
import DogrulamaPenceresi from "@/components/account/DogrulamaPenceresi";
import type { TakipIlk, TakipTuru } from "@/lib/takip-turleri";

/* Sunucuda düzen kancası yok — uyarı basmasın */
const useIzoEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* ══════════════════════════════════════════════════════════════
   TAKİP DÜĞMESİ (30e) — yazar, ajans, kategori, şehir, konu sayfası

   Takipçi sayısı herkese açık (`takip_durumu` anonime de açık);
   takip etmek oturum istiyor: oturum yoksa giriş sayfasına, dönüşte
   bu sayfaya. Yazar takibinde yeni haberler bildirim olarak gelir;
   diğerleri "Takip ettiklerim" akışında görünür.
   ══════════════════════════════════════════════════════════════ */

export type { TakipTuru };

/* Kimlik UUID değilse düğme çizilmiyor (uç zaten reddederdi) */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/*
 * ┌─ SON BİLİNEN DURUM (50) ⚠️ ─────────────────────────────────┐
 * │ Durum sayfayla birlikte sunucudan geliyor (`ilk`,            │
 * │ lib/takip-sunucu.ts). Geri gelindiğinde ise tarayıcı sayfayı │
 * │ önbelleğinden, yani TIKLAMADAN ÖNCEKİ hâliyle geri getiriyor:│
 * │ sunucunun verdiği eski durum "Takip et" diyordu. Düğme her    │
 * │ değişikliği bu sekmenin belleğine zamanıyla yazıyor; bellek   │
 * │ sunucunun çizim anından yeniyse o kullanılıyor (boyamadan     │
 * │ önce, göz kırpması yok) ve arkada bir kez doğrulanıyor.       │
 * └──────────────────────────────────────────────────────────────┘
 */
interface YerelTakip { v: boolean; n: number | null; t: number }

function yerelOku(anahtar: string): YerelTakip | null {
  try {
    const h = sessionStorage.getItem(anahtar);
    if (!h) return null;
    const j = JSON.parse(h) as Partial<YerelTakip>;
    return typeof j.v === "boolean" && typeof j.t === "number"
      ? { v: j.v, n: typeof j.n === "number" ? j.n : null, t: j.t } : null;
  } catch { return null; }
}

function yerelYaz(anahtar: string, d: YerelTakip) {
  try { sessionStorage.setItem(anahtar, JSON.stringify(d)); } catch { /* gizli sekme, kota */ }
}

export default function TakipDugmesi({
  tur, hedefId, locale, dict, ilk = null,
}: {
  tur: TakipTuru;
  hedefId: string;
  locale: Locale;
  dict: Dictionary;
  /** Sayfa çizilirken okunan durum (sunucudan); yoksa tarayıcıda soruluyor */
  ilk?: TakipIlk | null;
}) {
  const d = dict.bildirim;
  const { girisIste } = useGiris();
  const [takip, setTakip] = useState(ilk?.takip ?? false);
  const [takipci, setTakipci] = useState<number | null>(ilk ? ilk.takipci : null);
  const anahtar = `kb_takip_${tur}_${hedefId}`;
  /* Sunucu durumu yoksa ya da yerel bilgi ondan yeniyse arkada doğrulanıyor */
  const [dogrula, setDogrula] = useState(!ilk);
  const [mesgul, setMesgul] = useState(false);
  const [mesaj, setMesaj] = useState<BildirimHataAnahtari | null>(null);
  /* 43: doğrulanmamış okur (KB438) — hesabına gitmeden burada doğrulayıp takibe devam ediyor */
  const [dogrulama, setDogrulama] = useState(false);

  const gecerli = UUID.test(hedefId);
  /* yama 312: panel › Üyelik ve etkileşim › "Takip etme" kapalıysa düğme yok
     (veritabanı da yeni takibi reddediyor; var olan takibi bırakmak serbest) */
  const takipAcik = useOzellik("takip");

  useIzoEffect(() => {
    if (!gecerli) return;
    const y = yerelOku(anahtar);
    if (y && (!ilk || y.t > ilk.an)) {
      setTakip(y.v);
      if (y.n !== null) setTakipci(y.n);
      setDogrula(true);
    }
  }, [anahtar, gecerli, ilk]);

  useEffect(() => {
    if (!gecerli || !dogrula) return;
    let iptal = false;
    void supabaseBrowser().rpc("takip_durumu", { p_tur: tur, p_hedef: hedefId })
      .then(({ data }: { data: unknown }) => {
        const j = data as { takip?: boolean; takipci?: number } | null;
        if (iptal || !j) return;
        const v = Boolean(j.takip), n = Number(j.takipci ?? 0);
        setTakip(v);
        setTakipci(n);
        yerelYaz(anahtar, { v, n, t: Math.max(Date.now(), (ilk?.an ?? 0) + 1) });
      });
    return () => { iptal = true; };
  }, [tur, hedefId, gecerli, dogrula, anahtar, ilk]);

  async function degistir() {
    const sb = supabaseBrowser();
    const { data: u } = await sb.auth.getUser();
    if (!u.user) {
      /* 43: sayfadan ayrılmadan giriş (beğen/kaydet/yorumla aynı pencere); girişten sonra sayfa yenilenir */
      girisIste();
      return;
    }
    setMesgul(true);
    setMesaj(null);
    const { data, error } = await sb.rpc(takip ? "takibi_birak" : "takip_et", { p_tur: tur, p_hedef: hedefId });
    setMesgul(false);
    if (error) {
      const k = bildirimHatasi(error);
      if (k === "dogrulaOnce") { setDogrulama(true); return; }
      setMesaj(k);
      return;
    }
    const j = data as { takip: boolean; takipci: number };
    setTakip(j.takip);
    setTakipci(j.takipci);
    /* Geri gelindiğinde önbellekteki eski sayfa bu bilgiyle düzeliyor (bkz. yukarı) */
    yerelYaz(anahtar, { v: Boolean(j.takip), n: Number(j.takipci ?? 0), t: Math.max(Date.now(), (ilk?.an ?? 0) + 1) });
  }

  if (!gecerli) return null;
  if (!takipAcik && !takip) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <button
        type="button"
        onClick={() => void degistir()}
        disabled={mesgul}
        aria-pressed={takip}
        data-takip={tur}
        style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          padding: "8px 16px", borderRadius: 999, fontSize: 13.5, fontWeight: 800,
          /* 41: birincil eylem — vurgu rengi (panel › Marka; öntanımlı siyah/beyaz) */
          background: takip ? "var(--s2)" : "var(--btn)", color: takip ? "var(--tx)" : "var(--btn-fg)",
          opacity: mesgul ? 0.6 : 1,
        }}
        title={takip ? d.takibiBirak : d.takipEt}
      >
        <Icon name={takip ? "check" : "plus"} size={15} strokeWidth={2} />
        {takip ? d.takipte : d.takipEt}
      </button>
      {takipci !== null && takipci > 0 && (
        <span style={{ fontSize: 13, color: "var(--mu)" }}>
          {d.takipci.replace("{n}", takipci.toLocaleString(sayiEtiketi(locale)))}
        </span>
      )}
      {mesaj && (
        <span role="status" style={{ fontSize: 12.5, color: "var(--dn)" }}>
          {mesaj === "kapali" ? dict.etkilesim.followClosed : d[mesaj]}
        </span>
      )}
      <DogrulamaPenceresi acik={dogrulama} kapat={() => setDogrulama(false)} dict={dict}
        onDogrulandi={() => void degistir()} />
    </span>
  );
}
