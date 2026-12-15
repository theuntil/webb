"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/get-dictionary";
import { bildirimHatasi } from "@/lib/bildirim-kutu";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM TERCİHLERİ (30e)

   Tür başına "uygulamada göster" ve "telefona/tarayıcıya gönder",
   sessiz saatler ve push ana anahtarı. Yalnız yönetimin açık tuttuğu
   türler listeleniyor; push'u yönetimce kapalı türde push anahtarı yok.
   Yazar türleri (haberime yorum, beğeni, takipçi, karar) yalnız yazara.

   YAMA 313: türler veritabanındaki tablodan (bildirim_turleri) ve kişinin
   rolüne göre geliyor; sözlükte olmayan türün adı veritabanından (ad).
   Kapatılamaz türün (hesap güvenliği) kutu kutusu kilitli. E-posta
   sütunu yalnız yönetimin e-postaya açtığı tür varsa görünüyor.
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

const SAATLER = Array.from({ length: 24 }, (_, i) => i);
const saat = (h: number) => `${String(h).padStart(2, "0")}:00`;
const saatStil: React.CSSProperties = { padding: "6px 8px", borderRadius: 10, background: "var(--s2)", width: 92 };

export default function BildirimTercihleri({ dict }: { dict: Dictionary }) {
  const d = dict.bildirim;
  const [t, setT] = useState<Tercih | null>(null);
  const [kaydediyor, setKaydediyor] = useState(false);
  const [mesaj, setMesaj] = useState<string | null>(null);

  useEffect(() => {
    void supabaseBrowser().rpc("bildirim_tercihlerim").then(({ data }: { data: unknown }) => {
      if (data) setT(data as Tercih);
    });
  }, []);

  if (!t) return null;

  const sessizVar = t.sessiz_bas !== null && t.sessiz_bit !== null && t.sessiz_bas !== t.sessiz_bit;

  async function kaydet() {
    if (!t) return;
    setKaydediyor(true);
    setMesaj(null);
    const turler: Record<string, { uygulama: boolean; push: boolean; eposta?: boolean }> = {};
    for (const [k, v] of Object.entries(t.turler)) {
      turler[k] = v.eposta_mumkun ? { uygulama: v.uygulama, push: v.push, eposta: !!v.eposta } : { uygulama: v.uygulama, push: v.push };
    }
    const { data, error } = await supabaseBrowser().rpc("bildirim_tercih_kaydet", {
      p: {
        turler,
        push_acik: t.push_acik,
        /* "Sessiz saat yok" = başlangıç ve bitiş aynı (boş gönderilse sitenin öntanımı geçerli olurdu) */
        sessiz_bas: sessizVar ? t.sessiz_bas : 0,
        sessiz_bit: sessizVar ? t.sessiz_bit : 0,
      },
    });
    setKaydediyor(false);
    if (error) { setMesaj(d[bildirimHatasi(error)]); return; }
    setT(data as Tercih);
    setMesaj(d.kaydedildi);
  }

  const ad = (k: string, v: TurTercihi) => (d.turler as Record<string, string>)[k] ?? v.ad ?? k;
  const sirali = Object.entries(t.turler).sort(([ka, a], [kb, b]) => (a.sira ?? 100) - (b.sira ?? 100) || ka.localeCompare(kb));
  const epostaVar = sirali.some(([, v]) => v.eposta_mumkun);

  const satir: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: 12, padding: "11px 4px", borderTop: "1px solid var(--bd)",
  };

  return (
    <section className="kb-acc-kart" style={{ padding: "14px 16px" }}>
      <h2 style={{ fontSize: 16, fontWeight: 800, margin: "0 0 6px" }}>{d.tercihler}</h2>

      <label style={{ ...satir, borderTop: "none" }}>
        <span style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>{d.push}</span>
        <input type="checkbox" checked={t.push_acik}
          onChange={(e) => setT({ ...t, push_acik: e.target.checked })} />
      </label>
      {!t.push_acik && <p style={{ margin: "0 0 6px", fontSize: 12.5, color: "var(--mu)" }}>{d.pushKapali}</p>}

      <div role="table" style={{ display: "grid" }}>
        <div role="row" style={{ ...satir, fontSize: 12, color: "var(--mu)", borderTop: "none" }}>
          <span style={{ flex: 1 }} />
          {/* Sütun başlığı kısa; uzun ad yalnız ekran okuyucu etiketinde */}
          <span style={{ width: 86, textAlign: "center" }}>{d.kolonKutu}</span>
          <span style={{ width: 86, textAlign: "center" }}>{d.kolonPush}</span>
          {epostaVar && <span style={{ width: 86, textAlign: "center" }}>{d.kolonEposta}</span>}
        </div>
        {sirali.map(([k, v]) => (
          <div role="row" key={k} style={satir}>
            <span style={{ flex: 1, fontSize: 14 }}>
              {ad(k, v)}
              {v.kapatilamaz && <span style={{ marginInlineStart: 8, fontSize: 11.5, color: "var(--mu)" }}>({d.kapatilamaz})</span>}
            </span>
            <span style={{ width: 86, textAlign: "center" }}>
              <input type="checkbox" checked={v.uygulama || !!v.kapatilamaz} disabled={!!v.kapatilamaz}
                aria-label={`${ad(k, v)}: ${d.uygulamaIci}`}
                onChange={(e) => setT({ ...t, turler: { ...t.turler, [k]: { ...v, uygulama: e.target.checked } } })} />
            </span>
            <span style={{ width: 86, textAlign: "center" }}>
              {v.push_mumkun ? (
                <input type="checkbox" checked={v.push && v.uygulama} disabled={!v.uygulama || !t.push_acik}
                  aria-label={`${ad(k, v)}: ${d.push}`}
                  onChange={(e) => setT({ ...t, turler: { ...t.turler, [k]: { ...v, push: e.target.checked } } })} />
              ) : <span style={{ color: "var(--mu)" }}>—</span>}
            </span>
            {epostaVar && (
              <span style={{ width: 86, textAlign: "center" }}>
                {v.eposta_mumkun ? (
                  <input type="checkbox" checked={!!v.eposta && v.uygulama} disabled={!v.uygulama}
                    aria-label={`${ad(k, v)}: ${d.eposta}`}
                    onChange={(e) => setT({ ...t, turler: { ...t.turler, [k]: { ...v, eposta: e.target.checked } } })} />
                ) : <span style={{ color: "var(--mu)" }}>—</span>}
              </span>
            )}
          </div>
        ))}
      </div>

      {/*
        Sessiz saatler: önce aç/kapa, açıkken iki eşit saat seçici. Başlangıç
        ve bitiş aynı seçilemiyor (aynı saat "sessiz saat yok" demek; seçiciler
        kaybolup okuru şaşırtıyordu).
      */}
      <div style={{ ...satir, flexWrap: "wrap" }}>
        <label style={{ flex: "1 1 220px", minWidth: 0, display: "flex", alignItems: "flex-start", gap: 12 }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{d.sessiz}</span>
            <span style={{ display: "block", fontSize: 12.5, color: "var(--mu)" }}>{d.sessizAciklama}</span>
          </span>
          <input type="checkbox" checked={sessizVar} style={{ marginTop: 3 }}
            onChange={(e) => setT({ ...t, sessiz_bas: e.target.checked ? 23 : null, sessiz_bit: e.target.checked ? 8 : null })} />
        </label>
        {sessizVar && (
          <span style={{ display: "flex", alignItems: "center", gap: 6, marginInlineStart: "auto" }}>
            <select value={String(t.sessiz_bas)} aria-label={`${d.sessiz} 1`} style={saatStil}
              onChange={(e) => setT({ ...t, sessiz_bas: Number(e.target.value) })}>
              {SAATLER.map((h) => <option key={h} value={h} disabled={h === t.sessiz_bit}>{saat(h)}</option>)}
            </select>
            <span aria-hidden>–</span>
            <select value={String(t.sessiz_bit)} aria-label={`${d.sessiz} 2`} style={saatStil}
              onChange={(e) => setT({ ...t, sessiz_bit: Number(e.target.value) })}>
              {SAATLER.map((h) => <option key={h} value={h} disabled={h === t.sessiz_bas}>{saat(h)}</option>)}
            </select>
          </span>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12, paddingTop: 12 }}>
        <button type="button" onClick={() => void kaydet()} disabled={kaydediyor}
          style={{ padding: "9px 18px", borderRadius: 999, background: "var(--tx)", color: "var(--bg)", fontWeight: 700, fontSize: 14 }}>
          {d.kaydet}
        </button>
        {mesaj && <span role="status" style={{ fontSize: 13, color: "var(--mu)" }}>{mesaj}</span>}
      </div>
    </section>
  );
}
