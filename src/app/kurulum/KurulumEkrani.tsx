"use client";

import { useEffect, useRef, useState } from "react";

type Durum = { kip: "bagli" | "eski" | "kurulum"; iptal: boolean; bagliBekliyor: boolean; yonetim?: boolean | null };

const SEBEP: Record<string, string> = {
  kod_bicim: "Kod KBW-XXXX-XXXX-XXXX-XXXX biçiminde olmalı.",
  kod_yanlis: "Kod yanlış. Panelde gösterilen kodu harfi harfine girin.",
  kod_yok: "Bu kodun süresi dolmuş ya da kullanılmış. Panelden yeni bir kod oluşturun.",
  cok_deneme: "Çok fazla deneme yapıldı. Birkaç dakika sonra yeniden deneyin.",
  yonetim_yok: "Yönetim konteynerine ulaşılamadı. Yönetim (admin) uygulaması çalışıyor ve aynı Dokploy ağında mı?",
  zaten_bagli: "Site zaten bağlı. Sayfa yenileniyor…",
  kaynak: "Bu istek sitenin kendi sayfasından gelmeli.",
  rate_limited: "Çok fazla deneme yapıldı. Birkaç dakika sonra yeniden deneyin.",
  hata: "Bağlantı kurulamadı. Kodu yeniden deneyin ya da panelden yeni kod oluşturun.",
};

const R = {
  bg: "#F7F8F9", kart: "#FFFFFF", tx: "#111619", mu: "#66757C", bd: "#E1E5E8",
  ac: "#A31E1A", ok: "#1D8F3F", okBg: "#E8F5EC", uyBg: "#FDF3E7", uyTx: "#8A4B08", hBg: "#FBEAE9",
};

export default function KurulumEkrani({ ilk }: { ilk: Durum }) {
  const [d, setD] = useState<Durum>(ilk);
  const [kod, setKod] = useState("");
  const [is, setIs] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [bitti, setBitti] = useState(false);
  const girdi = useRef<HTMLInputElement>(null);

  /* durum: yönetime ulaşılabiliyor mu, bağlantı kuruldu mu (5 sn'de bir) */
  useEffect(() => {
    let son = false;
    const oku = () => fetch("/api/kurulum/durum", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: Durum) => {
        if (son) return;
        setD(j);
        if (j.kip === "bagli") { setBitti(true); setTimeout(() => window.location.assign("/"), 1500); }
      })
      .catch(() => undefined);
    void oku();
    const t = setInterval(oku, 5000);
    return () => { son = true; clearInterval(t); };
  }, []);

  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (is) return;
    setIs(true);
    setHata(null);
    try {
      const r = await fetch("/api/kurulum/baglan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kod }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; sebep?: string; error?: string; paket?: boolean };
      if (j.ok) {
        setBitti(true);
        setTimeout(() => window.location.assign("/"), j.paket ? 1500 : 4000);
        return;
      }
      setHata(SEBEP[j.sebep ?? j.error ?? "hata"] ?? SEBEP.hata);
      if (j.sebep === "zaten_bagli") setTimeout(() => window.location.reload(), 1500);
      girdi.current?.focus();
    } catch {
      setHata(SEBEP.hata);
    } finally {
      setIs(false);
    }
  };

  const bicimle = (v: string) => {
    const s = v.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^KBW/, "").slice(0, 16);
    const p = s.match(/.{1,4}/g) ?? [];
    return s ? "KBW-" + p.join("-") : "";
  };

  const tamam = /^KBW(-[0-9A-Z]{4}){4}$/.test(kod);

  return (
    <main style={{ minHeight: "100dvh", background: R.bg, color: R.tx, display: "grid", placeItems: "center", padding: "32px 16px", boxSizing: "border-box", fontFamily: "Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif" }}>
      <div style={{ width: "100%", maxWidth: 520, background: R.kart, border: `1px solid ${R.bd}`, borderRadius: 18, padding: "32px 28px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: R.ac }}>Kurulum</span>
          <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.15, fontWeight: 800 }}>Siteyi yönetim paneline bağla</h1>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: R.mu }}>
            Bu sitenin ayarları (veritabanı, medya, anahtarlar) yönetim panelinden gelir; sunucuya hiçbir değişken yazılmaz.
          </p>
        </div>

        {d.iptal && !bitti && (
          <div role="alert" style={{ background: R.hBg, color: R.ac, borderRadius: 12, padding: "12px 14px", fontSize: 14, lineHeight: 1.5 }}>
            Bu sitenin bağlantısı yönetim panelinden kesildi; önbellekteki anahtarlar silindi. Yeniden bağlamak için panelden yeni bir kod alın.
          </div>
        )}
        {d.kip === "eski" && !bitti && (
          <div style={{ background: R.uyBg, color: R.uyTx, borderRadius: 12, padding: "12px 14px", fontSize: 14, lineHeight: 1.5 }}>
            Site şu an eski ortam değişkenleriyle çalışıyor. Bağladığınızda ayarlar panelden gelir ve ortam değişkenleri silinebilir.
          </div>
        )}
        {d.bagliBekliyor && !bitti && (
          <div style={{ background: R.uyBg, color: R.uyTx, borderRadius: 12, padding: "12px 14px", fontSize: 14, lineHeight: 1.5 }}>
            Site bağlı ama ayarlar henüz alınamadı. Yönetim konteyneri açılınca site kendiliğinden açılacak.
          </div>
        )}

        {bitti ? (
          <div role="status" style={{ background: R.okBg, color: R.ok, borderRadius: 12, padding: "16px", fontSize: 15, fontWeight: 600, lineHeight: 1.5 }}>
            Bağlandı. Ayarlar alındı, site açılıyor…
          </div>
        ) : !d.bagliBekliyor && (
          <>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 15, lineHeight: 1.6, display: "flex", flexDirection: "column", gap: 4 }}>
              <li>Yönetim panelinde <b>Ayarlar › Altyapı</b> sekmesini açın.</li>
              <li><b>Bağlantı kodu oluştur</b> düğmesine basın (kod 30 dakika geçerli, tek kullanımlık).</li>
              <li>Kodu aşağıya girin.</li>
            </ol>
            <form onSubmit={gonder} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label htmlFor="kod" style={{ fontSize: 14, fontWeight: 600 }}>Bağlantı kodu</label>
              <input
                id="kod" ref={girdi} value={kod} autoFocus autoComplete="off" spellCheck={false} inputMode="text"
                placeholder="KBW-XXXX-XXXX-XXXX-XXXX" aria-invalid={!!hata} aria-describedby={hata ? "kod-hata" : undefined}
                onChange={(e) => setKod(bicimle(e.target.value))}
                style={{ height: 52, borderRadius: 12, border: `1.5px solid ${hata ? R.ac : R.bd}`, padding: "0 16px", fontSize: 18, letterSpacing: ".08em", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", outline: "none", boxSizing: "border-box", width: "100%" }}
              />
              {hata && <div id="kod-hata" role="alert" style={{ color: R.ac, fontSize: 14, lineHeight: 1.45 }}>{hata}</div>}
              <button
                type="submit" disabled={!tamam || is}
                style={{ height: 52, borderRadius: 999, border: "none", background: tamam && !is ? R.tx : R.bd, color: tamam && !is ? "#fff" : R.mu, fontSize: 16, fontWeight: 700, cursor: tamam && !is ? "pointer" : "default" }}
              >
                {is ? "Bağlanıyor…" : "Bağla"}
              </button>
            </form>
          </>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: R.mu, borderTop: `1px solid ${R.bd}`, paddingTop: 16 }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, background: d.yonetim === false ? R.ac : d.yonetim ? R.ok : R.bd, flex: "none" }} />
          {d.yonetim === false
            ? "Yönetim konteynerine ulaşılamıyor. Yönetim uygulaması çalışıyor ve aynı Dokploy ağında mı?"
            : d.yonetim ? "Yönetim konteynerine ulaşılıyor." : "Yönetim konteyneri denetleniyor…"}
        </div>
      </div>
    </main>
  );
}
