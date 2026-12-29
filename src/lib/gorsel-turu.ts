/**
 * Görselin gerçek türü — dosyanın ilk baytlarından (44).
 *
 * Sunucu aktarmasında (`/api/yukleme` PUT) beyan edilen içerik türüne
 * güvenilmiyor: başka bir dosya "image/jpeg" diye gönderilip CDN'e
 * konamasın. Saf işlev; `lib/r2.ts` (server-only) ve sınamalar kullanıyor.
 */
/** Dosyanın ilk baytlarından gerçek görsel türü; tanınmazsa null */
export function gorselTuru(b: Uint8Array): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
    && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  const ascii = (bas: number, son: number) => String.fromCharCode(...b.subarray(bas, son));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length >= 6 && (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")) return "image/gif";
  if (b.length >= 12 && ascii(4, 8) === "ftyp" && /^avi[fs]$/.test(ascii(8, 12))) return "image/avif";
  return null;
}

