"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { kullaniciAdiGecerli, kullaniciAdiHatasi } from "@/lib/hesap-ayar";
import type { Dictionary } from "@/i18n/get-dictionary";

/**
 * KULLANICI ADI ALANI (44) — kayıt akışı, profil tamamlama ve Ayarlar aynı alanı kullanıyor.
 *
 * Yazarken veritabanına sorulur (`username_available`, 450 ms sonra);
 * kural (3–24, küçük harf/rakam, tire yalnız arada) önce burada denetlenir.
 * Kişinin şu anki adı ("ayni") geçerli sayılır: kayıtta kendiliğinden
 * verilen adı da seçebilir; Ayarlar'da aynı adı kaydetmek anlamsız olduğu
 * için orada düğme kapalı kalır (`aynisiGecerli`).
 */
export type KullaniciAdiDurumu = "bos" | "bakiliyor" | "uygun" | "ayni" | "alinmis" | "kural";

export function useKullaniciAdiDurumu(deger: string, mevcut: string, etkin: boolean): KullaniciAdiDurumu {
  const [durum, setDurum] = useState<KullaniciAdiDurumu>("bos");

  useEffect(() => {
    if (!etkin) return;
    const v = deger.trim().toLowerCase();
    if (!v) { setDurum("bos"); return; }
    if (mevcut && v === mevcut) { setDurum("ayni"); return; }
    if (!kullaniciAdiGecerli(v)) { setDurum("kural"); return; }
    setDurum("bakiliyor");
    let iptal = false;
    const id = window.setTimeout(() => {
      void (async () => {
        try {
          const { data, error } = await supabaseBrowser().rpc("username_available", { p_username: v });
          if (!iptal) setDurum(error ? "kural" : data ? "uygun" : "alinmis");
        } catch {
          if (!iptal) setDurum("kural");
        }
      })();
    }, 450);
    return () => { iptal = true; window.clearTimeout(id); };
  }, [deger, mevcut, etkin]);

  return durum;
}

/**
 * Seçilen adı kaydeder. Şu anki adla aynıysa veritabanına gitmez (30 günlük
 * değişim kilidi boşuna başlamasın, yarıda kalan kayıt yeniden denenebilsin).
 * Hata yoksa null, varsa okura gösterilecek cümle.
 */
export async function kullaniciAdiKaydet(deger: string, mevcut: string, dict: Dictionary): Promise<string | null> {
  const v = deger.trim().toLowerCase();
  if (mevcut && v === mevcut) return null;
  const { error } = await supabaseBrowser().rpc("change_username", { p_username: v });
  if (!error) return null;
  const k = kullaniciAdiHatasi(error);
  return k === "alinmis" ? dict.profile.usernameTaken
    : k === "kural" ? dict.profile.usernameRules
    : k === "kilitli" ? dict.profile.usernameLocked
    : k === "ayrilmis" ? dict.hesapAyar.kullaniciAdiAyrilmis
    : k === "oturum" ? dict.profile.sessionExpired
    : dict.common.error;
}

export default function KullaniciAdiAlani({
  id, deger, degistir, durum, dict, etiketGorunur = true, ilk = false, not,
}: {
  id: string;
  deger: string;
  degistir: (v: string) => void;
  durum: KullaniciAdiDurumu;
  dict: Dictionary;
  /** pencere başlığı zaten "Kullanıcı adı" ise etiket yalnız ekran okuyucuda */
  etiketGorunur?: boolean;
  /** adım açılınca odak buraya */
  ilk?: boolean;
  /** durum yokken gösterilecek açıklama */
  not?: string;
}) {
  const ipucu =
    durum === "bakiliyor" ? { metin: dict.common.loading, tur: "" }
    : durum === "uygun" || durum === "ayni" ? { metin: dict.profile.usernameFree, tur: "iyi" }
    : durum === "alinmis" ? { metin: dict.profile.usernameTaken, tur: "kotu" }
    : durum === "kural" ? { metin: dict.profile.usernameRules, tur: "kotu" }
    : { metin: not ?? dict.profile.usernameNote, tur: "" };

  return (
    <div className="kb-akis-alan">
      <label className={etiketGorunur ? "kb-akis-etiket" : "sr-only"} htmlFor={id}>{dict.profile.username}</label>
      <span className="kb-ayar-onek">
        <span aria-hidden>@</span>
        <input
          id={id} className="field kb-akis-girdi" value={deger} maxLength={24}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username"
          data-ilk-alan={ilk ? "" : undefined}
          aria-invalid={durum === "alinmis" || durum === "kural" || undefined}
          aria-describedby={`${id}-ipucu`}
          onChange={(e) => degistir(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
        />
      </span>
      <span id={`${id}-ipucu`} className="kb-ayar-ipucu" data-tur={ipucu.tur || undefined} role="status" aria-live="polite">
        {ipucu.metin}
      </span>
    </div>
  );
}
