"use client";
import { useState } from "react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import BultenSonuc from "@/components/site/BultenSonuc";
import { supabaseBrowser } from "@/lib/supabase/client";
import { bultenYolu } from "@/lib/bulten-yol";
import type { Dictionary } from "@/i18n/get-dictionary";
import { href, type Locale } from "@/i18n/config";

/* ══════════════════════════════════════════════════════════════
   ABONELİKTEN ÇIKIŞ — 51: DÜĞMEYLE (bağlantıyı açmak çıkarmaz)

   ┌─ NEDEN ⚠️ ──────────────────────────────────────────────────┐
   │ Sayfa açılır açılmaz (GET) çıkış yapılıyordu. Kurumsal posta │
   │ tarayıcıları (Safe Links, Mimecast…) maildeki bağlantıları   │
   │ okura göstermeden açıyor: abone hiç dokunmadan listeden      │
   │ düşüyor ve "Geri al"ı hiç görmüyordu. Artık bağlantı yalnız  │
   │ bu sayfayı açar; çıkış tek düğmeyle (POST, aynı RFC 8058     │
   │ ucu). Posta istemcisinin kendi "Abonelikten çık" düğmesi     │
   │ (List-Unsubscribe-Post) eskisi gibi tek tıkla çalışır.        │
   └───────────────────────────────────────────────────────────────┘
   Baskı yok: çıkış birincil düğme; günlük abonede yanında sessiz
   bir "haftalığa geç" önerisi ve tercihler bağlantısı.
   ══════════════════════════════════════════════════════════════ */
export default function BultenCikisOnay({
  locale, dict, token, eposta, gunluk,
}: {
  locale: Locale;
  dict: Dictionary;
  token: string;
  /** sunucudan maskeli gelir */
  eposta: string;
  /** abone günlük bülten alıyor (haftalığa geçme önerisi) */
  gunluk: boolean;
}) {
  const t = dict.bulten;
  const [durum, setDurum] = useState<"soru" | "gidiyor" | "cikti" | "hata">("soru");
  const [haftalik, setHaftalik] = useState<"bos" | "gidiyor" | "tamam" | "hata">("bos");

  async function cik() {
    setDurum("gidiyor");
    try {
      const y = await fetch(`/api/bulten/cikis?token=${encodeURIComponent(token)}`, { method: "POST" });
      setDurum(y.ok ? "cikti" : "hata");
    } catch {
      setDurum("hata");
    }
  }

  async function haftalikGec() {
    setHaftalik("gidiyor");
    const { data, error } = await supabaseBrowser().rpc("newsletter_tercih_yaz", { p_token: token, p_siklik: "haftalik" });
    setHaftalik(!error && data === true ? "tamam" : "hata");
  }

  if (durum === "cikti") {
    return (
      <BultenSonuc
        ok
        baslik={t.cikisBaslik}
        metin={t.cikisMetin}
        eylemAdres={href(locale, "home")}
        eylemEtiket={dict.nav.home}
        geriToken={token}
        geriEtiket={t.geriAl}
        geriBasarili={t.geriAlindi}
        geriHata={t.geriHata}
      />
    );
  }

  return (
    <div className="kb-bt kb-bt-kart kb-bt-orta">
      <span className="kb-bt-simge" data-ton="notr" aria-hidden><Icon name="mail" size={30} /></span>
      <h1 className="kb-bt-baslik">{haftalik === "tamam" ? t.haftalikGecildi : t.cikisSoru}</h1>
      <p className="kb-bt-alt">{haftalik === "tamam" ? t.haftalikGecildiMetin : t.cikisSoruMetin}</p>
      <p className="kb-bt-eposta">{eposta}</p>

      {haftalik === "tamam" ? (
        <Link href={href(locale, "home")} className="kb-bp-gonder" style={{ alignSelf: "stretch" }}>{dict.nav.home}</Link>
      ) : (
        <>
          <button type="button" className="kb-bp-gonder kb-bt-cik" onClick={() => void cik()} disabled={durum === "gidiyor"}
            aria-busy={durum === "gidiyor" || undefined} style={{ alignSelf: "stretch" }}>
            {durum === "gidiyor" ? <><span className="kb-bp-donen" aria-hidden />{t.gonderiliyor}</> : t.cikisYap}
          </button>
          {durum === "hata" ? <p role="alert" className="kb-bt-mesaj">{dict.common.error}</p> : null}
          {gunluk ? (
            <div className="kb-bt-oneri">
              <span>{t.cikisOner}</span>
              <button type="button" className="kb-bt-ikincil" onClick={() => void haftalikGec()} disabled={haftalik === "gidiyor"}>
                {haftalik === "gidiyor" ? t.gonderiliyor : t.haftalikGec}
              </button>
              {haftalik === "hata" ? <span role="alert" className="kb-bt-mesaj">{dict.common.error}</span> : null}
            </div>
          ) : null}
        </>
      )}
      <p className="kb-bt-cikis">
        <a href={bultenYolu(locale, "bulten-tercih", token)}>{t.tercihleriYonet}</a>
      </p>
    </div>
  );
}
