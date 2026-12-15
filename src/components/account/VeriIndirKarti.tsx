"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSozluk } from "@/i18n/SozlukBaglami";
import Icon from "@/components/ui/Icon";

/**
 * VERİLERİMİ İNDİR (32 · S-07 — KVKK m.11 erişim/taşınabilirlik)
 *
 * `hesabimin_verisi()` hesabın kişisel verisini tek JSON'da döndürür: hesap, profil, yorumlar, beğeniler,
 * kayıtlı haberler, takipler, bildirim tercihleri, cihazlar, onaylar, giriş geçmişi, bülten. Şifre, kod,
 * jeton ve özet alanları veritabanında ayıklanır (kb_disa_satir). Yalnız oturum sahibi kendi verisini alır;
 * hesap başına saatte en çok 3 indirme (KB429). Dosya tarayıcıda oluşturulur, sunucuda saklanmaz.
 */
type Durum = { tur: "hazir" } | { tur: "mesgul" } | { tur: "bitti" } | { tur: "hata"; metin: string };

export default function VeriIndirKarti() {
  const d = useSozluk();
  const [durum, setDurum] = useState<Durum>({ tur: "hazir" });

  async function indir() {
    setDurum({ tur: "mesgul" });
    const { data, error } = await supabaseBrowser().rpc("hesabimin_verisi");
    if (error || !data) {
      setDurum({ tur: "hata", metin: error?.code === "KB429" ? d.profile.dataExportRate : d.profile.dataExportFailed });
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `verilerim-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setDurum({ tur: "bitti" });
  }

  return (
    <section style={{ background: "var(--s1)", border: "1px solid var(--bd)", borderRadius: 16, padding: 20 }}>
      <h3 style={{ fontSize: 15.5, fontWeight: 800, margin: "0 0 8px" }}>{d.profile.dataExport}</h3>
      <p style={{ fontSize: 13, color: "var(--mu)", lineHeight: 1.6, margin: "0 0 14px" }}>{d.profile.dataExportNote}</p>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={indir}
          disabled={durum.tur === "mesgul"}
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7,
            padding: "11px 20px", borderRadius: 14, background: "var(--s2)", border: "1px solid var(--bd)",
            color: "var(--tx)", fontSize: 14, fontWeight: 700, cursor: "pointer",
            opacity: durum.tur === "mesgul" ? 0.6 : 1,
          }}
        >
          <Icon name="download" size={15} />
          {durum.tur === "mesgul" ? d.profile.dataExportBusy : d.profile.dataExport}
        </button>
        {(durum.tur === "bitti" || durum.tur === "hata") && (
          <span role="status" style={{
            display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600,
            color: durum.tur === "bitti" ? "#30D158" : "#E5484D",
          }}>
            <Icon name={durum.tur === "bitti" ? "check" : "warn"} size={14} />
            {durum.tur === "bitti" ? d.profile.dataExportDone : durum.metin}
          </span>
        )}
      </div>
    </section>
  );
}
