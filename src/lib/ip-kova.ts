/**
 * HIZ SINIRI KOVASI — IPv6 /64 (32 · denetim raporu G-02/G-03)
 *
 * Bir IPv6 abonesine genelde koca bir /64 verilir: tek bir ev ya da sunucu 2^64 adres arasında dolaşabilir.
 * Sınır tam adrese göre tutulursa her istekte adres değiştiren biri her seferinde yeni bir kova alır. Bu yüzden
 * hız sınırı anahtarı IPv6'da /64 önekidir; IPv4 (ve IPv4'e eşlenmiş IPv6, ::ffff:a.b.c.d) tam adrestir.
 *
 * ⚠ YALNIZ HIZ SINIRI İÇİN. IP yasağı, IP özeti (ip_ozetle) ve güvenlik duvarı tek adresle çalışmaya devam eder
 *   (yasaklanan adres neyse o). IP olmayan anahtar (e-posta, kimlik) olduğu gibi döner.
 * Aynı dosya: kuzeybati-web/src/lib/ip-kova.ts · kuzeybati-admin/src/lib/ip-kova.ts · isciler/kimlik/src/ip-kova.ts
 */
export function ipKovasi(deger: string): string {
  let s = deger.trim();
  if (!s.includes(":")) return deger;
  if (s.startsWith("[")) {
    const k = s.indexOf("]");
    if (k > 0) s = s.slice(1, k);
  }
  const yuzde = s.indexOf("%");
  if (yuzde >= 0) s = s.slice(0, yuzde);
  const g = ipv6Gruplari(s);
  if (!g) return deger;
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, h = 0, k = 0] = g;
  if (a === 0 && b === 0 && c === 0 && d === 0 && e === 0 && f === 0xffff) {
    return `${h >> 8}.${h & 255}.${k >> 8}.${k & 255}`;
  }
  return `${[a, b, c, d].map((x) => x.toString(16)).join(":")}::/64`;
}

/** IPv6 metnini 8 adet 16 bitlik gruba açar (:: kısaltması ve sondaki IPv4 gösterimi dahil); geçersizse null. */
export function ipv6Gruplari(s: string): number[] | null {
  if (!/^[0-9a-fA-F:.]+$/.test(s)) return null;
  const yarilar = s.split("::");
  if (yarilar.length > 2) return null;
  const parcala = (t: string): number[] | null => {
    if (t === "") return [];
    const cikti: number[] = [];
    const p = t.split(":");
    for (const [i, x] of p.entries()) {
      if (i === p.length - 1 && x.includes(".")) {
        const o = x.split(".");
        if (o.length !== 4 || o.some((y) => !/^\d{1,3}$/.test(y) || Number(y) > 255)) return null;
        const [n0 = 0, n1 = 0, n2 = 0, n3 = 0] = o.map(Number);
        cikti.push((n0 << 8) | n1, (n2 << 8) | n3);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(x)) return null;
        cikti.push(parseInt(x, 16));
      }
    }
    return cikti;
  };
  const [ilk = "", ikinci] = yarilar;
  const bas = parcala(ilk);
  const son = ikinci === undefined ? [] : parcala(ikinci);
  if (!bas || !son) return null;
  if (ikinci === undefined) return bas.length === 8 ? bas : null;
  const eksik = 8 - bas.length - son.length;
  if (eksik < 1) return null;
  return [...bas, ...new Array<number>(eksik).fill(0), ...son];
}
