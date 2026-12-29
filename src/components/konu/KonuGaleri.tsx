"use client";
import { useMemo, useState } from "react";
import type { MediaRow } from "@/lib/types";
import Gallery from "@/components/article/Gallery";
import { useSozluk } from "@/i18n/SozlukBaglami";
import type { KonuBelgeOkur, KonuMedyaOkur } from "@/lib/queries";
import { publicConfig } from "@/lib/config";

/* ══════════════════════════════════════════════════════════════
   KONUNUN MEDYA ARŞİVİ (74)

   Görsel, video ve ses. Görseller ve videolar ızgarada (ilk kare büyük),
   dokununca TAM EKRAN GALERİ: sağ/sol oklar, klavye okları, dokunmatik
   kaydırma, küçük resim şeridi ve açıklama satırı — haber galerisinin
   kendisi (`article/Gallery`). Ses kayıtları ayrı listede, oynatıcıyla.

   ┌─ KONU MEDYASI `MediaRow` BİÇİMİNE ÇEVRİLİYOR ⚠️ ─────────────┐
   │ `variants: { direct: true }`: anahtar klasör değil DOSYA.     │
   │ `pickImage`, `videoSrc` ve `posterFor` bu işareti görünce     │
   │ anahtarı olduğu gibi kullanıyor; işaret olmasa `/card.avif`   │
   │ eklenir ve bütün görseller 404 verirdi.                         │
   │ Izgarada küçük kopya (480 px) ya da videonun kapak karesi;    │
   │ galeride asıl dosya.                                            │
   └──────────────────────────────────────────────────────────────┘

   75 · BELGELER (PDF, metin, Word, Excel, PowerPoint, ZIP) ayrı listede:
   önizleme görseli (PDF'in ilk sayfası) ya da türün simgesi, adı, boyutu
   ve indirme bağlantısı. Depo belgeyi "indirilecek" diye sunar (satır içi
   açılmaz); bağlantı yeni sekmede değil, indirme olarak çalışır.
   ══════════════════════════════════════════════════════════════ */

const ILK_GOSTERIM = 11;
type Sekme = "hepsi" | "gorsel" | "video" | "ses";

function turu(m: KonuMedyaOkur): "gorsel" | "video" | "ses" {
  if (m.tur === "video" || m.tur === "ses" || m.tur === "gorsel") return m.tur;
  return m.mime_type?.startsWith("video/") ? "video" : m.mime_type?.startsWith("audio/") ? "ses" : "gorsel";
}

function sureMetni(sn: number | null | undefined): string {
  if (!sn || !Number.isFinite(sn) || sn <= 0) return "";
  const t = Math.round(sn);
  const s = t % 60, d = Math.floor(t / 60) % 60, sa = Math.floor(t / 3600);
  const p = (n: number) => String(n).padStart(2, "0");
  return sa ? `${sa}:${p(d)}:${p(s)}` : `${d}:${p(s)}`;
}

type BelgeTuru = "pdf" | "word" | "excel" | "sunum" | "tablo" | "arsiv" | "metin";
const BELGE_ADI: Record<BelgeTuru, string> = { pdf: "PDF", word: "Word", excel: "Excel", sunum: "PowerPoint", tablo: "CSV", arsiv: "ZIP", metin: "TXT" };

function belgeTuru(mime: string, ad: string): BelgeTuru {
  const m = mime.toLowerCase();
  const uz = /\.([a-z0-9]{2,5})$/i.exec(ad)?.[1]?.toLowerCase() ?? "";
  if (m === "application/pdf" || uz === "pdf") return "pdf";
  if (m.includes("wordprocessingml") || m === "application/msword" || uz === "doc" || uz === "docx") return "word";
  if (m.includes("spreadsheetml") || m === "application/vnd.ms-excel" || uz === "xls" || uz === "xlsx") return "excel";
  if (m.includes("presentationml") || m === "application/vnd.ms-powerpoint" || uz === "ppt" || uz === "pptx") return "sunum";
  if (m === "text/csv" || uz === "csv") return "tablo";
  if (m === "application/zip" || uz === "zip") return "arsiv";
  return "metin";
}

function boyutMetni(b: number | null | undefined): string {
  if (!b || !Number.isFinite(b) || b <= 0) return "";
  const birim = ["B", "KB", "MB", "GB"];
  let i = 0, v = b;
  while (v >= 1024 && i < birim.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString("tr-TR", { maximumFractionDigits: i ? 1 : 0 })} ${birim[i]}`;
}

export default function KonuGaleri({ medya, belgeler = [] }: { medya: KonuMedyaOkur[]; belgeler?: KonuBelgeOkur[] }) {
  const d = useSozluk();
  const [acik, setAcik] = useState(false);
  const [indeks, setIndeks] = useState(0);
  const [hepsi, setHepsi] = useState(false);
  const [sekme, setSekme] = useState<Sekme>("hepsi");
  /* görsel adresleri `lib/media.ts` ile aynı tabandan (CDN; yapılandırma istemciye açık) */
  const taban = publicConfig().cdnBase.replace(/\/+$/, "");
  const adres = (k: string | null | undefined) => (k && taban ? `${taban}/${k.split("/").map(encodeURIComponent).join("/")}` : null);

  /* galeri: görsel ve video (sıra korunur); ses ayrı */
  const gorunur = useMemo(() => medya.filter((m) => turu(m) !== "ses"), [medya]);
  const sesler = useMemo(() => medya.filter((m) => turu(m) === "ses"), [medya]);
  const satirlar = useMemo<MediaRow[]>(
    () => gorunur.map((m, i) => ({
      id: m.id ?? `konu-${i}`,
      article_id: "",
      type: turu(m) === "video" ? ("video" as const) : ("image" as const),
      sort_order: i,
      storage_key: m.storage_key,
      poster_key: turu(m) === "video" ? (m.kucuk_key ?? null) : null,
      variants: { direct: true },
      width: m.width,
      height: m.height,
      blurhash: null,
      dominant_color: null,
      duration_sec: m.sure ? Math.round(m.sure) : null,
      caption: m.baslik,
      credit: m.aciklama,
    })),
    [gorunur],
  );

  if (medya.length === 0 && belgeler.length === 0) return null;

  const sayi = { gorsel: 0, video: 0, ses: sesler.length };
  for (const m of gorunur) sayi[turu(m) as "gorsel" | "video"]++;
  const turSayisi = [sayi.gorsel, sayi.video, sayi.ses].filter((n) => n > 0).length;
  const izgara = gorunur
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => sekme === "hepsi" || turu(m) === sekme);
  const gosterilen = hepsi ? izgara : izgara.slice(0, ILK_GOSTERIM);
  const kalan = izgara.length - gosterilen.length;
  const sekmeler: Array<{ kod: Sekme; ad: string; n: number }> = [
    { kod: "hepsi", ad: d.konu.tabAll, n: medya.length },
    { kod: "gorsel", ad: d.konu.tabPhotos, n: sayi.gorsel },
    { kod: "video", ad: d.konu.tabVideos, n: sayi.video },
    { kod: "ses", ad: d.konu.tabAudio, n: sayi.ses },
  ].filter((s) => s.kod === "hepsi" || s.n > 0) as Array<{ kod: Sekme; ad: string; n: number }>;

  return (
    <section className="kb-konu-arsiv" aria-labelledby="kb-konu-arsiv-baslik">
      <div className="kb-konu-bolum-ust">
        <h2 id="kb-konu-arsiv-baslik">{d.konu.media}</h2>
        {/* 76: başlığın yanındaki "N medya" sayısı kaldırıldı (sekmeler sayıyı zaten gösteriyor; konu başlığındaki "N haber" gibi gereksiz) */}
        {turSayisi > 1 && (
          <div className="kb-konu-sekmeler" role="tablist" aria-label={d.konu.media}>
            {sekmeler.map((s) => (
              <button key={s.kod} type="button" role="tab" aria-selected={sekme === s.kod}
                onClick={() => { setSekme(s.kod); setHepsi(false); }}>
                {s.ad}<span>{s.n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {sekme !== "ses" && gosterilen.length > 0 && (
        <ul className="kb-konu-izgara" data-buyuk={gosterilen.length >= 5 ? "1" : undefined}>
          {gosterilen.map(({ m, i }) => {
            const video = turu(m) === "video";
            const kucuk = adres(m.kucuk_key ?? (video ? null : m.storage_key));
            return (
              <li key={m.id ?? m.storage_key}>
                <button type="button" onClick={() => { setIndeks(i); setAcik(true); }}
                  aria-label={video ? (m.baslik ?? d.konu.openVideo) : (m.baslik ?? d.konu.openPhoto)}>
                  {kucuk ? <img src={kucuk} alt={m.baslik ?? ""} loading="lazy" /> : <span className="kb-konu-izgara-bos" aria-hidden />}
                  {video && (
                    <span className="kb-konu-oynat" aria-hidden>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                    </span>
                  )}
                  {video && sureMetni(m.sure) && <span className="kb-konu-sure">{sureMetni(m.sure)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {kalan > 0 && sekme !== "ses" && (
        <button type="button" className="kb-konu-daha" onClick={() => setHepsi(true)}>
          {d.konu.moreMedia.replace("{n}", String(kalan))}
        </button>
      )}

      {(sekme === "hepsi" || sekme === "ses") && sesler.length > 0 && (
        <div className="kb-konu-sesler">
          {sekme === "hepsi" && turSayisi > 1 && <h3>{d.konu.audio}</h3>}
          <ul>
            {sesler.map((m) => (
              <li key={m.id ?? m.storage_key}>
                <span className="kb-konu-ses-ikon" aria-hidden>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />
                  </svg>
                </span>
                <span className="kb-konu-ses-metin">
                  <strong><bdi>{m.baslik ?? m.storage_key.replace(/^.*\//, "").replace(/^[a-z0-9]+-/, "")}</bdi></strong>
                  {(m.aciklama || sureMetni(m.sure)) && (
                    <span>{[m.aciklama, sureMetni(m.sure)].filter(Boolean).join(" · ")}</span>
                  )}
                </span>
                {adres(m.storage_key) && <audio src={adres(m.storage_key)!} controls preload="none" />}
              </li>
            ))}
          </ul>
        </div>
      )}

      {belgeler.length > 0 && (
        <div className="kb-konu-belgeler">
          <h3>{d.konu.documents}</h3>
          <ul>
            {belgeler.map((b) => {
              const ad = b.file_name || b.storage_key.replace(/^.*\//, "").replace(/^[a-z0-9]+-/, "");
              const tur = belgeTuru(b.mime_type, ad);
              const onizleme = adres(b.kucuk_key);
              const indir = adres(b.storage_key);
              return (
                <li key={b.id ?? b.storage_key} data-tur={tur}>
                  <span className="kb-konu-belge-gorsel" aria-hidden>
                    {onizleme ? <img src={onizleme} alt="" loading="lazy" /> : <span className="kb-konu-belge-tur">{BELGE_ADI[tur]}</span>}
                  </span>
                  <span className="kb-konu-belge-metin">
                    <strong><bdi>{b.baslik ?? ad}</bdi></strong>
                    <span>{[BELGE_ADI[tur], boyutMetni(b.bytes), b.aciklama].filter(Boolean).join(" · ")}</span>
                  </span>
                  {indir && (
                    <a className="kb-konu-belge-indir" href={indir} download={ad} rel="noopener" aria-label={`${d.konu.download}: ${b.baslik ?? ad}`}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />
                      </svg>
                      {d.konu.download}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Gallery
        media={satirlar}
        open={acik}
        index={indeks}
        onClose={() => setAcik(false)}
        onIndex={setIndeks}
      />
    </section>
  );
}
