"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { href, profilYolu, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon, { type IconName } from "@/components/ui/Icon";
import { AyarAnahtari, AyarDugmesi } from "@/components/account/AyarParcalari";
import ListeIskeleti from "./ListeIskeleti";
import { GoreliZaman } from "@/components/site/ZamanSaglayici";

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

  const turSimgesi = (tur: string): IconName =>
    tur === "yazar" ? "user" : tur === "kaynak" ? "news" : tur === "kategori" ? "grid" : tur === "sehir" ? "pin" : "sparkles";

  return (
    <div className="kb-ayar">
      {/* 43: Wise düzeni — takip edilenler satır listesi (simge · ad · tür · bildirim anahtarı · takibi bırak) */}
      {/* sayfa başlığı zaten "Takip ettiklerim": listede ikinci başlık yok */}
      <section className="kb-ayar-grup" aria-label={d.takipEttiklerim}>
        <div className="kb-ayar-kart">
          {liste === null ? (
            <ListeIskeleti />
          ) : liste.length === 0 ? (
            <div className="kb-ayar-bos">
              <img src="/posta/ikon/target.png" alt="" width={72} height={72} decoding="async" />
              <p className="kb-ayar-bos-baslik">{d.takipBos}</p>
              <p className="kb-ayar-bos-metin">{d.takipBosAciklama}</p>
            </div>
          ) : (
            liste.map((t) => {
              const yol = hedefYolu(t);
              const tur = (d.hedef as Record<string, string>)[t.tur] ?? t.tur;
              return (
                <div key={`${t.tur}:${t.id}`} className="kb-ayar-satir kb-takip-satir">
                  <span className="kb-ayar-simge" aria-hidden><Icon name={turSimgesi(t.tur)} size={20} strokeWidth={1.7} /></span>
                  <span className="kb-ayar-metin">
                    <span className="kb-ayar-etiket">{tur}</span>
                    {yol ? <Link href={yol} className="kb-ayar-deger kb-ayar-bagli">{t.ad ?? "—"}</Link>
                      : <span className="kb-ayar-deger">{t.ad ?? "—"}</span>}
                  </span>
                  <span className="kb-ayar-eylem kb-takip-eylem">
                    {t.tur === "yazar" ? (
                      <span className="kb-takip-bildirim">
                        <span className="kb-takip-bildirim-ad">{d.yeniHaberBildirimi}</span>
                        <AyarAnahtari acik={t.bildirim} etiket={`${t.ad ?? tur}: ${d.yeniHaberBildirimi}`}
                          degis={(v) => void bildirimAyarla(t, v)} />
                      </span>
                    ) : null}
                    <AyarDugmesi metin={d.takibiBirak} tikla={() => void birak(t)} />
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>

      {akis && akis.length > 0 && (
        <section className="kb-ayar-grup" aria-labelledby="takip-akis">
          <div className="kb-ayar-bas">
            <h2 id="takip-akis" className="kb-ayar-baslik">{d.takipAkisi}</h2>
          </div>
          <ul className="kb-ayar-kart kb-takip-akis">
            {akis.map((h) => (
              <li key={h.id}>
                <Link href={href(locale, "news", h.slug)} className="kb-takip-haber">
                  <span className="kb-ayar-simge" aria-hidden><Icon name="news" size={18} strokeWidth={1.7} /></span>
                  <span className="kb-takip-haber-ad">{h.title}</span>
                  <time dateTime={h.published_at} suppressHydrationWarning>
                    <GoreliZaman iso={h.published_at} locale={locale} />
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
