/* ══════════════════════════════════════════════════════════════
   CLOUDFLARE ADRES ARALIKLARI

   ⚠ BU DOSYA HİÇBİR ŞEY IMPORT ETMİYOR — öyle kalsın; sınanması
     gereken saf bir karar.

   ┌─ İKİNCİ KOPYA, BİLEREK ⚠️ ─────────────────────────────────┐
   │ Aynı liste `kurulum.sql` içinde de var                      │
   │ (`public.cloudflare_araliklari`, yama 243). İki kopya       │
   │ normalde hata kaynağıdır ama burada paylaşmanın yolu yok:   │
   │ biri PostgreSQL'in `inet` türüyle, öbürü tarayıcı/Node      │
   │ tarafında çalışıyor ve aralarında ortak bir çalışma zamanı  │
   │ yok.                                                          │
   │                                                              │
   │ ⚠ BİRİNİ GÜNCELLERKEN ÖBÜRÜNÜ DE GÜNCELLE. Güncel liste:   │
   │     https://www.cloudflare.com/ips-v4                        │
   │     https://www.cloudflare.com/ips-v6                        │
   │                                                              │
   │ İkisi ayrı işler yapıyor:                                    │
   │   · SQL'deki: bu aralıklar ASLA engellenmesin                │
   │   · buradaki: istek gerçekten Cloudflare'dan mı geliyor      │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

const V4 = [
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22",
  "103.31.4.0/22", "141.101.64.0/18", "108.162.192.0/18",
  "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22",
  "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
  "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
] as const;

const V6 = [
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32",
  "2405:b500::/32", "2405:8100::/32", "2a06:98c0::/29",
  "2c0f:f248::/32",
] as const;

/** "1.2.3.4" → 32 bitlik sayı; geçersizse null */
function v4Sayi(ip: string): number | null {
  const p = ip.split(".");
  if (p.length !== 4) return null;
  let n = 0;
  for (const parca of p) {
    if (!/^\d{1,3}$/.test(parca)) return null;
    const b = Number(parca);
    if (b > 255) return null;
    n = n * 256 + b;
  }
  return n >>> 0;
}

/**
 * IPv6 → 8 adet 16 bitlik parça.
 *
 * ⚠ `::` KISALTMASI GENİŞLETİLİYOR. "2606:4700::1" sekiz parça
 *   değil üç parça olarak gelir; genişletmeden karşılaştırmak
 *   Cloudflare adreslerinin çoğunu kaçırırdı.
 *
 * ⚠ IPv4 GÖMÜLÜ BİÇİM (`::ffff:1.2.3.4`) DESTEKLENMİYOR;
 *   bu yolda hiç görülmüyor ve `null` dönmek güvenli taraf.
 */
function v6Parcalar(ip: string): number[] | null {
  const temiz = ip.split("%")[0]!;            // fe80::1%eth0 → bölge ekini at
  if (temiz.includes(".")) return null;
  if (!/^[0-9a-fA-F:]+$/.test(temiz)) return null;
  /*
   * ⚠ ÜÇ ÜST ÜSTE İKİ NOKTA. "2606:4700:::1" bozuk bir adres
   *   ama `split("::")` onu iki yarıma ayırıp geçerli sayıyordu
   *   (ölçüldü: sınav `true` döndürdü, `false` olmalıydı).
   *   Bozuk girdiye "Cloudflare" demek, uydurma başlığa
   *   güvenmeye açılan kapıdır.
   */
  if (temiz.includes(":::")) return null;

  const yarim = temiz.split("::");
  if (yarim.length > 2) return null;

  /* Boş parça ya da 4 haneden uzun parça kabul edilmiyor */
  const ayir = (s: string): string[] | null => {
    if (s === "") return [];
    const p = s.split(":");
    return p.every((x) => /^[0-9a-fA-F]{1,4}$/.test(x)) ? p : null;
  };

  const sol = ayir(yarim[0] ?? "");
  const sag = yarim.length === 2 ? ayir(yarim[1] ?? "") : [];
  if (!sol || !sag) return null;

  let parcalar: string[];
  if (yarim.length === 2) {
    const bosluk = 8 - sol.length - sag.length;
    /* `::` en az bir grubun yerini tutmalı */
    if (bosluk < 1) return null;
    parcalar = [...sol, ...Array<string>(bosluk).fill("0"), ...sag];
  } else {
    parcalar = sol;
  }
  if (parcalar.length !== 8) return null;

  return parcalar.map((x) => parseInt(x, 16));
}

function v4Icinde(ip: number, aralik: string): boolean {
  const [kok, bit] = aralik.split("/");
  const k = v4Sayi(kok!);
  const uzunluk = Number(bit);
  if (k === null || !Number.isFinite(uzunluk)) return false;
  if (uzunluk === 0) return true;
  const maske = (0xffffffff << (32 - uzunluk)) >>> 0;
  return (ip & maske) >>> 0 === (k & maske) >>> 0;
}

function v6Icinde(ip: number[], aralik: string): boolean {
  const [kok, bit] = aralik.split("/");
  const k = v6Parcalar(kok!);
  let kalan = Number(bit);
  if (!k || !Number.isFinite(kalan)) return false;

  for (let i = 0; i < 8 && kalan > 0; i++) {
    const adim = Math.min(16, kalan);
    const maske = adim === 16 ? 0xffff : (0xffff << (16 - adim)) & 0xffff;
    if ((ip[i]! & maske) !== (k[i]! & maske)) return false;
    kalan -= adim;
  }
  return true;
}

/**
 * Bu adres Cloudflare'ın mı?
 *
 * Geçersiz ya da tanınmayan girdide `false` döner — "bilmiyorum"
 * durumunda Cloudflare başlığına GÜVENMEMEK doğru taraf.
 */
export function cloudflareMi(ip: string | null | undefined): boolean {
  const temiz = (ip ?? "").trim().replace(/^\[|\]$/g, "");
  if (!temiz) return false;

  const d4 = v4Sayi(temiz);
  if (d4 !== null) return V4.some((a) => v4Icinde(d4, a));

  const d6 = v6Parcalar(temiz);
  if (d6) return V6.some((a) => v6Icinde(d6, a));

  return false;
}
