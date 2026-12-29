"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import { BildirimSatir } from "./BildirimZili";
import BildirimTercihleri from "./BildirimTercihleri";
import ListeIskeleti from "./ListeIskeleti";
import type { BildirimListesi, BildirimSatiri } from "@/lib/bildirim-kutu";

/* ══════════════════════════════════════════════════════════════
   HESABIM › BİLDİRİMLER (30e)

   Bütün kişisel bildirimler (en yenisi üstte, 20'şer), okundu
   işaretleme, silme ve bildirim tercihleri. Metin okurun dilinde
   veritabanından geliyor.
   ══════════════════════════════════════════════════════════════ */

export default function BildirimSayfasi({ locale, dict, sehir = null }: { locale: Locale; dict: Dictionary; sehir?: string | null }) {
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
    const { error } = await supabaseBrowser().rpc("bildirim_okundu", { p_ids: null });
    if (error) return;
    setOkunmamis(0);
    setSatirlar((l) => l?.map((x) => ({ ...x, okundu: true })) ?? l);
  }

  async function sil(id: string) {
    const { error } = await supabaseBrowser().rpc("bildirim_sil", { p_id: id });
    if (error) return;
    setSatirlar((l) => l?.filter((x) => x.id !== id) ?? l);
  }

  return (
    <div className="kb-ayar">
      {/* 43: Wise düzeni — gelen kutusu kartı (başlıkta okunmamış sayısı ve "tümünü okundu") + tercihler */}
      <section className="kb-ayar-grup" aria-labelledby="bildirim-gelen">
        <div className="kb-ayar-bas kb-ayar-bas--eylemli">
          <h2 id="bildirim-gelen" className="kb-ayar-baslik">{dict.hesapAyar.gelenBaslik}</h2>
          {okunmamis > 0 ? (
            <span className="kb-ayar-bas-eylem">
              <span className="kb-ayar-sayac">{d.okunmamis.replace("{n}", String(okunmamis))}</span>
              <button type="button" className="kb-ayar-bag" onClick={() => void hepsiOkundu()}>{d.hepsiOkundu}</button>
            </span>
          ) : null}
        </div>

        <div className="kb-ayar-kart kb-bildirim-liste">
          {hata ? (
            <p role="alert" className="kb-sk-hata" style={{ margin: 12 }}>{d.hata}</p>
          ) : satirlar === null ? (
            <ListeIskeleti />
          ) : satirlar.length === 0 ? (
            <div className="kb-ayar-bos">
              <img src="/posta/ikon/satellite.png" alt="" width={72} height={72} decoding="async" />
              <p className="kb-ayar-bos-baslik">{d.bos}</p>
              <p className="kb-ayar-bos-metin">{d.bosAciklama}</p>
            </div>
          ) : (
            <ul className="kb-bildirim-ul">
              {satirlar.map((b) => (
                <li key={b.id}>
                  <BildirimSatir
                    b={b}
                    locale={locale}
                    onAc={() => {
                      if (!b.okundu) {
                        /* ⚠ `.then` şart: tembel sorgu `void` ile hiç gönderilmiyordu (yenileyince yine okunmamış) */
                        void supabaseBrowser().rpc("bildirim_okundu", { p_ids: [b.id] }).then(undefined, () => null);
                        setOkunmamis((n) => Math.max(0, n - 1));
                      }
                    }}
                    sag={
                      <button type="button" onClick={() => void sil(b.id)} title={d.sil} aria-label={d.sil}
                        className="kb-ayar-ikon-dugme">
                        <Icon name="trash" size={15} />
                      </button>
                    }
                  />
                </li>
              ))}
            </ul>
          )}

          {sonraki && (
            <div className="kb-ayar-daha">
              <button type="button" className="kb-ayar-dugme" disabled={yukleniyor} onClick={() => void oku(sonraki)}>
                {yukleniyor ? <span className="kb-akis-donen" aria-hidden /> : null}
                {d.dahaFazla}
              </button>
            </div>
          )}
        </div>
      </section>

      <BildirimTercihleri dict={dict} sehir={sehir} />
    </div>
  );
}
