"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/get-dictionary";
import { bildirimHatasi } from "@/lib/bildirim-kutu";
import { AyarAnahtari, AyarGrubu, AyarSatiri } from "@/components/account/AyarParcalari";
import type { IconName } from "@/components/ui/Icon";
import AnlikBildirim from "@/components/account/AnlikBildirim";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM TERCİHLERİ (30e · 43: Wise düzeni · 44: tek anahtar)

   44 — SADELEŞTİ:
   • Tür başına TEK anahtar: açıkken o olay kutuya, telefona/tarayıcıya
     ve (yönetim açtıysa) e-postaya gelir; kapalıyken hiçbirine. Önceden
     her türde üç ayrı anahtar (kutu, anlık, e-posta) vardı.
   • Kapatılamayan türler (hesap güvenliği, yönetimden ileti) listede yok:
     her zaman geliyorlar, anahtarları kilitli duruyordu.
   • "Telefona/tarayıcıya gönder" ile "Bu cihazda bildirimler" tek satır
     (`AnlikBildirim`).
   • Kaydet düğmesi yok: her değişiklik hemen kaydedilir (veritabanı
     kısmi güncellemeyi kabul ediyor: yalnız değişen tür, sessiz saat ya
     da ana anahtar gider); başarısız olursa anahtar eski hâline döner.
   ══════════════════════════════════════════════════════════════ */

type TurTercihi = {
  uygulama: boolean; push: boolean; push_mumkun: boolean;
  ad?: string; sira?: number; kapatilamaz?: boolean; eposta?: boolean; eposta_mumkun?: boolean;
};
type Tercih = {
  turler: Record<string, TurTercihi>;
  sessiz_bas: number | null;
  sessiz_bit: number | null;
  push_acik: boolean;
};

/** Türün satır simgesi; bilinmeyen tür zil */
const TUR_SIMGESI: Record<string, IconName> = {
  yorum_yaniti: "comment", yorum_begeni: "heart", haber_yorum: "comment", haber_begeni: "heart",
  yeni_takipci: "user", takip_haber: "news", haber_karar: "check", yorum_karar: "check",
};

const SAATLER = Array.from({ length: 24 }, (_, i) => i);
const saat = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** Türü açıp kapatan kısmi kayıt: yalnız o türün mümkün kanalları */
export function turYamasi(v: Pick<TurTercihi, "push_mumkun" | "eposta_mumkun">, acik: boolean): Record<string, boolean> {
  const y: Record<string, boolean> = { uygulama: acik };
  if (v.push_mumkun) y.push = acik;
  if (v.eposta_mumkun) y.eposta = acik;
  return y;
}

export default function BildirimTercihleri({ dict, sehir }: { dict: Dictionary; sehir: string | null }) {
  const d = dict.bildirim;
  const [t, setT] = useState<Tercih | null>(null);
  const [yuklemeHatasi, setYuklemeHatasi] = useState(false);
  const [mesaj, setMesaj] = useState<{ ok: boolean; metin: string } | null>(null);
  const mesajSaati = useRef<number | null>(null);

  useEffect(() => {
    void supabaseBrowser().rpc("bildirim_tercihlerim").then(({ data, error }: { data: unknown; error: unknown }) => {
      if (error || !data) { setYuklemeHatasi(true); return; }
      setT(data as Tercih);
    });
    return () => { if (mesajSaati.current) window.clearTimeout(mesajSaati.current); };
  }, []);

  if (yuklemeHatasi) return <p className="kb-sk-hata" role="alert">{d.hata}</p>;
  if (!t) return <div className="kb-ayar-kart kb-iskelet-kart" aria-busy="true" />;

  const sessizVar = t.sessiz_bas !== null && t.sessiz_bit !== null && t.sessiz_bas !== t.sessiz_bit;

  function bildir(ok: boolean, metin: string) {
    setMesaj({ ok, metin });
    if (mesajSaati.current) window.clearTimeout(mesajSaati.current);
    mesajSaati.current = window.setTimeout(() => setMesaj(null), 2400);
  }

  /** İyimser kayıt: ekran hemen değişir, olmazsa eski hâline döner */
  async function kaydet(yeni: Tercih, yama: Record<string, unknown>) {
    const onceki = t;
    setT(yeni);
    const { error } = await supabaseBrowser().rpc("bildirim_tercih_kaydet", { p: yama });
    if (error) { setT(onceki); bildir(false, d[bildirimHatasi(error)]); return; }
    bildir(true, d.kaydedildi);
  }

  function turDegistir(k: string, v: TurTercihi, acik: boolean) {
    if (!t) return;
    const yama = turYamasi(v, acik);
    void kaydet({ ...t, turler: { ...t.turler, [k]: { ...v, ...yama } } }, { turler: { [k]: yama } });
  }

  function sessizDegistir(bas: number | null, bit: number | null) {
    if (!t) return;
    /* "Sessiz saat yok" = başlangıç ve bitiş aynı (boş gönderilse sitenin öntanımı geçerli olurdu) */
    const yama = { sessiz_bas: bas ?? 0, sessiz_bit: bit ?? 0 };
    void kaydet({ ...t, sessiz_bas: bas, sessiz_bit: bit }, yama);
  }

  const ad = (k: string, v: TurTercihi) => (d.turler as Record<string, string>)[k] ?? v.ad ?? k;
  /* kapatılamayan türler her zaman geliyor: listede gösterilmiyor */
  const sirali = Object.entries(t.turler)
    .filter(([, v]) => !v.kapatilamaz)
    .sort(([ka, a], [kb, b]) => (a.sira ?? 100) - (b.sira ?? 100) || ka.localeCompare(kb));

  return (
    <div className="kb-bt">
      <AyarGrubu id="bt-genel" baslik={d.tercihler}>
        <AnlikBildirim sehir={sehir} pushAcik={t.push_acik} degisti={(v) => setT((x) => (x ? { ...x, push_acik: v } : x))} />
        <div className="kb-ayar-satir kb-bt-sessiz">
          <span className="kb-ayar-simge" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" /></svg>
          </span>
          <span className="kb-ayar-metin">
            <span className="kb-ayar-etiket">{d.sessiz}</span>
            <span className="kb-ayar-deger">{sessizVar ? `${saat(t.sessiz_bas!)} – ${saat(t.sessiz_bit!)}` : d.sessizYok}</span>
            <span className="kb-ayar-not">{d.sessizAciklama}</span>
          </span>
          <span className="kb-ayar-eylem">
            <AyarAnahtari
              acik={sessizVar} etiket={d.sessiz}
              degis={(v) => sessizDegistir(v ? 23 : null, v ? 8 : null)}
            />
          </span>
          {sessizVar ? (
            <span className="kb-bt-saatler">
              <select className="field kb-bt-saat" value={String(t.sessiz_bas)} aria-label={`${d.sessiz} 1`}
                onChange={(e) => sessizDegistir(Number(e.target.value), t.sessiz_bit)}>
                {SAATLER.map((h) => <option key={h} value={h} disabled={h === t.sessiz_bit}>{saat(h)}</option>)}
              </select>
              <span aria-hidden>–</span>
              <select className="field kb-bt-saat" value={String(t.sessiz_bit)} aria-label={`${d.sessiz} 2`}
                onChange={(e) => sessizDegistir(t.sessiz_bas, Number(e.target.value))}>
                {SAATLER.map((h) => <option key={h} value={h} disabled={h === t.sessiz_bas}>{saat(h)}</option>)}
              </select>
            </span>
          ) : null}
        </div>
      </AyarGrubu>

      {sirali.length ? (
        <AyarGrubu id="bt-turler" baslik={dict.hesapAyar.turlerBaslik} aciklama={dict.hesapAyar.turlerAlt}>
          {sirali.map(([k, v]) => (
            <AyarSatiri
              key={k}
              simge={TUR_SIMGESI[k] ?? "bell"}
              etiket={ad(k, v)}
              eylem={<AyarAnahtari acik={v.uygulama} etiket={ad(k, v)} degis={(x) => turDegistir(k, v, x)} />}
            />
          ))}
        </AyarGrubu>
      ) : null}

      {mesaj ? (
        <p role="status" className="kb-bt-anlik" data-ok={mesaj.ok ? "1" : "0"}>{mesaj.metin}</p>
      ) : null}
    </div>
  );
}
