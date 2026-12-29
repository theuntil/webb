import Link from "next/link";
import { href, sayiEtiketi, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import { publicConfig } from "@/lib/config";
import type { HaberKonusu } from "@/lib/queries";

/* ══════════════════════════════════════════════════════════════
   HABERİN SONUNDA KONU KARTI (74)

   Haber bir konuya (olay ya da kişi dosyası) bağlıysa metnin sonunda
   küçük bir kart: konunun görseli (kişide portre, olayda kapak),
   türü, adı, kısa açıklaması ve haber/medya sayısı. Kartın tamamı
   konunun sayfasına gider. Yalnız YAYINDAKİ konular gelir
   (`haber_konulari`).
   ══════════════════════════════════════════════════════════════ */

function cdnUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  const base = publicConfig().cdnBase.replace(/\/+$/, "");
  return base ? `${base}/${key.split("/").map(encodeURIComponent).join("/")}` : null;
}

export default function KonuMiniKart({ konu, locale, dict }: { konu: HaberKonusu; locale: Locale; dict: Dictionary }) {
  const kisi = konu.tur === "kisi";
  const gorsel = cdnUrl(kisi ? (konu.avatar_key ?? konu.kapak_key) : (konu.kapak_key ?? konu.avatar_key));
  const sayi = (n: number) => n.toLocaleString(sayiEtiketi(locale));
  const alt = [
    dict.konu.inTopic.replace("{n}", sayi(konu.haber_adet)),
    konu.medya_adet ? dict.konu.mediaCount.replace("{n}", sayi(konu.medya_adet)) : null,
  ].filter(Boolean).join(" · ");
  return (
    <Link href={href(locale, "konu", konu.slug)} className="kb-konu-mini" aria-label={`${dict.konu.goTopic}: ${konu.ad}`}>
      <span className="kb-konu-mini-gorsel" data-kisi={kisi ? "1" : undefined} aria-hidden>
        {gorsel ? <img src={gorsel} alt="" loading="lazy" /> : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {kisi ? <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" /> : <path d="M4 6h16M4 12h10M4 18h7" />}
          </svg>
        )}
      </span>
      <span className="kb-konu-mini-metin">
        <span className="kb-konu-mini-ust">{kisi ? dict.konu.person : dict.konu.event}</span>
        <strong><bdi>{konu.ad}</bdi></strong>
        {konu.aciklama ? <span className="kb-konu-mini-aciklama"><bdi>{konu.aciklama}</bdi></span> : null}
        <span className="kb-konu-mini-alt">{alt}</span>
      </span>
      <span className="kb-konu-mini-ok" aria-hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
      </span>
    </Link>
  );
}
