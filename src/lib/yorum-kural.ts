/**
 * yama 289 — yorum güvenliği kuralına takılan yorumun okura gösterilecek
 * iletisi. `/api/yorum` veritabanının kural kodunu (KB430–KB436) sabit bir
 * ada çeviriyor; metin okurun dilindeki sözlükten geliyor. Tanınmayan
 * adda null döner (çağıran eski eşleştirmeye düşer).
 */
export interface KuralSozlugu {
  tooOften: string;
  dailyLimit: string;
  newAccount: string;
  links: string;
  noText: string;
  duplicate: string;
  bannedWord: string;
  /* yama 312 */
  replyClosed: string;
  verifyFirst: string;
  guestClosed: string;
  guestNameBad: string;
  likeClosed: string;
}

export function kuralIletisi(kod: string, s: KuralSozlugu): string | null {
  switch (kod) {
    case "kural_sik": return s.tooOften;
    case "kural_gunluk": return s.dailyLimit;
    case "kural_yeni_uye": return s.newAccount;
    case "kural_baglanti": return s.links;
    case "kural_yazi": return s.noText;
    case "kural_tekrar": return s.duplicate;
    case "kural_ifade": return s.bannedWord;
    /* yama 312: panel ayarlarının kapıları */
    case "kural_yanit": return s.replyClosed;
    case "kural_dogrulama": return s.verifyFirst;
    case "kural_begeni": return s.likeClosed;
    default: return null;
  }
}
