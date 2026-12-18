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
    return [...varOlan].map((el) => ({
      bas: Number(el.dataset.ttsBas ?? -1),
      bit: Number(el.dataset.ttsBit ?? -1),
      el,
    })).filter((k) => k.bas >= 0);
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

    /* Blok içeriğini kelime span'leriyle yeniden kur */
    const parca = document.createDocumentFragment();
    let imlec = 0;
    for (let i = 0; i < blokKelime.length; i++) {
      const k = blokKelime[i]!;
      /* Kelimeden önceki boşluk aynen korunuyor (kopyala-yapıştır bozulmasın) */
      if (k.bas > imlec) {
        parca.appendChild(document.createTextNode(blokMetni.slice(imlec, k.bas)));
      }
      const sp = document.createElement("span");
      sp.textContent = k.s;
      sp.dataset.ttsK = "1";
      const mutlak = bekleyen[i]!;
      sp.dataset.ttsBas = String(mutlak.bas);
      sp.dataset.ttsBit = String(mutlak.bit);
      parca.appendChild(sp);
      sonuc.push({ bas: mutlak.bas, bit: mutlak.bit, el: sp });
      imlec = k.bit;
    }
    if (imlec < blokMetni.length) {
      parca.appendChild(document.createTextNode(blokMetni.slice(imlec)));
    }

    blok.textContent = "";
    blok.appendChild(parca);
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

  const hedef = kelimeler[bulunan]!.el;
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
  return bulunan;
}
