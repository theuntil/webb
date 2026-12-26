"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Dictionary } from "@/i18n/get-dictionary";
import {
  type Gomu, type GomuDili, type GomuPlatform,
  gomuleriOku, gomuAnahtari, gomuAdresi, cerceveAdresi, hesapAdi,
  ytKapak, ytOynatici, yukseklikOku, ilkYukseklik,
} from "@/lib/gomu";

/* ══════════════════════════════════════════════════════════════
   HABERDE SOSYAL MEDYA — Instagram · X · YouTube · TikTok · Facebook
   (yama 276 · bölüm 38; TikTok ve Facebook 46)

   Haberin metninden sonra, galerinin üstünde. Site editöründeki
   önizleme de AYNI bileşen: yazar okurun göreceğini görüyor.

   ┌─ PLATFORM BETİĞİ SAYFAYA GİRMİYOR ⚠️ ─────────────────────┐
   │ Instagram `embed.js` ve X `widgets.js` YÜKLENMİYOR. Her     │
   │ gönderi platformun KENDİ kökenindeki çerçevede açılıyor     │
   │ (`sandbox`: üst sayfaya gidemez, form açamaz). Yükseklik     │
   │ çerçevenin gönderdiği mesajdan geliyor; mesaj yalnız o       │
   │ çerçeveden VE platformun kökeninden kabul ediliyor.          │
   └──────────────────────────────────────────────────────────────┘
   ┌─ YOUTUBE ÖN YÜZLE ⚠️ ─────────────────────────────────────┐
   │ Oynatıcı okur dokununca yükleniyor (sayfa ~1 MB hafif):     │
   │ önce yalnız küçük resim. Oynatıcı `youtube-nocookie`.        │
   └──────────────────────────────────────────────────────────────┘
   ┌─ HESAPLAR ⚠️ ─────────────────────────────────────────────┐
   │ Instagram hesabı kendi profil çerçevesiyle. X, YouTube,     │
   │ TikTok ve Facebook hesabı için sade bir profil kartı (betik  │
   │ yüklenmez), dokununca hesabı yeni sekmede açıyor.            │
   └──────────────────────────────────────────────────────────────┘
   ┌─ TIKTOK VE FACEBOOK (46) ⚠️ ───────────────────────────────┐
   │ TikTok videosu resmî oynatıcı çerçevesiyle (player/v1),      │
   │ Facebook gönderisi/videosu/Reels'i Facebook'un gömme          │
   │ eklentisiyle (plugins/post.php, video.php). Bu çerçeveler     │
   │ yükseklik bildirmiyor: oran sabit (dikey 9:16, video 16:9).   │
   └──────────────────────────────────────────────────────────────┘
   ┌─ 50: SADE KART ⚠️ ─────────────────────────────────────────┐
   │ Her paylaşım aynı kartta: üstte platform, tür ve "…'da aç";   │
   │ altta yalnız medya. Instagram gönderisi kendi çerçevesiyle     │
   │ (başlık, beğeni, yorum satırları — sayfada ayrı bir site gibi) │
   │ değil, sunucunun aldığı GÖRSELLE geliyor (api/gomu/ig); görsel │
   │ alınamazsa çerçeveye dönülüyor. Hesaplar (Instagram dahil)     │
   │ çerçevesiz profil kartı: Instagram profil çerçevesi son        │
   │ gönderileri çekmeye çalışıp okurun konsoluna hata döküyordu.   │
   │ Her kartın ölçüsü kendi kutusunda (`contain`), çerçeve kendi   │
   │ yüksekliğinden taşamıyor: kartlar üst üste binemiyor.          │
   └──────────────────────────────────────────────────────────────┘
   ┌─ ÇERÇEVE AÇILAMAZSA ⚠️ ───────────────────────────────────┐
   │ Reklam/izleme engelleyiciler bu çerçeveleri sık sık kapatıyor.│
   │ Altındaki "…'da aç" bağlantısı her zaman duruyor; okur      │
   │ boş bir kutuyla baş başa kalmıyor.                           │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export type GomuSozluk = Dictionary["gomu"];

/* ---- tema: X çerçevesi açık/koyu ---- */
function temaAbone(bildir: () => void) {
  const g = new MutationObserver(bildir);
  g.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => g.disconnect();
}
const koyuMu = () => document.documentElement.getAttribute("data-theme") === "dark";
function useKoyu(): boolean {
  return useSyncExternalStore(temaAbone, koyuMu, () => false);
}

/** Tür adı: "Instagram gönderisi", "X hesabı", "YouTube videosu"… */
export function gomuTurAdi(g: Gomu, d: GomuSozluk): string {
  if (g.platform === "instagram") return g.tur === "hesap" ? d.igHesap : g.tur === "reel" ? d.igReel : d.igGonderi;
  if (g.platform === "x") return g.tur === "hesap" ? d.xHesap : d.xGonderi;
  if (g.platform === "tiktok") return g.tur === "hesap" ? d.ttHesap : d.ttVideo;
  if (g.platform === "facebook") return g.tur === "hesap" ? d.fbHesap : g.tur === "reel" ? d.fbReel : g.tur === "video" ? d.fbVideo : d.fbGonderi;
  return g.tur === "hesap" ? d.ytHesap : g.tur === "kisa" ? d.ytKisa : d.ytVideo;
}

function acYazisi(p: GomuPlatform, d: GomuSozluk): string {
  return p === "instagram" ? d.acInstagram : p === "x" ? d.acX : p === "tiktok" ? d.acTiktok : p === "facebook" ? d.acFacebook : d.acYoutube;
}

/** Marka simgesi — sitenin sosyal düğmeleriyle aynı çizim (SosyalBaglantilar) */
export function MarkaSimge({ platform, boyut = 18 }: { platform: GomuPlatform; boyut?: number }) {
  return (
    <svg width={boyut} height={boyut} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      {platform === "instagram" ? (
        <>
          <rect x="2" y="2" width="20" height="20" rx="5.5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none" />
        </>
      ) : platform === "x" ? (
        <path d="M3 3l7.5 9.8L3.4 21h2.2l5.8-6.6L16.5 21H21l-7.9-10.3L20.6 3h-2.2l-5.3 6.1L8.5 3H3z"
          fill="currentColor" stroke="none" />
      ) : platform === "tiktok" ? (
        <path d="M14.5 3h3c.3 2.2 1.7 3.7 3.8 4v3.1c-1.4 0-2.7-.4-3.8-1.1v6.4a5.6 5.6 0 1 1-5.6-5.6c.3 0 .6 0 .9.1v3.2a2.5 2.5 0 1 0 1.7 2.3V3z"
          fill="currentColor" stroke="none" />
      ) : platform === "facebook" ? (
        <path d="M13.6 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3A21 21 0 0 0 14.4 4c-2.3 0-3.9 1.4-3.9 4v2.3H7.9v3h2.6V21h3.1z"
          fill="currentColor" stroke="none" />
      ) : (
        <>
          <rect x="2" y="5" width="20" height="14" rx="4.5" />
          <path d="M10.2 9.2v5.6l4.8-2.8-4.8-2.8z" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}

function DisOk() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

const BAG_REL = "noopener noreferrer nofollow ugc";

/** Kartın üst satırı: platform simgesi, tür (ve hesap), "…'da aç" */
function KartBasi({ g, d }: { g: Gomu; d: GomuSozluk }) {
  return (
    <div className="kb-sg-bas">
      <span className="kb-sg-simge" data-platform={g.platform}>
        <MarkaSimge platform={g.platform} boyut={17} />
      </span>
      <span className="kb-sg-bas-metin">
        <strong>{gomuTurAdi(g, d)}</strong>
        <span>{ALAN_ADI[g.platform]}</span>
      </span>
      <a className="kb-sg-ac" href={gomuAdresi(g)} target="_blank" rel={BAG_REL}>
        <span>{acYazisi(g.platform, d)}</span>
        <DisOk />
      </a>
    </div>
  );
}

/* ── Instagram gönderi/reel/hesap ve X gönderisi: platformun çerçevesi ── */
function CerceveOge({ g, d, dil }: { g: Gomu; d: GomuSozluk; dil: GomuDili }) {
  const koyu = useKoyu();
  const [takili, setTakili] = useState(false);
  const [bildirilen, setBildirilen] = useState<number | null>(null);
  const [acildi, setAcildi] = useState(false);
  const [genislik, setGenislik] = useState(500);
  const kutu = useRef<HTMLDivElement | null>(null);
  const cerceve = useRef<HTMLIFrameElement | null>(null);
  const adres = cerceveAdresi(g, { koyu, dil });

  /* Çerçeve yalnız tarayıcıda: mesaj dinleyicisi çerçeveden ÖNCE kurulmuş oluyor */
  useEffect(() => { setTakili(true); }, []);

  useEffect(() => {
    const el = kutu.current;
    if (!el) return;
    const olc = () => setGenislik(el.clientWidth || 500);
    olc();
    const g2 = new ResizeObserver(olc);
    g2.observe(el);
    return () => g2.disconnect();
  }, []);

  /* 46: TikTok ve Facebook yükseklik bildirmiyor; yüklenince yer tutucu kalkar (onLoad) */
  useEffect(() => {
    function dinle(e: MessageEvent) {
      const f = cerceve.current;
      if (!f || e.source !== f.contentWindow) return;
      const h = yukseklikOku(g.platform, e.origin, e.data);
      if (h !== null) {
        setBildirilen(h);
        setAcildi(true);
      }
    }
    window.addEventListener("message", dinle);
    return () => window.removeEventListener("message", dinle);
  }, [g.platform]);

  /* Tema değişince çerçeve yeniden açılıyor (X kendi temasını adresten alıyor) */
  useEffect(() => { setAcildi(false); }, [adres]);

  const yukseklik = bildirilen ?? ilkYukseklik(g, genislik);
  const ad = gomuTurAdi(g, d);

  return (
    <figure className="kb-sg-oge" data-platform={g.platform} data-tur={g.tur}>
      <KartBasi g={g} d={d} />
      <div
        ref={kutu}
        className="kb-sg-cerceve"
        data-acildi={acildi ? "1" : undefined}
        style={{ height: yukseklik }}
      >
        {!acildi && (
          <div className="kb-sg-yer" aria-hidden>
            <MarkaSimge platform={g.platform} boyut={22} />
            <span>{d.yukleniyor}</span>
          </div>
        )}
        {takili && adres && (
          <iframe
            key={adres}
            ref={cerceve}
            src={adres}
            title={ad}
            loading="lazy"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            allow="fullscreen; encrypted-media; picture-in-picture; clipboard-write"
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setAcildi(true)}
            style={{ height: yukseklik }}
          />
        )}
      </div>
    </figure>
  );
}

/*
 * ── Instagram gönderisi: yalnız görsel (50) ──
 * Görsel sunucudan (api/gomu/ig/<kod>, lib/ig-onizleme.ts). Alınamazsa
 * Instagram'ın kendi çerçevesine dönülüyor: gönderi her durumda görünür.
 */
function IgGonderiOge({ g, d, dil }: { g: Gomu; d: GomuSozluk; dil: GomuDili }) {
  const [cerceve, setCerceve] = useState(false);
  const resim = useRef<HTMLImageElement | null>(null);
  /* ⚠ Sunucuda çizilen resim hidrasyondan ÖNCE düşerse `onError` hiç çalışmıyor */
  useEffect(() => {
    const r = resim.current;
    if (r && r.complete && r.naturalWidth === 0) setCerceve(true);
  }, []);
  if (cerceve) return <CerceveOge g={g} d={d} dil={dil} />;
  return (
    <figure className="kb-sg-oge" data-platform="instagram" data-tur="gonderi">
      <KartBasi g={g} d={d} />
      <a className="kb-sg-ig" href={gomuAdresi(g)} target="_blank" rel={BAG_REL} aria-label={`${gomuTurAdi(g, d)} · ${acYazisi(g.platform, d)}`}>
        <img
          ref={resim}
          src={`/api/gomu/ig/${encodeURIComponent(g.kimlik)}`}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setCerceve(true)}
        />
      </a>
    </figure>
  );
}

/* ── YouTube videosu / kısası: dokununca oynatıcı ── */
function YoutubeOge({ g, d }: { g: Gomu; d: GomuSozluk }) {
  const [oynat, setOynat] = useState(false);
  const [kapakYok, setKapakYok] = useState(false);
  const resim = useRef<HTMLImageElement | null>(null);
  const ad = gomuTurAdi(g, d);

  /* ⚠ Sunucuda çizilen resim hidrasyondan ÖNCE düşerse `onError` hiç çalışmıyor */
  useEffect(() => {
    const r = resim.current;
    if (r && r.complete && r.naturalWidth === 0) setKapakYok(true);
  }, []);

  return (
    <figure className="kb-sg-oge" data-platform="youtube" data-tur={g.tur}>
      <KartBasi g={g} d={d} />
      <div className="kb-sg-yt" data-dikey={g.tur === "kisa" ? "1" : undefined}>
        {oynat ? (
          <iframe
            src={ytOynatici(g.kimlik)}
            title={ad}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            className="kb-sg-yt-dugme"
            onClick={() => setOynat(true)}
            aria-label={`${d.oynat}: ${ad}`}
          >
            {!kapakYok && (
              <img
                ref={resim}
                src={ytKapak(g.kimlik)}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="strict-origin-when-cross-origin"
                onError={() => setKapakYok(true)}
              />
            )}
            <span className="kb-sg-yt-oynat" aria-hidden>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" focusable="false">
                <path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.4 0-1.8l-10-6.4C8.9 4.3 8 4.8 8 5.6z" />
              </svg>
            </span>
          </button>
        )}
      </div>
    </figure>
  );
}

/** Adı olmayan kartın ikinci satırı (kanal kimliğiyle eklenen YouTube kanalı) */
const ALAN_ADI: Record<GomuPlatform, string> = {
  instagram: "instagram.com", x: "x.com", youtube: "youtube.com", tiktok: "tiktok.com", facebook: "facebook.com",
};

/* ── X ve YouTube hesabı: sade profil kartı ── */
function HesapKarti({ g, d }: { g: Gomu; d: GomuSozluk }) {
  const ad = hesapAdi(g);
  const tur = gomuTurAdi(g, d);
  return (
    <figure className="kb-sg-oge" data-platform={g.platform} data-tur="hesap">
      <a className="kb-sg-hesap" href={gomuAdresi(g)} target="_blank" rel={BAG_REL}>
        <span className="kb-sg-simge" data-platform={g.platform}>
          <MarkaSimge platform={g.platform} boyut={20} />
        </span>
        <span className="kb-sg-hesap-metin">
          <strong dir="auto">{ad ?? tur}</strong>
          <span>{ad ? tur : ALAN_ADI[g.platform]}</span>
        </span>
        <span className="kb-sg-hesap-dugme">
          <span>{g.platform === "youtube" ? d.kanalAc : d.profilAc}</span>
          <DisOk />
        </span>
      </a>
    </figure>
  );
}

/** Tek öğe — site editörünün önizlemesi de bunu kullanıyor */
export function GomuOge({ g, d, dil }: { g: Gomu; d: GomuSozluk; dil: GomuDili }) {
  /* 50: Instagram hesabı da profil kartı (profil çerçevesi yok) */
  if (g.tur === "hesap") return <HesapKarti g={g} d={d} />;
  if (g.platform === "youtube") return <YoutubeOge g={g} d={d} />;
  if (g.platform === "instagram" && g.tur === "gonderi") return <IgGonderiOge g={g} d={d} dil={dil} />;
  return <CerceveOge g={g} d={d} dil={dil} />;
}

export default function SosyalGomuler({
  gomuler, d, dil,
}: {
  /** Veritabanından gelen ham değer; bozuk öğeler atlanıyor */
  gomuler: unknown;
  d: GomuSozluk;
  dil: GomuDili;
}) {
  const liste = gomuleriOku(gomuler);
  if (liste.length === 0) return null;
  return (
    <section className="kb-sg" aria-label={d.bolum}>
      {liste.map((g) => (
        <GomuOge key={gomuAnahtari(g)} g={g} d={d} dil={dil} />
      ))}
    </section>
  );
}
