"use client";
import { useEffect, useState, type FormEvent } from "react";
import Tabaka from "@/components/ui/Tabaka";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Dictionary } from "@/i18n/get-dictionary";
import DogrulamaAkisi from "@/components/account/DogrulamaAkisi";
import { SIKAYET_SEBEPLERI, sikayetHatasi, type SikayetSebebi, type SikayetTuru, type SikayetIletisi } from "@/lib/sikayet";

/**
 * ŞİKÂYET PENCERESİ (30k · 43: ortak pencere + doğrulama)
 *
 * Haber ya da yorum şikâyeti: sebep (7 sabit) + isteğe bağlı açıklama.
 * Kayıt `sikayet_et` ile (iOS'la aynı uç): oturum şart, saatte en çok 20,
 * kendi yorumu ve yayında olmayan içerik reddediliyor; hepsi veritabanında.
 * Şikâyet edilen kişi şikâyet edeni görmez; panelde Şikâyetler'e düşer.
 *
 * ┌─ 43: "ŞİKÂYET OLMUYOR, 400" ⚠️ ─────────────────────────────┐
 * │ Yeni kurulumda e-posta doğrulaması açık; doğrulanmamış okur │
 * │ veritabanından KB438 alıyordu ve pencere yalnız "gönderile- │
 * │ medi" diyordu. Artık pencere doğrulama adımına geçiyor;     │
 * │ doğrulanınca şikâyet kendiliğinden gönderiliyor. Şikâyet    │
 * │ panelden kapatıldıysa (KB442) bu söyleniyor.                │
 * │ Pencere ortak `Tabaka`: açılış/kapanış, Esc, odak tek yerde.│
 * └──────────────────────────────────────────────────────────────┘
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
  const [sebep, setSebep] = useState<SikayetSebebi | null>(null);
  const [not, setNot] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [hata, setHata] = useState<SikayetIletisi | "sebepSec" | null>(null);
  const [dogrulama, setDogrulama] = useState(false);

  useEffect(() => {
    if (!acik) return;
    setSebep(null); setNot(""); setHata(null); setDogrulama(false); setMesgul(false);
  }, [acik]);

  async function gonder(kapan: () => void) {
    if (!sebep || !hedefId) { setHata("sebepSec"); return; }
    setMesgul(true); setHata(null);
    const { error } = await supabaseBrowser().rpc("sikayet_et", {
      p_tur: tur, p_hedef: hedefId, p_sebep: sebep, p_aciklama: not.trim() ? not.trim().slice(0, 500) : null,
    });
    setMesgul(false);
    if (error) {
      const k = sikayetHatasi(error);
      /* doğrulanmamış okur: pencere doğrulamaya geçiyor, seçimler korunuyor */
      if (k === "dogrulaOnce") { setDogrulama(true); return; }
      setHata(k);
      return;
    }
    onSonuc?.(s.alindi, true);
    kapan();
  }

  const metin = (k: SikayetIletisi | "sebepSec") =>
    k === "sebepSec" ? s.sebepSec : k === "kapali" ? dict.etkilesim.reportClosed : s[k];

  return (
    <Tabaka
      acik={acik && Boolean(hedefId)}
      kapat={onKapat}
      baslik={tur === "haber" ? s.haberBaslik : s.yorumBaslik}
      genislik={480}
      yukseklik="oto"
      altlik={dogrulama ? undefined : (kapan) => (
        <div className="kb-sk-alt">
          <button type="button" className="kb-sk-vazgec" onClick={kapan}>{s.vazgec}</button>
          <button type="submit" form="kb-sk-form" className="kb-sk-gonder" disabled={mesgul}>
            {mesgul ? <span className="kb-dg-donen" aria-hidden /> : null}
            {mesgul ? s.gonderiliyor : s.gonder}
          </button>
        </div>
      )}
    >
      {(kapan) => dogrulama ? (
        <div className="kb-sk-dogrulama">
          <DogrulamaAkisi dict={dict} onDogrulandi={() => { setDogrulama(false); void gonder(kapan); }} />
        </div>
      ) : (
        <form id="kb-sk-form" className="kb-sk" data-sikayet-penceresi={tur} noValidate
          onSubmit={(e: FormEvent) => { e.preventDefault(); void gonder(kapan); }}>
          <p className="kb-sk-aciklama">{s.aciklama}</p>
          <fieldset className="kb-sk-sebepler">
            <legend className="sr-only">{s.sebepSec}</legend>
            {SIKAYET_SEBEPLERI.map((k) => (
              <label key={k} className="kb-sk-sebep" data-secili={sebep === k ? "" : undefined}>
                <span>{s.sebepler[k]}</span>
                <input type="radio" name="sikayet-sebep" value={k} checked={sebep === k}
                  onChange={() => { setSebep(k); setHata(null); }} />
                <span className="kb-sk-radyo" aria-hidden />
              </label>
            ))}
          </fieldset>
          <label className="kb-sk-not">
            <span>{s.ekNot}</span>
            <textarea value={not} onChange={(e) => setNot(e.target.value)} maxLength={500} rows={3}
              placeholder={s.ekNotYer} />
          </label>
          {hata && <p className="kb-sk-hata" role="alert">{metin(hata)}</p>}
        </form>
      )}
    </Tabaka>
  );
}
