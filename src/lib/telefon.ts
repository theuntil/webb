/*
 * TELEFON NUMARASI BİÇİMLERİ (60: alt bilgiden taşındı; İletişim ve Künye de kullanıyor)
 *
 * ⚠ NUMARA BİÇİMİ: bağlantı ülke koduyla (wa.me ve tel: yurt dışından da açılsın), ekranda `90` öneki
 * GÖSTERİLMİYOR — okur numarayı yerel biçimde tanıyor (0533 443 49 78). Boşluk, parantez ve tire atılır;
 * baştaki 0 düşüp 90 eklenir.
 */
export function uluslararasi(ham: string): string | null {
  const r = ham.replace(/[^0-9]/g, "");
  if (!r) return null;
  return r.startsWith("90") ? r : r.startsWith("0") ? `90${r.slice(1)}` : `90${r}`;
}

export function yerelGosterim(ham: string): string {
  const r0 = ham.replace(/[^0-9]/g, "");
  const r = r0.startsWith("90") ? r0.slice(2) : r0;
  const yerel = r.startsWith("0") ? r : `0${r}`;
  return yerel.length === 11
    ? `${yerel.slice(0, 4)} ${yerel.slice(4, 7)} ${yerel.slice(7, 9)} ${yerel.slice(9)}`
    : yerel;
}
