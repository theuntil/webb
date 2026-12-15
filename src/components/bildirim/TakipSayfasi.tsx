"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { href, profilYolu, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import { relativeTime } from "@/lib/format";

/* ══════════════════════════════════════════════════════════════
   HESABIM › TAKİP ETTİKLERİM (30e)

   Takip edilen yazar, ajans, kategori, şehir ve konu dosyaları;
   takibi bırakma; yazar için "yeni haberlerinde bildir" anahtarı.
   Altta takip edilenlerin son haberleri (`takip_akisim`).
   ══════════════════════════════════════════════════════════════ */

type Takip = { tur: string; id: string; ad?: string; slug?: string; yol?: string | null; avatar?: string | null; bildirim: boolean; zaman: string };
type Haber = { id: string; slug: string; title: string; published_at: string };

export default function TakipSayfasi({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const d = dict.bildirim;
  const [liste, setListe] = useState<Takip[] | null>(null);
  const [akis, setAkis] = useState<Haber[] | null>(null);

  useEffect(() => {
    const sb = supabaseBrowser();
    void sb.rpc("takiplerim", { p_tur: null }).then(({ data }: { data: unknown }) => setListe((data as Takip[]) ?? []));
    void sb.rpc("takip_akisim", { p: { limit: 20 } }).then(({ data }: { data: unknown }) =>
      setAkis(((data as { satirlar?: Haber[] } | null)?.satirlar) ?? []));
  }, []);

  async function birak(t: Takip) {
    const { error } = await supabaseBrowser().rpc("takibi_birak", { p_tur: t.tur, p_hedef: t.id });
    if (!error) setListe((l) => l?.filter((x) => !(x.tur === t.tur && x.id === t.id)) ?? l);
  }

  async function bildirimAyarla(t: Takip, acik: boolean) {
    const { error } = await supabaseBrowser().rpc("takip_bildirim_ayarla", { p_tur: t.tur, p_hedef: t.id, p_acik: acik });
    if (!error) setListe((l) => l?.map((x) => (x.tur === t.tur && x.id === t.id ? { ...x, bildirim: acik } : x)) ?? l);
  }

  function hedefYolu(t: Takip): string | null {
    if (!t.slug) return null;
    switch (t.tur) {
      case "yazar": return profilYolu(locale, "yazar", t.slug);
      case "kaynak": return profilYolu(locale, "yayinci", t.slug);
      case "kategori": return href(locale, "category", t.slug);
      case "sehir": return t.yol ? href(locale, "konum", t.yol) : href(locale, "city", t.slug);   // 30r: konum sayfası
      case "konu": return href(locale, "konu", t.slug);
      default: return null;
    }
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <section className="kb-acc-kart" style={{ padding: 8 }}>
        {liste === null ? (
          <p style={{ padding: "12px 10px", margin: 0, color: "var(--mu)" }}>…</p>
        ) : liste.length === 0 ? (
          <div style={{ padding: "14px 10px 18px" }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{d.takipBos}</p>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--mu)", lineHeight: 1.55 }}>{d.takipBosAciklama}</p>
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 2 }}>
            {liste.map((t) => {
              const yol = hedefYolu(t);
              return (
                <li key={`${t.tur}:${t.id}`} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 8px", flexWrap: "wrap" }}>
                  <span style={{ minWidth: 0, flex: "1 1 200px" }}>
                    {yol ? <Link href={yol} style={{ fontSize: 14.5, fontWeight: 700, color: "var(--tx)" }}>{t.ad ?? "—"}</Link>
                      : <span style={{ fontSize: 14.5, fontWeight: 700 }}>{t.ad ?? "—"}</span>}
                    <span style={{ display: "block", fontSize: 12.5, color: "var(--mu)" }}>
                      {(d.hedef as Record<string, string>)[t.tur] ?? t.tur}
                    </span>
                  </span>
                  {t.tur === "yazar" && (
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--mu)" }}>
                      <input type="checkbox" checked={t.bildirim} onChange={(e) => void bildirimAyarla(t, e.target.checked)} />
                      {d.yeniHaberBildirimi}
                    </label>
                  )}
                  <button type="button" onClick={() => void birak(t)}
                    style={{ fontSize: 13, fontWeight: 700, padding: "6px 12px", borderRadius: 999, background: "var(--s2)" }}>
                    {d.takibiBirak}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {akis && akis.length > 0 && (
        <section>
          <h2 className="kb-acc-altbaslik">{d.takipAkisi}</h2>
          <ul className="kb-acc-kart" style={{ listStyle: "none", margin: 0, padding: 8, display: "grid", gap: 2 }}>
            {akis.map((h) => (
              <li key={h.id}>
                <Link href={href(locale, "news", h.slug)}
                  style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 8px", borderRadius: 12, color: "var(--tx)" }}>
                  <Icon name="news" size={16} />
                  <span style={{ minWidth: 0, flex: 1, fontSize: 14, fontWeight: 600 }}>{h.title}</span>
                  <time dateTime={h.published_at} suppressHydrationWarning style={{ fontSize: 12, color: "var(--mu)", flexShrink: 0 }}>
                    {relativeTime(h.published_at, locale)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
