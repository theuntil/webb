"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/get-dictionary";
import Icon from "@/components/ui/Icon";
import CodeInput from "./CodeInput";

/**
 * E-POSTA DOĞRULAMA — İŞLEMİN İÇİNDE (43)
 *
 * ┌─ NEDEN ⚠️ ──────────────────────────────────────────────────┐
 * │ Yeni kurulumda e-posta doğrulaması açık: doğrulanmamış okur  │
 * │ şikâyet, takip, yorum ve yorum beğenisinde veritabanından    │
 * │ KB438 alıyor. Site bunu tanımıyordu; okur yalnız "gönderi-   │
 * │ lemedi" görüyor, tarayıcıda 400 kalıyordu (okur: "şikâyet    │
 * │ etmek istiyorum ama olmuyor").                               │
 * │                                                              │
 * │ Artık okur hesabına gitmeden burada doğruluyor: kod gönder → │
 * │ 6 hane → doğrulandı; çağıran işlemi kendiliğinden yeniden    │
 * │ deniyor (`onDogrulandi`).                                    │
 * └──────────────────────────────────────────────────────────────┘
 *
 * Uçlar hesap sayfasındaki kartla aynı: `/api/dogrulama` (kodu
 * posta ile gönderir; kod yanıtta YOK) ve `verify_email_code`.
 * ⚠ Okura teknik ayrıntı gösterilmiyor (posta sunucusu adresi vb.);
 *   gönderilemezse sade bir "şu an gönderilemiyor".
 */
export default function DogrulamaAkisi({
  dict, onDogrulandi, baslikGizle,
}: {
  dict: Dictionary;
  /** Doğrulama bitti (ya da zaten doğrulanmıştı): işlem yeniden denensin */
  onDogrulandi: () => void;
  /** 44: başlık pencerenin üst şeridinde yazıyorsa içeride tekrarlanmıyor */
  baslikGizle?: boolean;
}) {
  const t = dict.dogrulama;
  const [asama, setAsama] = useState<"giris" | "kod" | "tamam">("giris");
  const [kod, setKod] = useState("");
  const [adres, setAdres] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  /** Yeniden gönderme için bekleme (sunucudaki iki dakika kuralıyla aynı) */
  const [bekle, setBekle] = useState(0);
  const bittiRef = useRef(onDogrulandi);
  useEffect(() => { bittiRef.current = onDogrulandi; });

  useEffect(() => {
    if (bekle <= 0) return;
    const z = window.setTimeout(() => setBekle((n) => n - 1), 1000);
    return () => window.clearTimeout(z);
  }, [bekle]);

  /* Doğrulandı ekranı kısa bir an görünüp işlem kendiliğinden sürüyor */
  useEffect(() => {
    if (asama !== "tamam") return;
    const z = window.setTimeout(() => bittiRef.current(), 650);
    return () => window.clearTimeout(z);
  }, [asama]);

  async function gonder() {
    setMesgul(true);
    setHata(null);
    try {
      const yanit = await fetch("/api/dogrulama", { method: "POST" });
      const j = (await yanit.json().catch(() => ({}))) as { email?: string; error?: string; bekle?: number };
      if (yanit.status === 409 || j.error === "already_verified") { setAsama("tamam"); return; }
      if (yanit.status === 429 || j.error === "wait") {
        const n = Math.max(1, Math.min(600, Number(j.bekle ?? 120)));
        setBekle(n);
        setHata(t.bekle.replace("{n}", String(n)));
        /* kod daha önce gitmişse okur yine girebilsin */
        setAsama("kod");
        return;
      }
      if (!yanit.ok) { setHata(t.gonderilemedi); return; }
      setAdres(j.email ?? null);
      setKod("");
      setBekle(120);
      setAsama("kod");
    } catch {
      setHata(t.gonderilemedi);
    } finally {
      setMesgul(false);
    }
  }

  async function dogrula(c: string) {
    if (c.replace(/\D/g, "").length !== 6 || mesgul) return;
    setMesgul(true);
    setHata(null);
    const { data, error } = await supabaseBrowser().rpc("verify_email_code", { p_code: c });
    setMesgul(false);
    if (error || data !== true) {
      setHata(t.yanlis);
      setKod("");
      return;
    }
    setAsama("tamam");
  }

  if (asama === "tamam") {
    return (
      <div className="kb-dg" data-asama="tamam" role="status">
        <span className="kb-dg-simge kb-dg-simge--tamam" aria-hidden><Icon name="check" size={22} strokeWidth={2.4} /></span>
        <h3 className="kb-dg-baslik">{t.tamam}</h3>
        <p className="kb-dg-metin">{t.tamamAlt}</p>
      </div>
    );
  }

  return (
    <div className="kb-dg" data-asama={asama}>
      <span className="kb-dg-simge" aria-hidden><Icon name="mail" size={22} strokeWidth={1.9} /></span>
      {baslikGizle ? null : <h3 className="kb-dg-baslik">{t.baslik}</h3>}
      {asama === "giris" ? (
        <>
          <p className="kb-dg-metin">{t.aciklama}</p>
          {hata && <p className="kb-dg-hata" role="alert">{hata}</p>}
          <button type="button" className="kb-dg-dugme" onClick={() => void gonder()} disabled={mesgul}>
            {mesgul ? <span className="kb-dg-donen" aria-hidden /> : null}
            {mesgul ? t.gonderiliyor : t.kodGonder}
          </button>
        </>
      ) : (
        <>
          <p className="kb-dg-metin">
            {adres ? t.kodGitti.replace("{eposta}", adres) : t.kodGittiAdressiz}
          </p>
          <div className="kb-dg-kod">
            <CodeInput value={kod} onChange={(v) => { setKod(v); setHata(null); }} disabled={mesgul} onComplete={(c) => void dogrula(c)} />
          </div>
          {hata && <p className="kb-dg-hata" role="alert">{hata}</p>}
          <button type="button" className="kb-dg-dugme" onClick={() => void dogrula(kod)}
            disabled={mesgul || kod.replace(/\D/g, "").length !== 6}>
            {mesgul ? <span className="kb-dg-donen" aria-hidden /> : null}
            {mesgul ? t.dogrulaniyor : t.dogrula}
          </button>
          <button type="button" className="kb-dg-ikincil" onClick={() => void gonder()} disabled={mesgul || bekle > 0}>
            {bekle > 0 ? t.yenidenSure.replace("{n}", String(bekle)) : t.yeniden}
          </button>
          <p className="kb-dg-not">{t.spam}</p>
        </>
      )}
    </div>
  );
}
