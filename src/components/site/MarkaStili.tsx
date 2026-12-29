import "server-only";
import type { SiteSettings } from "@/lib/types";
import { koyudaOkunur, okunurVurgu, renkDuzelt, uzerindekiYazi } from "@/lib/renk";

/**
 * MARKA STİLİ (yama 312 · panel › Ayarlar › Marka)
 *
 * Başlık ve metin yazı tipi, renkler. Boş bırakılan ayar sitenin
 * öntanımlı görünümüne dokunmaz (hiçbir kural basılmaz): siyah/beyaz.
 *
 * • Yazı tipleri Google Fonts'tan (site Inter'i zaten oradan
 *   alıyor; CSP aynı kökenlere izin veriyor). "Wise" orada yok:
 *   yalnız `public/fonts` klasörüne yüklenmişse görünür, değilse
 *   site yedek tiple devam eder.
 * • 41: Vurgu rengi DOLGU olarak birebir basılıyor (düğme, seçili
 *   menü, rozet, ilerleme çubuğu, odak) — üstündeki yazı siyah ya da
 *   beyaz, hangisi okunursa. Eskiden beyaz zeminde okunur olana dek
 *   koyulaştırılıyordu: açık yeşil seçilince sitede koyu zeytin
 *   görünüyor, "renk yansımıyor" sanılıyordu.
 * • Koyu tema vurgusu ayrı seçilebilir (boşsa açık temanınki).
 * • Bağlantı rengi ayrı (boşsa yazı rengi); açık ton beyaz zeminde
 *   koyulaştırılır, koyu temada açılır — yazı her iki temada okunur.
 * • Son dakika rengi ayrı (boşsa kırmızı), aynı okunurluk kuralıyla.
 */
const GOOGLE: Record<string, string> = {
  "DM Sans": "DM+Sans:wght@400;600;800",
  Manrope: "Manrope:wght@400;600;800",
  "Space Grotesk": "Space+Grotesk:wght@400;600;700",
  "Playfair Display": "Playfair+Display:wght@400;600;800",
  Merriweather: "Merriweather:wght@400;700;900",
  "Source Serif 4": "Source+Serif+4:wght@400;600;800",
};
const SERIF = new Set(["Playfair Display", "Merriweather", "Source Serif 4"]);
const IZINLI = new Set(["Wise", "Inter", ...Object.keys(GOOGLE)]);

function zincir(ad: string): string {
  /* 50: Inter'in ölçülerine ayarlı yedek (kimlik.css) Inter'in hemen arkasında */
  return `"${ad}", "Yahoo Sans", Inter, "Inter Yedek", "Inter Yedek R", ${SERIF.has(ad) ? "Georgia, serif" : "system-ui, sans-serif"}`;
}

export default function MarkaStili({ settings }: { settings: SiteSettings }) {
  const baslik = settings.baslik_yazi_tipi && IZINLI.has(settings.baslik_yazi_tipi) ? settings.baslik_yazi_tipi : null;
  const govde = settings.govde_yazi_tipi && IZINLI.has(settings.govde_yazi_tipi) ? settings.govde_yazi_tipi : null;
  const vurgu = renkDuzelt(settings.vurgu_rengi);
  const vurguKoyu = renkDuzelt(settings.vurgu_rengi_koyu) ?? vurgu;
  const baglanti = renkDuzelt(settings.baglanti_rengi);
  const sonDakika = renkDuzelt(settings.son_dakika_rengi);

  const aileler = [...new Set([baslik, govde].filter((x): x is string => !!x && !!GOOGLE[x]))];
  const kurallar: string[] = [];
  const koyuKurallar: string[] = [];
  if (govde) kurallar.push(`--font-govde:${zincir(govde)}`);
  if (baslik) kurallar.push(`--font-baslik:${zincir(baslik)}`);
  const dolgu = (hedef: string[], renk: string, zemin: string) => {
    const yazi = uzerindekiYazi(renk) ?? "#FFFFFF";
    hedef.push(
      `--ac:${renk} !important`,
      `--ac-fg:${yazi} !important`,
      `--btn:${renk} !important`,
      `--btn-fg:${yazi} !important`,
      `--ac-koyu:color-mix(in srgb, ${renk} 82%, ${zemin === "#fff" ? "#000" : "#fff"}) !important`,
      `--ac-zemin:color-mix(in srgb, ${renk} ${zemin === "#fff" ? 14 : 22}%, ${zemin === "#fff" ? "#fff" : "#0b0c0a"}) !important`,
      `--odak:${renk} !important`,
      `--ara-cizgi:color-mix(in srgb, ${renk} 60%, transparent) !important`,
      `--ara-cizgi-us:${renk} !important`,
    );
  };
  if (vurgu) dolgu(kurallar, vurgu, "#fff");
  if (vurguKoyu) dolgu(koyuKurallar, vurguKoyu, "#000");
  if (baglanti) {
    kurallar.push(`--ac-yazi:${okunurVurgu(baglanti)} !important`);
    koyuKurallar.push(`--ac-yazi:${koyudaOkunur(baglanti)} !important`);
  }
  if (sonDakika) {
    kurallar.push(`--son-dakika:${okunurVurgu(sonDakika)} !important`,
      `--son-dakika-dolgu:${sonDakika} !important`, `--son-dakika-fg:${uzerindekiYazi(sonDakika)} !important`);
    koyuKurallar.push(`--son-dakika:${koyudaOkunur(sonDakika)} !important`);
  }
  /* koyu tema kuralı açık temanınkinden SONRA (aynı özgüllük: sonraki kazanır) */
  const koyu = koyuKurallar.join(";");
  const koyuKural = koyu ? `[data-theme="dark"]{${koyu}}@media (prefers-color-scheme: dark){:root:not([data-theme]){${koyu}}}` : "";
  if (!kurallar.length && !koyuKural) return null;

  return (
    <>
      {aileler.length > 0 && (
        <link
          rel="stylesheet"
          href={`https://fonts.googleapis.com/css2?${aileler.map((a) => `family=${GOOGLE[a]}`).join("&")}&display=swap`}
        />
      )}
      <style
        id="kb-marka"
        dangerouslySetInnerHTML={{ __html: `${kurallar.length ? `:root{${kurallar.join(";")}}` : ""}${koyuKural}` }}
      />
    </>
  );
}
