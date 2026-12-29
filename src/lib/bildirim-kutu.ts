import { href, type Locale } from "@/i18n/config";

/* ══════════════════════════════════════════════════════════════
   KİŞİSEL BİLDİRİMLER (YAMA 285 · 30e) — ortak tipler ve adres

   Bildirim metni veritabanında okurun dilinde üretiliyor
   (`bildirimlerim` → `metin`). Burada yalnız adres çevirisi var:
   veritabanı dilden bağımsız kısa yol yazıyor (`/haber/<slug>#yorum-…`,
   `/hesabim?tab=…`), site bunu okurun dilindeki adrese çeviriyor.
   ══════════════════════════════════════════════════════════════ */

export interface BildirimSatiri {
  id: string;
  tur: string;
  aktor_sayisi: number;
  okundu: boolean;
  zaman: string;
  yol: string;
  metin: { baslik: string; metin: string };
  aktor: { ad: string | null; username: string | null; avatar: string | null } | null;
  haber: { id: string; title: string; slug: string } | null;
  comment_id: string | null;
}

export interface BildirimListesi {
  satirlar: BildirimSatiri[];
  okunmamis: number;
  sonraki: string | null;
}

/**
 * Veritabanının kısa yolunu okurun dilindeki adrese çevirir.
 *
 * ⚠ YALNIZ BİLİNEN İKİ BİÇİM. Başka bir şey (dış adres, `//`, boş)
 *   bildirim kutusuna gidiyor: bildirim satırı açık yönlendirme olmasın.
 */
export function bildirimYolu(locale: Locale, yol: string | null | undefined): string {
  const kutu = `${href(locale, "account")}?tab=bildirimler`;
  const y = (yol ?? "").trim();
  if (!y.startsWith("/") || y.startsWith("//")) return kutu;
  const haber = /^\/haber\/([a-z0-9][a-z0-9-]{0,200})(#[a-z0-9-]{1,80})?$/i.exec(y);
  if (haber) return `${href(locale, "news", haber[1])}${haber[2] ?? ""}`;
  const hesap = /^\/hesabim(\?tab=[a-z]{1,20})?$/i.exec(y);
  if (hesap) return `${href(locale, "account")}${hesap[1] ?? ""}`;
  return kutu;
}

/**
 * Sunucu hata kodu → okura gösterilecek metin anahtarı.
 * 41: e-posta doğrulaması gerekiyorsa (KB438) ya da özellik kapalıysa (KB440-442) genel "Bir sorun oldu"
 * yazılıyordu; takip düğmesi tarayıcıda yalnız "400" bırakıyordu. Sebep artık okura söyleniyor.
 */
export type BildirimHataAnahtari = "cokFazla" | "dogrulaOnce" | "kapali" | "girisGerekli" | "hata";
export function bildirimHatasi(e: { code?: string; message?: string } | null): BildirimHataAnahtari {
  switch (e?.code) {
    case "KB429": return "cokFazla";
    case "KB438": return "dogrulaOnce";
    case "KB440": case "KB441": case "KB442": return "kapali";
    case "42501": return "girisGerekli";
    default: return "hata";
  }
}
