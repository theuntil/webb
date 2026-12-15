import "server-only";
import type { SiteSettings } from "@/lib/types";
import { okunurVurgu } from "@/lib/renk";

/**
 * MARKA STİLİ (yama 312 · panel › Ayarlar › Marka)
 *
 * Başlık ve metin yazı tipi, vurgu rengi. Boş bırakılan ayar
 * sitenin bugünkü görünümüne dokunmaz (hiçbir kural basılmaz).
 *
 * • Yazı tipleri Google Fonts'tan (site Inter'i zaten oradan
 *   alıyor; CSP aynı kökenlere izin veriyor). "Wise" orada yok:
 *   yalnız `public/fonts` klasörüne yüklenmişse görünür, değilse
 *   site yedek tiple devam eder.
 * • Vurgu rengi `--ac` değişkenine yazılıyor; açık tonlar beyaz
 *   zeminde okunur olana kadar koyulaştırılıyor (lib/renk.ts).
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
  return `"${ad}", "Yahoo Sans", Inter, ${SERIF.has(ad) ? "Georgia, serif" : "system-ui, sans-serif"}`;
}

export default function MarkaStili({ settings }: { settings: SiteSettings }) {
  const baslik = settings.baslik_yazi_tipi && IZINLI.has(settings.baslik_yazi_tipi) ? settings.baslik_yazi_tipi : null;
  const govde = settings.govde_yazi_tipi && IZINLI.has(settings.govde_yazi_tipi) ? settings.govde_yazi_tipi : null;
  const vurgu = okunurVurgu(settings.vurgu_rengi);

  const aileler = [...new Set([baslik, govde].filter((x): x is string => !!x && !!GOOGLE[x]))];
  const kurallar: string[] = [];
  if (govde) kurallar.push(`--font-govde:${zincir(govde)}`);
  if (baslik) kurallar.push(`--font-baslik:${zincir(baslik)}`);
  /* Vurgu rengi seçiliyse tasarım kimliğinin türev tonları da ondan üretilir (üzerine gelme, açık zemin, düğme, odak). */
  let koyuKural = "";
  if (vurgu) {
    kurallar.push(
      `--ac:${vurgu} !important`,
      `--ac-koyu:color-mix(in srgb, ${vurgu} 80%, #000) !important`,
      `--ac-zemin:color-mix(in srgb, ${vurgu} 9%, #fff) !important`,
      `--btn:${vurgu} !important`,
      `--btn-fg:#fff !important`,
      `--odak:color-mix(in srgb, ${vurgu} 80%, transparent) !important`,
      `--ara-cizgi:color-mix(in srgb, ${vurgu} 60%, transparent) !important`,
      `--ara-cizgi-us:color-mix(in srgb, ${vurgu} 85%, transparent) !important`,
    );
    const koyu = `--ac-koyu:color-mix(in srgb, ${vurgu} 70%, #fff) !important;--ac-zemin:color-mix(in srgb, ${vurgu} 30%, #000) !important`;
    koyuKural = `[data-theme="dark"]{${koyu}}@media (prefers-color-scheme: dark){:root:not([data-theme]){${koyu}}}`;
  }
  if (!kurallar.length) return null;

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
        dangerouslySetInnerHTML={{ __html: `:root{${kurallar.join(";")}}${koyuKural}` }}
      />
    </>
  );
}
