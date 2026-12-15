"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import Icon from "@/components/ui/Icon";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/get-dictionary";
import { SIKAYET_SEBEPLERI, sikayetHatasi, type SikayetSebebi, type SikayetTuru } from "@/lib/sikayet";

/**
 * ŞİKÂYET PENCERESİ (30k)
 *
 * Haber ya da yorum şikâyeti: sebep (7 sabit) + isteğe bağlı açıklama.
 * Kayıt `sikayet_et` ile (iOS'la aynı uç): oturum şart, saatte en çok 20,
 * kendi yorumu ve yayında olmayan içerik reddediliyor; hepsi veritabanında.
 * Şikâyet edilen kişi şikâyet edeni görmez; panelde Şikâyetler'e düşer.
 */
export default function SikayetPenceresi({ acik, onKapat, tur, hedefId, dict, onSonuc }: {
  acik: boolean;
  onKapat: () => void;
  tur: SikayetTuru;
  hedefId: string | null;
  dict: Dictionary;
  /** Başarı ya da hata iletisi (sayfadaki kısa bildirim için) */
  onSonuc?: (ileti: string, basarili: boolean) => void;
}) {
  const s = dict.sikayet;
  const [mounted, setMounted] = useState(false);
  const [sebep, setSebep] = useState<SikayetSebebi | null>(null);
  const [not, setNot] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const ilkRef = useRef<HTMLInputElement>(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!acik) return;
    setSebep(null); setNot(""); setHata(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onKapat();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const zaman = window.setTimeout(() => ilkRef.current?.focus(), 50);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      window.clearTimeout(zaman);
    };
  }, [acik, onKapat]);

  if (!mounted || !acik || !hedefId) return null;

  async function gonder(e: FormEvent) {
    e.preventDefault();
    if (!sebep) { setHata(s.sebepSec); return; }
    setMesgul(true); setHata(null);
    const { error } = await supabaseBrowser().rpc("sikayet_et", {
      p_tur: tur, p_hedef: hedefId, p_sebep: sebep, p_aciklama: not.trim() ? not.trim().slice(0, 500) : null,
    });
    setMesgul(false);
    if (error) {
      const ileti = s[sikayetHatasi(error)];
      setHata(ileti);
      return;
    }
    onSonuc?.(s.alindi, true);
    onKapat();
  }

  return createPortal(
    <div role="presentation" onClick={onKapat}
      style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,.45)", animation: "skFade .2s ease" }}>
      <form role="dialog" aria-modal="true" aria-labelledby="sikayet-baslik" onSubmit={gonder}
        onClick={(e) => e.stopPropagation()} className="sikayet-panel" data-sikayet-penceresi={tur}
        style={{
          position: "fixed", zIndex: 301, background: "var(--s1)", border: "1px solid var(--bd)",
          boxShadow: "0 -20px 60px rgba(0,0,0,.45)", display: "flex", flexDirection: "column",
          maxHeight: "92dvh", overflowY: "auto",
        }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 20px 6px" }}>
          <div id="sikayet-baslik" style={{ fontSize: 16, fontWeight: 800, letterSpacing: "-.02em" }}>
            {tur === "haber" ? s.haberBaslik : s.yorumBaslik}
          </div>
          <button type="button" onClick={onKapat} aria-label={dict.common.close}
            style={{
              marginInlineStart: "auto", width: 30, height: 30, borderRadius: 999, background: "var(--s2)",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}>
            <Icon name="close" size={14} strokeWidth={1.8} />
          </button>
        </div>
        <p style={{ margin: "0 20px 12px", fontSize: 13.5, lineHeight: 1.5, color: "var(--mu)" }}>{s.aciklama}</p>

        <fieldset style={{ border: 0, margin: 0, padding: "0 12px", display: "flex", flexDirection: "column", gap: 2 }}>
          <legend style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{s.sebepSec}</legend>
          {SIKAYET_SEBEPLERI.map((k, i) => (
            <label key={k} style={{
              display: "flex", alignItems: "center", gap: 12, padding: "11px 8px", borderRadius: 12, cursor: "pointer",
              background: sebep === k ? "var(--s2)" : "transparent", fontSize: 15, fontWeight: sebep === k ? 700 : 500,
            }}>
              <input ref={i === 0 ? ilkRef : undefined} type="radio" name="sikayet-sebep" value={k}
                checked={sebep === k} onChange={() => { setSebep(k); setHata(null); }}
                style={{ width: 18, height: 18, accentColor: "var(--ac)" }} />
              {s.sebepler[k]}
            </label>
          ))}
        </fieldset>

        <label style={{ display: "block", padding: "10px 20px 0", fontSize: 13, fontWeight: 700 }}>
          {s.ekNot}
          <textarea value={not} onChange={(e) => setNot(e.target.value)} maxLength={500} rows={3}
            placeholder={s.ekNotYer}
            style={{
              display: "block", width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 12,
              border: "1px solid var(--bd)", background: "var(--bg)", color: "var(--tx)",
              fontSize: 14.5, fontWeight: 400, resize: "vertical",
            }} />
        </label>

        {hata && (
          <p role="alert" style={{ margin: "10px 20px 0", fontSize: 13.5, fontWeight: 600, color: "var(--dn)" }}>{hata}</p>
        )}

        <div style={{ display: "flex", gap: 10, padding: "16px 20px 20px" }}>
          <button type="button" onClick={onKapat}
            style={{ flex: 1, height: 46, borderRadius: 999, background: "var(--s2)", fontSize: 15, fontWeight: 700 }}>
            {s.vazgec}
          </button>
          <button type="submit" disabled={mesgul}
            style={{
              flex: 1.4, height: 46, borderRadius: 999, background: "var(--dn)", color: "#fff",
              fontSize: 15, fontWeight: 800, opacity: mesgul ? 0.6 : 1,
            }}>
            {mesgul ? s.gonderiliyor : s.gonder}
          </button>
        </div>
      </form>
      <style>{`
        @keyframes skFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes skUp { from { transform: translate(-50%, 101%) } to { transform: translate(-50%, 0) } }
        .sikayet-panel {
          left: 50%; bottom: 0; width: 100%; max-width: 480px; transform: translateX(-50%);
          border-radius: 22px 22px 0 0; padding-bottom: env(safe-area-inset-bottom);
          animation: skUp .28s cubic-bezier(.32,.72,0,1);
        }
        @media (min-width: 640px) {
          .sikayet-panel { top: 50%; bottom: auto; transform: translate(-50%, -50%); border-radius: 22px; animation: skFade .2s ease; }
        }
      `}</style>
    </div>,
    document.body,
  );
}
