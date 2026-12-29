"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode, type MouseEvent } from "react";

/**
 * HESAP SEKMELERİ ARASI GEÇİŞ (44)
 *
 * Sekmeler `?tab=` ile sunucudan geliyor; tıklayınca yeni sayfa gelene
 * kadar eski içerik donuk kalıyordu (bir şey olmuyor sanılıyordu). Artık
 * tıklanan sekme hemen etkin görünür, içerik yerine aynı ölçüde iskelet
 * gelir; yeni içerik yumuşakça (opaklık + 6 px) belirir. Tarayıcının geri
 * düğmesi ya da yeni sekmede açma etkilenmez.
 */
interface Gecis { aktif: string; bekleyen: string | null; bekle: (k: string) => void }

const Baglam = createContext<Gecis>({ aktif: "", bekleyen: null, bekle: () => undefined });

export function HesapGecisSaglayici({ aktif, children }: { aktif: string; children: ReactNode }) {
  const [durum, setDurum] = useState<{ aktif: string; bekleyen: string | null }>({ aktif, bekleyen: null });
  /* yeni sayfa geldi (etkin sekme değişti): iskelet kalkar — türetilmiş durum, etki beklenmez */
  let bekleyen = durum.bekleyen;
  if (durum.aktif !== aktif) {
    bekleyen = null;
    setDurum({ aktif, bekleyen: null });
  }
  /* sayfa gelmezse (ağ koptu) iskelet sonsuza kadar kalmasın: eski içerik geri gelir */
  useEffect(() => {
    if (!bekleyen) return;
    const t = window.setTimeout(() => setDurum((d) => ({ ...d, bekleyen: null })), 8000);
    return () => window.clearTimeout(t);
  }, [bekleyen]);
  const bekle = (k: string) => setDurum((d) => ({ ...d, bekleyen: k }));
  return <Baglam.Provider value={{ aktif, bekleyen, bekle }}>{children}</Baglam.Provider>;
}

/** Sekme bağlantısı: tıklayınca hemen etkin görünür ve içerik iskelete döner */
export function SekmeBag({
  k, href, className, children, etiket,
}: {
  k: string;
  href: string;
  className?: string;
  children: ReactNode;
  etiket?: string;
}) {
  const { aktif, bekleyen, bekle } = useContext(Baglam);
  const secili = (bekleyen ?? aktif) === k;
  function tikla(e: MouseEvent<HTMLAnchorElement>) {
    /* yeni sekme/pencere ya da aynı sekme: iskelet yok */
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || k === aktif) return;
    bekle(k);
  }
  return (
    <Link href={href} className={className} aria-current={secili ? "page" : undefined} aria-label={etiket} onClick={tikla}>
      {children}
    </Link>
  );
}

/**
 * Bölüm başlığı (50).
 *
 * ┌─ BAŞLIK ESKİ SEKMEDE KALIYORDU ⚠️ ─────────────────────────────┐
 * │ Sekme bağlantısı ve içerik iskeleti tıklayınca hemen değişiyor, │
 * │ ama başlık sunucudan gelen sayfanın parçasıydı: Bildirimler'den │
 * │ Kaydedilenler'e geçerken yeni sayfa gelene kadar başlık         │
 * │ "Bildirimler" ve sağında bildirimlerin düğmeleri kalıyordu.     │
 * │ Başlık artık geçişi izliyor: tıklanan sekmenin adı hemen         │
 * │ yazılıyor, eski sekmenin eylem düğmeleri gizleniyor.            │
 * └────────────────────────────────────────────────────────────────┘
 */
export function HesapBaslik({
  baslik, etiketler, eylem,
}: {
  baslik: string;
  /** Sekme anahtarı → başlık (kabuk tüm sekmelerin adını veriyor) */
  etiketler: Record<string, string>;
  eylem?: ReactNode;
}) {
  const { aktif, bekleyen } = useContext(Baglam);
  const gecis = bekleyen !== null && bekleyen !== aktif;
  return (
    <div className="kb-acc-ustbaslik">
      <div style={{ minWidth: 0 }}>
        <h1>{gecis ? (etiketler[bekleyen] ?? baslik) : baslik}</h1>
      </div>
      {gecis ? null : eylem}
    </div>
  );
}

/** Sekme içeriği: geçişte iskelet, gelince yumuşak beliriş */
export function HesapIcerik({ children }: { children: ReactNode }) {
  const { aktif, bekleyen } = useContext(Baglam);
  if (bekleyen && bekleyen !== aktif) return <HesapIskelet tur={bekleyen} />;
  return <div key={aktif} className="kb-acc-gecis">{children}</div>;
}

/** Sekmeye göre iskelet: profil kartı ya da satır listesi (gerçek kartla aynı ölçüde) */
export function HesapIskelet({ tur }: { tur: string }) {
  const gorselli = tur === "saved" || tur === "likes" || tur === "comments" || tur === "profile";
  return (
    <div className="kb-acc-iskelet2" aria-busy="true" aria-live="polite">
      {tur === "profile" ? <span className="kb-acc-isk-kart" /> : null}
      <div className="kb-acc-kart">
        {Array.from({ length: tur === "profile" ? 4 : 6 }).map((_, i) => (
          <div key={i} className="kb-acc-isk-satir">
            {gorselli ? <span className="kb-acc-isk-gorsel" /> : <span className="kb-acc-isk-simge" />}
            <span className="kb-acc-isk-metin">
              <span style={{ width: `${78 - (i % 3) * 14}%` }} />
              <span style={{ width: `${46 - (i % 2) * 12}%` }} />
            </span>
            <span className="kb-acc-isk-dugme" />
          </div>
        ))}
      </div>
    </div>
  );
}
