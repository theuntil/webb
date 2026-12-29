/**
 * 51 · RAMAZAN MODU — iftara (akşam) ya da sahura (imsak) kalan süre. Saf hesap (sınanır: test-ramazan.ts);
 * şeritteki kart NamazSerit.tsx › RamazanKartIcerik. Vakitler Türkiye saatiyle ("HH:MM").
 */
interface Vakit { key: string; time: string }

const dakika = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map((x) => Number(x));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

const SAAT_SN = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "Europe/Istanbul" });
/** Türkiye saatiyle gece yarısından bu yana geçen saniye */
export function gunSaniyesi(an: number): number {
  const [h, m, s] = SAAT_SN.format(an).split(":").map((x) => Number(x));
  return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
}
export interface RamazanDurumu { tur: "iftar" | "sahur"; saat: string; kalanSn: number }
/** İftara mı sahura mı ne kadar kaldı (imsak ya da akşam vakti yoksa null) */
export function ramazanDurumu(times: Vakit[], an: number, yarinImsak: string | null): RamazanDurumu | null {
  const imsak = times.find((t) => t.key === "imsak");
  const aksam = times.find((t) => t.key === "aksam");
  if (!imsak || !aksam) return null;
  const sn = gunSaniyesi(an);
  const imsakSn = dakika(imsak.time) * 60;
  const aksamSn = dakika(aksam.time) * 60;
  if (sn < imsakSn) return { tur: "sahur", saat: imsak.time, kalanSn: imsakSn - sn };
  if (sn < aksamSn) return { tur: "iftar", saat: aksam.time, kalanSn: aksamSn - sn };
  const yarin = yarinImsak ?? imsak.time;
  return { tur: "sahur", saat: yarin, kalanSn: 86400 - sn + dakika(yarin) * 60 };
}
/** 02:14:05 */
export function sayacMetni(sn: number): string {
  const t = Math.max(0, Math.floor(sn));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
}
