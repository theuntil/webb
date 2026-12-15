"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import AcilirKutu from "@/components/ui/AcilirKutu";
import { bildirimYolu, type BildirimListesi, type BildirimSatiri } from "@/lib/bildirim-kutu";
import { relativeTime } from "@/lib/format";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM ZİLİ (30e) — başlıkta, oturum açmış okura

   Okunmamış sayısı zilin üstünde; basınca son sekiz bildirim açılıyor.
   Bildirime basmak onu okundu işaretleyip ilgili sayfaya götürüyor.

   ⚠ SAYI DAKİKADA BİR, YALNIZ SEKME ÖNDEYKEN yenileniyor: arka planda
     açık kalan sekmeler veritabanını meşgul etmesin.
   ⚠ Oturum yoksa hiçbir şey çizilmiyor (giriş düğmesi AuthState'te).
   ══════════════════════════════════════════════════════════════ */

export default function BildirimZili({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const d = dict.bildirim;
  const [oturum, setOturum] = useState(false);
  const [sayi, setSayi] = useState(0);
  const [acik, setAcik] = useState(false);
  const [liste, setListe] = useState<BildirimSatiri[] | null>(null);
  const dugme = useRef<HTMLButtonElement>(null);

  const sayiOku = useCallback(async () => {
    const { data, error } = await supabaseBrowser().rpc("bildirim_okunmamis_sayi");
    if (!error && typeof data === "number") setSayi(data);
  }, []);

  useEffect(() => {
    const sb = supabaseBrowser();
    let alive = true;
    void sb.auth.getUser().then(({ data }: { data: { user: unknown } }) => {
      if (!alive) return;
      setOturum(Boolean(data.user));
      if (data.user) void sayiOku();
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e: string, s: { user?: unknown } | null) => {
      if (!alive) return;
      setOturum(Boolean(s?.user));
      if (s?.user) void sayiOku(); else { setSayi(0); setListe(null); }
    });
    const z = setInterval(() => {
      if (document.visibilityState === "visible") void sayiOku();
    }, 60_000);
    return () => { alive = false; sub.subscription.unsubscribe(); clearInterval(z); };
  }, [sayiOku]);

  async function ac() {
    const yeni = !acik;
    setAcik(yeni);
    if (!yeni) return;
    const { data } = await supabaseBrowser().rpc("bildirimlerim", { p: { limit: 8, dil: locale } });
    const j = data as BildirimListesi | null;
    if (j) { setListe(j.satirlar); setSayi(j.okunmamis); }
  }

  async function hepsiOkundu() {
    await supabaseBrowser().rpc("bildirim_okundu", { p_ids: null });
    setSayi(0);
    setListe((l) => l?.map((x) => ({ ...x, okundu: true })) ?? l);
  }

  if (!oturum) return null;

  return (
    <>
      <button
        ref={dugme}
        type="button"
        className="icon-btn kb-zil"
        onClick={() => void ac()}
        title={d.baslik}
        aria-label={sayi > 0 ? `${d.baslik} — ${d.okunmamis.replace("{n}", String(sayi))}` : d.baslik}
        aria-expanded={acik}
        style={{ position: "relative" }}
      >
        <Icon name="bell" size={17} strokeWidth={1.8} />
        {sayi > 0 && (
          <span
            aria-hidden
            style={{
              position: "absolute", top: 2, insetInlineEnd: 2, minWidth: 16, height: 16,
              padding: "0 4px", borderRadius: 999, background: "var(--dn, #E5484D)", color: "#fff",
              fontSize: 10, fontWeight: 800, lineHeight: "16px", textAlign: "center",
            }}
          >
            {sayi > 99 ? "99+" : sayi}
          </span>
        )}
      </button>

      <AcilirKutu open={acik} onClose={() => setAcik(false)} capRef={dugme} genislik={380}
        etiket={d.baslik} kacisDesen=".kb-zil">
        <div style={{ display: "grid" }}>
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            gap: 10, padding: "12px 14px 8px",
          }}>
            <strong style={{ fontSize: 15 }}>{d.baslik}</strong>
            {sayi > 0 && (
              <button type="button" onClick={() => void hepsiOkundu()}
                style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ac2, var(--ac))" }}>
                {d.hepsiOkundu}
              </button>
            )}
          </div>

          {liste === null ? (
            <div style={{ padding: "18px 14px", color: "var(--mu)", fontSize: 13 }}>…</div>
          ) : liste.length === 0 ? (
            <div style={{ padding: "8px 14px 18px" }}>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{d.bos}</p>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--mu)", lineHeight: 1.5 }}>{d.bosAciklama}</p>
            </div>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: "0 6px 6px", display: "grid", gap: 2, maxHeight: 420, overflowY: "auto" }}>
              {liste.map((b) => (
                <li key={b.id}>
                  <BildirimSatir b={b} locale={locale} onAc={() => {
                    setAcik(false);
                    if (!b.okundu) {
                      void supabaseBrowser().rpc("bildirim_okundu", { p_ids: [b.id] });
                      setSayi((n) => Math.max(0, n - 1));
                    }
                  }} />
                </li>
              ))}
            </ul>
          )}

          <Link href={`${href(locale, "account")}?tab=bildirimler`} onClick={() => setAcik(false)}
            style={{
              display: "block", padding: "11px 14px", borderTop: "1px solid var(--bd)",
              fontSize: 13, fontWeight: 700, textAlign: "center",
            }}>
            {d.hepsiniGor}
          </Link>
        </div>
      </AcilirKutu>
    </>
  );
}

/** Tek satır — zilde ve bildirim sayfasında ortak */
export function BildirimSatir({
  b, locale, onAc, sag,
}: {
  b: BildirimSatiri;
  locale: Locale;
  onAc?: () => void;
  /** Satırın sağındaki ek düğme (sayfada "Sil") */
  sag?: React.ReactNode;
}) {
  const harf = (b.aktor?.ad ?? b.metin.baslik ?? "?").trim().slice(0, 1).toLocaleUpperCase(locale) || "•";
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
      <Link
        href={bildirimYolu(locale, b.yol)}
        onClick={onAc}
        style={{
          display: "flex", gap: 10, padding: "9px 8px", borderRadius: 12, flex: 1, minWidth: 0,
          /* sitenin bağlantı rengi (vurgu) satırın tamamını kırmızıya boyuyordu */
          color: "var(--tx)",
          background: b.okundu ? "transparent" : "var(--s1)",
        }}
      >
        <span aria-hidden style={{
          width: 34, height: 34, borderRadius: 999, flexShrink: 0, display: "grid", placeItems: "center",
          background: "var(--s2)", fontSize: 13, fontWeight: 800, color: "var(--mu)",
        }}>
          {harf}
        </span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: "block", fontSize: 13.5, fontWeight: b.okundu ? 600 : 800, lineHeight: 1.35 }}>
            {b.metin.baslik}
          </span>
          {/* Ad, alıntı ve başlık veritabanında yön yalıtımıyla geliyor (Arapça: FSI…PDI) */}
          {b.metin.metin && (
            <span style={{
              display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
              fontSize: 13, color: "var(--mu)", lineHeight: 1.45, overflowWrap: "anywhere",
            }}>
              {b.metin.metin}
            </span>
          )}
          <time dateTime={b.zaman} suppressHydrationWarning style={{ fontSize: 11.5, color: "var(--mu)" }}>
            {relativeTime(b.zaman, locale)}
          </time>
        </span>
        {!b.okundu && (
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, background: "var(--ac)", marginTop: 6, flexShrink: 0 }} />
        )}
      </Link>
      {sag}
    </div>
  );
}
