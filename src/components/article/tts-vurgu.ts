/* ══════════════════════════════════════════════════════════════
   OKUNAN KELİMEYİ METİNDE VURGULAMA

   Sesli anlatım `onboundary` olayında karakter konumu veriyor.
   O konumu sayfadaki kelimeye çevirmek için gövdedeki kelimeler
   birer `<span>` içine alınıyor ve her span'e sıra numarası
   yazılıyor.

   ┌─ KELİMELER NEDEN SUNUCUDA SARMALANMIYOR ⚠️ ────────────────┐
   │ Her kelimeyi sunucuda span'e almak uzun bir haberde binlerce│
   │ etiket demek: HTML şişiyor, ilk boyama yavaşlıyor ve bu    │
   │ bedel sesli anlatımı HİÇ kullanmayan okura da ödetiliyor.  │
   │                                                              │
   │ Sarmalama artık ilk "dinle" basışında, tarayıcıda yapılıyor.│
   │ Sunucudan giden HTML temiz kalıyor, arama motoru düz metin  │
   │ görüyor ve bedeli yalnızca özelliği kullanan ödüyor.        │
   └──────────────────────────────────────────────────────────────┘

   ┌─ HİZA NEDEN BLOK BLOK KURULUYOR ⚠️ ───────────────────────┐
   │ Okunan metin (`plainText`) blokların yazılarının boşlukla  │
   │ birleşimi. Ama sayfadaki gövde kabının İÇİNDE gövdeye ait  │
   │ olmayan yazılar da var — ortadaki "ilgili haberler" bloğu  │
   │ gibi. Kabın tüm metnini okuyup kelime kelime eşlemek o     │
   │ yazılar yüzünden hizayı kaydırırdı ve vurgu yanlış         │
   │ kelimeye düşerdi.                                           │
   │                                                              │
   │ Bu yüzden yalnızca `data-tts-blok` işaretli öğeler         │
   │ geziliyor; onlar birebir blok yazılarına karşılık geliyor. │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export interface Kelime {
  /** `metin` içindeki başlangıç karakteri */
  bas: number;
  /** bitiş (dahil değil) */
  bit: number;
  el: HTMLElement;
  /** 58: kelime biçim sınırında bölündüyse (ör. yarısı kalın) öbür parçaları */
  ek?: HTMLElement[];
}

const SINIF_AKTIF = "tts-aktif";
const SINIF_SONEN = "tts-sonen";

/** Kelimeleri ve `metin` içindeki konumlarını çıkarır */
function kelimeKonumlari(metin: string): { bas: number; bit: number; s: string }[] {
  const cikti: { bas: number; bit: number; s: string }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(metin)) !== null) {
    cikti.push({ bas: m.index, bit: m.index + m[0].length, s: m[0] });
  }
  return cikti;
}

/**
 * Gövdedeki kelimeleri span'e alır ve konum dizisini döndürür.
 *
 * Başarısız olursa boş dizi döner ve VURGU YAPILMAZ — sesli
 * anlatım yine çalışır. Vurgu bir ek; hizalanamadığı durumda
 * yanlış kelimeyi boyamak hiç boyamamaktan kötü.
 */
export function kelimeleriSarmala(metin: string): Kelime[] {
  if (typeof document === "undefined") return [];

  const govde = document.querySelector("[data-makale-govde]");
  if (!govde) return [];

  /* Zaten sarmalanmışsa yeniden kurma */
  const varOlan = govde.querySelectorAll<HTMLElement>("[data-tts-k]");
  if (varOlan.length > 0) {
    const cikti: Kelime[] = [];
    for (const el of varOlan) {
      const bas = Number(el.dataset.ttsBas ?? -1), bit = Number(el.dataset.ttsBit ?? -1);
      if (bas < 0) continue;
      const son = cikti[cikti.length - 1];
      if (son && son.bas === bas) (son.ek ??= []).push(el);
      else cikti.push({ bas, bit, el });
    }
    return cikti;
  }

  const bloklar = [...govde.querySelectorAll<HTMLElement>("[data-tts-blok]")];
  if (bloklar.length === 0) return [];

  const tumKelimeler = kelimeKonumlari(metin);
  const sonuc: Kelime[] = [];
  let sira = 0;

  for (const blok of bloklar) {
    const blokMetni = blok.textContent ?? "";
    const blokKelime = kelimeKonumlari(blokMetni);
    if (blokKelime.length === 0) continue;

    /*
     * ⚠ HİZA DENETİMİ.
     * Blok metninin ilk ve son kelimesi, okunan metinde sırada
     * bekleyen kelimelerle aynı olmalı. Değilse hiza kaymış
     * demektir (panelden gövde değişmiş, çeviri devreye girmiş
     * vb.) ve vurgu sessizce kapatılıyor.
     */
    const bekleyen = tumKelimeler.slice(sira, sira + blokKelime.length);
    if (bekleyen.length !== blokKelime.length) return [];
    if (bekleyen[0]?.s !== blokKelime[0]?.s) return [];
    if (bekleyen[bekleyen.length - 1]?.s !== blokKelime[blokKelime.length - 1]?.s) return [];

    /*
     * 58: KELİMELER METİN DÜĞÜMLERİNİN İÇİNDE SARMALANIR. Blok önceden `textContent` ile baştan kuruluyordu:
     *   kalın, italik ve bağlantı (<strong>, <em>, <a>) "Dinle"ye basınca siliniyordu. Artık her metin düğümü
     *   yerinde bölünüyor; biçim sınırında ikiye ayrılan kelimenin parçaları aynı kelime sayılıyor.
     */
    const yuruyucu = document.createTreeWalker(blok, NodeFilter.SHOW_TEXT);
    const dugumler: Text[] = [];
    while (yuruyucu.nextNode()) dugumler.push(yuruyucu.currentNode as Text);
    let ofs = 0, ki = 0;
    let acik: Kelime | null = null;
    for (const dg of dugumler) {
      const t = dg.data, bas = ofs, bit = ofs + t.length;
      ofs = bit;
      if (ki >= blokKelime.length || blokKelime[ki]!.bas >= bit) continue;
      const parca = document.createDocumentFragment();
      let imlec = 0;
      while (ki < blokKelime.length && blokKelime[ki]!.bas < bit) {
        const k = blokKelime[ki]!, mutlak = bekleyen[ki]!;
        const kb = Math.max(k.bas, bas) - bas, ke = Math.min(k.bit, bit) - bas;
        if (kb > imlec) parca.appendChild(document.createTextNode(t.slice(imlec, kb)));
        const sp = document.createElement("span");
        sp.textContent = t.slice(kb, ke);
        sp.dataset.ttsK = "1";
        sp.dataset.ttsBas = String(mutlak.bas);
        sp.dataset.ttsBit = String(mutlak.bit);
        parca.appendChild(sp);
        if (acik && acik.bas === mutlak.bas) (acik.ek ??= []).push(sp);
        else { acik = { bas: mutlak.bas, bit: mutlak.bit, el: sp }; sonuc.push(acik); }
        imlec = ke;
        if (k.bit <= bit) ki++;
        else break;
      }
      if (imlec < t.length) parca.appendChild(document.createTextNode(t.slice(imlec)));
      dg.replaceWith(parca);
    }
    sira += blokKelime.length;
  }

  return sonuc;
}

/** Tüm vurguları temizler */
export function vurguyuTemizle(): void {
  if (typeof document === "undefined") return;
  document.querySelectorAll(`.${SINIF_AKTIF}, .${SINIF_SONEN}`).forEach((e) => {
    e.classList.remove(SINIF_AKTIF, SINIF_SONEN);
  });
}

/**
 * Karakter konumuna karşılık gelen kelimeyi vurgular.
 *
 * ┌─ İKİLİ ARAMA ⚠️ ──────────────────────────────────────────┐
 * │ Uzun bir haberde binlerce kelime var ve bu işlev saniyede  │
 * │ birkaç kez çağrılıyor. Baştan tarama (`find`) uzun         │
 * │ haberlerde gözle görülür takılma yapıyordu; kelimeler      │
 * │ konuma göre sıralı olduğu için ikili arama kullanılıyor.   │
 * └──────────────────────────────────────────────────────────────┘
 *
 * Geçen kelimenin sarısı `tts-sonen` ile YUMUŞAK kayboluyor;
 * sınıf CSS geçişi bittikten sonra kaldırılıyor.
 */
export function vurgula(kelimeler: Kelime[], karakter: number): number {
  if (kelimeler.length === 0) return -1;

  let alt = 0;
  let ust = kelimeler.length - 1;
  let bulunan = -1;
  while (alt <= ust) {
    const orta = (alt + ust) >> 1;
    const k = kelimeler[orta]!;
    if (karakter < k.bas) { ust = orta - 1; }
    else if (karakter >= k.bit) { alt = orta + 1; bulunan = orta; }
    else { bulunan = orta; break; }
  }
  if (bulunan < 0) bulunan = 0;

  const k = kelimeler[bulunan]!;
  const hedef = k.el;
  if (hedef.classList.contains(SINIF_AKTIF)) return bulunan;

  /* Önceki aktifleri sönmeye bırak */
  document.querySelectorAll<HTMLElement>(`.${SINIF_AKTIF}`).forEach((e) => {
    e.classList.remove(SINIF_AKTIF);
    e.classList.add(SINIF_SONEN);
    /*
     * Geçiş bitince sınıf kalkıyor. `setTimeout` süresi CSS'teki
     * geçiş süresinden biraz uzun; `transitionend` dinlemek
     * öğenin görünmez olduğu durumlarda hiç tetiklenmeyebilir.
     */
    setTimeout(() => e.classList.remove(SINIF_SONEN), 700);
  });

  hedef.classList.add(SINIF_AKTIF);
  k.ek?.forEach((e) => e.classList.add(SINIF_AKTIF));
  return bulunan;
}
