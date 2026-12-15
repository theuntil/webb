"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import { BildirimSatir } from "./BildirimZili";
import BildirimTercihleri from "./BildirimTercihleri";
import type { BildirimListesi, BildirimSatiri } from "@/lib/bildirim-kutu";

/* ══════════════════════════════════════════════════════════════
   HESABIM › BİLDİRİMLER (30e)

   Bütün kişisel bildirimler (en yenisi üstte, 20'şer), okundu
   işaretleme, silme ve bildirim tercihleri. Metin okurun dilinde
   veritabanından geliyor.
   ══════════════════════════════════════════════════════════════ */

export default function BildirimSayfasi({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const d = dict.bildirim;
  const [satirlar, setSatirlar] = useState<BildirimSatiri[] | null>(null);
  const [okunmamis, setOkunmamis] = useState(0);
  const [sonraki, setSonraki] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState(false);

  const oku = useCallback(async (once: string | null) => {
    setYukleniyor(true);
    const { data, error } = await supabaseBrowser().rpc("bildirimlerim", {
      p: { limit: 20, dil: locale, ...(once ? { once } : {}) },
    });
    setYukleniyor(false);
    if (error) { setHata(true); return; }
    const j = data as BildirimListesi;
    setHata(false);
    setSatirlar((l) => (once && l ? [...l, ...j.satirlar] : j.satirlar));
    setOkunmamis(j.okunmamis);
    setSonraki(j.sonraki);
  }, [locale]);

  useEffect(() => { void oku(null); }, [oku]);

  async function hepsiOkundu() {
    await supabaseBrowser().rpc("bildirim_okundu", { p_ids: null });
    setOkunmamis(0);
    setSatirlar((l) => l?.map((x) => ({ ...x, okundu: true })) ?? l);
  }

  async function sil(id: string) {
    const { error } = await supabaseBrowser().rpc("bildirim_sil", { p_id: id });
    if (error) return;
    setSatirlar((l) => l?.filter((x) => x.id !== id) ?? l);
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <section className="kb-acc-kart" style={{ padding: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 8px 10px" }}>
          <span style={{ fontSize: 13, color: "var(--mu)" }}>
            {okunmamis > 0 ? d.okunmamis.replace("{n}", String(okunmamis)) : " "}
          </span>
          {okunmamis > 0 && (
            <button type="button" onClick={() => void hepsiOkundu()}
              style={{ fontSize: 13, fontWeight: 700, color: "var(--ac2, var(--ac))" }}>
              {d.hepsiOkundu}
            </button>
          )}
        </div>

        {hata ? (
          <p role="alert" style={{ padding: "12px 10px", margin: 0, color: "var(--dn)", fontSize: 14 }}>{d.hata}</p>
        ) : satirlar === null ? (
          <p style={{ padding: "12px 10px", margin: 0, color: "var(--mu)" }}>…</p>
        ) : satirlar.length === 0 ? (
          <div style={{ padding: "14px 10px 18px" }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{d.bos}</p>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--mu)", lineHeight: 1.55 }}>{d.bosAciklama}</p>
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
            {satirlar.map((b) => (
              <li key={b.id}>
                <BildirimSatir
                  b={b}
                  locale={locale}
                  onAc={() => {
                    if (!b.okundu) {
                      void supabaseBrowser().rpc("bildirim_okundu", { p_ids: [b.id] });
                      setOkunmamis((n) => Math.max(0, n - 1));
                    }
                  }}
                  sag={
                    <button type="button" onClick={() => void sil(b.id)} title={d.sil} aria-label={d.sil}
                      className="icon-btn" style={{ marginTop: 6, flexShrink: 0 }}>
                      <Icon name="trash" size={15} />
                    </button>
                  }
                />
              </li>
            ))}
          </ul>
        )}

        {sonraki && (
          <div style={{ padding: "8px 8px 4px", textAlign: "center" }}>
            <button type="button" disabled={yukleniyor} onClick={() => void oku(sonraki)}
              style={{ fontSize: 13.5, fontWeight: 700, padding: "8px 16px", borderRadius: 999, background: "var(--s2)" }}>
              {d.dahaFazla}
            </button>
          </div>
        )}
      </section>

      <BildirimTercihleri dict={dict} />
    </div>
  );
}
