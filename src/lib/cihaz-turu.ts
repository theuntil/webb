/**
 * CİHAZ TÜRÜ (yama 312 · denetim S-03)
 *
 * Yalnız pencere genişliğine bakmak, küçültülmüş masaüstü penceresini
 * "mobil", yatay tutulan büyük telefonu "tablet" sayıyordu. Sıra:
 *   1. Client Hints (`navigator.userAgentData.mobile`) — Chromium
 *   2. Tarayıcı kimliği: iPad (iPadOS 13+ masaüstü gibi görünür:
 *      dokunmatik Mac), Android'de "Mobile" yoksa tablet, telefon
 *      işaretleri
 *   3. Hiçbiri karar vermezse genişlik (eski davranış)
 * Saf işlev: sınanabilsin diye pencere nesneleri dışarıdan veriliyor.
 */
export type CihazTuru = "mobile" | "tablet" | "desktop";

export function cihazTuru(g: {
  ua: string;
  mobilIpucu?: boolean | null;
  dokunmaNoktasi?: number;
  genislik: number;
}): CihazTuru {
  const ua = g.ua || "";
  const ipad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && (g.dokunmaNoktasi ?? 0) > 1);
  if (ipad) return "tablet";
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "mobile" : "tablet";
  if (/Tablet|Silk|Kindle|PlayBook/i.test(ua)) return "tablet";
  if (/iPhone|iPod|Windows Phone|IEMobile|BlackBerry|Opera Mini|Mobi/i.test(ua)) return "mobile";
  if (g.mobilIpucu === true) return "mobile";
  if (g.mobilIpucu === false && /Windows NT|Macintosh|X11|CrOS|Linux x86_64/i.test(ua)) return "desktop";
  return g.genislik < 768 ? "mobile" : g.genislik < 1024 ? "tablet" : "desktop";
}
