"use client";
import { useEffect, useState, type ReactNode } from "react";

/* ══════════════════════════════════════════════════════════════
   BİLDİRİM ÖNİZLEMESİ (42) — bülten ve bildirim pencerelerinin ortak kartı

   Telefonun kilit ekranındaki bildirim gibi tek kart; gerçek başlıklar
   sırayla geliyor.

   ┌─ ANİMASYON NEDEN BOZUKTU ⚠️ ─────────────────────────────────┐
   │ · Başlıklar sunucudan gelince kart BAŞTAN kuruluyordu: örnek  │
   │   metinle inen kart yarıda kayboluyor, ikinci kez iniyordu.    │
   │ · Yenisi inerken eskisi aynı yerde sönüyordu: iki kartın       │
   │   yazıları üst üste biniyordu (kısa başlık uzunun üstünde).    │
   │ · Bültende üç kartlık yığın değişirken kartın içi ayrı sönüyor,│
   │   ara karelerde iki metin birlikte görünüyordu.                │
   │ Şimdi: başlıklar gelene dek (en çok 0,7 sn) yer ayrılıyor, kart│
   │ BİR KEZ iniyor; her değişimde önce eskisi tamamen çıkıyor, sonra│
   │ yenisi iniyor — aynı anda tek kart. Başlıklar sonradan değişirse│
   │ (şehir seçildi) aynı geçişle değişiyor, metin yerinde atlamıyor.│
   │ Kartın boyu sabit (iki satır): pencere zıplamıyor. Yalnız       │
   │ transform/opacity; hareket azaltılmışsa sabit. En çok iki tur   │
   │ dönüp en yeni başlıkta duruyor; sekme arkadayken dönmüyor.      │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

const BEKLE_MS = 700;
const CIKIS_MS = 240;
const AYRAC = "\u0001";

function azHareket(): boolean {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

export default function BildirimOnizleme({
  metinler, gonderen, konu, zaman, ornek, simge, durdu = false, aralikMs = 3400, gecikmeMs = 160,
}: {
  /** null: başlıklar yükleniyor; boş dizi: başlık yok (örnek metin) */
  metinler: string[] | null;
  /** Kalın satır (şehir/"Son dakika" ya da bülten adı) */
  gonderen: string;
  /** İsteğe bağlı konu satırı (bülten: "Bugünün öne çıkanları") */
  konu?: string;
  /** "şimdi" */
  zaman: string;
  /** Başlık hiç gelmezse kartın metni */
  ornek: string;
  /** Kartın simgesi */
  simge: ReactNode;
  /** Sonuç ekranı: dönmesin */
  durdu?: boolean;
  aralikMs?: number;
  /** Pencerenin kendi açılışı bitsin diye ilk inişin gecikmesi */
  gecikmeMs?: number;
}) {
  const [hareketsiz] = useState(azHareket);
  /** Kartta gösterilen liste (yalnız geçişle değişir); null: henüz inmedi */
  const [gosterilen, setGosterilen] = useState<string[] | null>(null);
  const [sira, setSira] = useState(0);
  const [faz, setFaz] = useState<"gir" | "cik">("gir");
  /** Liste değiştiğinde kart yeniden kurulsun (yeni iniş) */
  const [surum, setSurum] = useState(0);

  const hedef = metinler && metinler.length ? metinler : null;
  const imza = hedef ? hedef.join(AYRAC) : "";
  const gosterilenImza = gosterilen ? gosterilen.join(AYRAC) : "";

  /* İlk iniş: başlıklar gelince ya da en geç 0,7 sn sonra (örnek metinle) */
  useEffect(() => {
    if (gosterilen !== null) return;
    if (metinler !== null) { setGosterilen(metinler.length ? metinler : [ornek]); return; }
    const z = window.setTimeout(() => setGosterilen((g) => g ?? [ornek]), BEKLE_MS);
    return () => window.clearTimeout(z);
  }, [gosterilen, metinler, ornek]);

  /* Başlıklar sonradan geldi ya da değişti: önce eski kart çıkıyor, sonra yeni liste iniyor */
  useEffect(() => {
    if (gosterilen === null || !hedef || imza === gosterilenImza) return;
    if (hareketsiz) { setGosterilen(hedef); setSira(0); return; }
    setFaz("cik");
    const z = window.setTimeout(() => {
      setGosterilen(hedef);
      setSira(0);
      setSurum((s) => s + 1);
      setFaz("gir");
    }, CIKIS_MS);
    return () => window.clearTimeout(z);
  }, [gosterilen, hedef, imza, gosterilenImza, hareketsiz]);

  /* Sonuç ekranında (ya da hareket azaltılmışsa) kart görünür kalsın */
  useEffect(() => { if (durdu || hareketsiz) setFaz("gir"); }, [durdu, hareketsiz]);

  /* Döngü: her adımda önce çıkış, sonra iniş; en çok iki tur, sonunda en yeni başlık önde */
  const n = gosterilen?.length ?? 0;
  useEffect(() => {
    if (!gosterilen || hareketsiz || durdu || n < 2) return;
    const enCok = n * 2;
    let tik = 0;
    let cikis: number | undefined;
    const z = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      tik += 1;
      if (tik >= enCok) window.clearInterval(z);
      setFaz("cik");
      cikis = window.setTimeout(() => {
        setSira((k) => k + 1);
        setFaz("gir");
      }, CIKIS_MS);
    }, aralikMs);
    return () => { window.clearInterval(z); if (cikis !== undefined) window.clearTimeout(cikis); };
  }, [gosterilen, hareketsiz, durdu, n, aralikMs]);

  const metin = gosterilen ? gosterilen[sira % Math.max(1, n)] ?? ornek : ornek;
  const ilk = sira === 0 && surum === 0;

  return (
    <div className="kb-on" data-konu={konu ? "" : undefined} aria-hidden>
      {gosterilen ? (
        <div
          key={`${surum}-${sira}`}
          className="kb-on-kart"
          data-faz={hareketsiz ? "dur" : faz}
          style={ilk && !hareketsiz && faz === "gir" ? { animationDelay: `${gecikmeMs}ms` } : undefined}
        >
          <span className="kb-on-simge">{simge}</span>
          <span className="kb-on-ic">
            <span className="kb-on-ust">
              <span className="kb-on-gonderen" dir="auto">{gonderen}</span>
              <span className="kb-on-zaman">{zaman}</span>
            </span>
            {konu ? <span className="kb-on-konu" dir="auto">{konu}</span> : null}
            <span className="kb-on-metin" dir="auto">{metin}</span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
