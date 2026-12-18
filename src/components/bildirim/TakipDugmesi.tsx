"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { sayiEtiketi, type Locale } from "@/i18n/config";
import { useGiris } from "@/components/auth/GirisPenceresi";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import { bildirimHatasi, type BildirimHataAnahtari } from "@/lib/bildirim-kutu";
import { useOzellik } from "@/components/site/SozlesmeSaglayici";
import DogrulamaPenceresi from "@/components/account/DogrulamaPenceresi";

/* ══════════════════════════════════════════════════════════════
   TAKİP DÜĞMESİ (30e) — yazar, ajans, kategori, şehir, konu sayfası

   Takipçi sayısı herkese açık (`takip_durumu` anonime de açık);
   takip etmek oturum istiyor: oturum yoksa giriş sayfasına, dönüşte
   bu sayfaya. Yazar takibinde yeni haberler bildirim olarak gelir;
   diğerleri "Takip ettiklerim" akışında görünür.
   ══════════════════════════════════════════════════════════════ */

export type TakipTuru = "yazar" | "kaynak" | "kategori" | "sehir" | "konu";

/* Kimlik UUID değilse düğme çizilmiyor (uç zaten reddederdi) */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function TakipDugmesi({
  tur, hedefId, locale, dict,
}: {
  tur: TakipTuru;
  hedefId: string;
  locale: Locale;
  dict: Dictionary;
}) {
  const d = dict.bildirim;
  const { girisIste } = useGiris();
  const [takip, setTakip] = useState(false);
  const [takipci, setTakipci] = useState<number | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [mesaj, setMesaj] = useState<BildirimHataAnahtari | null>(null);
  /* 43: doğrulanmamış okur (KB438) — hesabına gitmeden burada doğrulayıp takibe devam ediyor */
  const [dogrulama, setDogrulama] = useState(false);

  const gecerli = UUID.test(hedefId);
  /* yama 312: panel › Üyelik ve etkileşim › "Takip etme" kapalıysa düğme yok
     (veritabanı da yeni takibi reddediyor; var olan takibi bırakmak serbest) */
  const takipAcik = useOzellik("takip");

  useEffect(() => {
    if (!gecerli) return;
    void supabaseBrowser().rpc("takip_durumu", { p_tur: tur, p_hedef: hedefId })
      .then(({ data }: { data: unknown }) => {
        const j = data as { takip?: boolean; takipci?: number } | null;
        if (j) { setTakip(Boolean(j.takip)); setTakipci(Number(j.takipci ?? 0)); }
      });
  }, [tur, hedefId, gecerli]);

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
