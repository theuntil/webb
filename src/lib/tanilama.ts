/* ══════════════════════════════════════════════════════════════
   HİZMET TANILAMA — "WIDGET NEDEN YOK" SORUSU

   ┌─ SESSİZ KAYBOLMA ⚠️ ───────────────────────────────────────┐
   │ Ana sayfadaki hizmet kartları veri gelmeyince hiç         │
   │ basılmıyor — bu doğru davranış, boş kutu göstermekten     │
   │ iyi. Ama ÜÇ servis bunu hiçbir iz bırakmadan yapıyordu:   │
   │                                                              │
   │   piyasa  → `piyasaQuotes` anahtar yoksa [] dönüyor       │
   │   eczane  → `pharmacyConfigured()` false, log yok         │
   │   hava    → `getWeather` her hatayı `return null` yutuyor │
   │                                                              │
   │ Sonuç: kart kayboluyor, sunucu günlüğünde tek satır yok   │
   │ ve sebep tahmin edilmeye çalışılıyor. Sebepler çok farklı:│
   │   • panelden hizmet kapatılmış                             │
   │   • ortam değişkeni (API anahtarı) tanımsız               │
   │   • sunucudan o adrese çıkış engelli                       │
   │   • sağlayıcı hata dönüyor                                  │
   │                                                              │
   │ Hepsi aynı görünüyordu: boşluk.                            │
   └──────────────────────────────────────────────────────────────┘

   ┌─ NEDEN "BİR KEZ" ⚠️ ──────────────────────────────────────┐
   │ Ana sayfa ISR ile 60 saniyede bir yeniden üretiliyor.     │
   │ Her üretimde uyarı basılsaydı günlük dakikada bir aynı    │
   │ satırla dolar ve gerçek hatalar içinde kaybolurdu.        │
   │                                                              │
   │ Her sebep süreç başına BİR KEZ yazılıyor. Yeniden         │
   │ dağıtımda süreç yenileniyor ve durum tekrar görünüyor.    │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

const yazilanlar = new Set<string>();

/**
 * Aynı sebebi süreç boyunca bir kez yazar.
 *
 * `anahtar` tekrarları ayırıyor; `mesaj` okunan satır.
 */
export function birKezUyar(anahtar: string, mesaj: string): void {
  if (yazilanlar.has(anahtar)) return;
  yazilanlar.add(anahtar);
  console.warn(mesaj);
}

/**
 * Bir hizmet kartının neden çizilmediğini bildirir.
 *
 * Mesaj biçimi bilerek tek tip: günlükte `[HİZMET]` araması
 * eksik olan her şeyi tek seferde getiriyor.
 */
export function hizmetYok(
  ad: string,
  sebep: string,
  cozum?: string,
): void {
  birKezUyar(
    `hizmet:${ad}:${sebep}`,
    `[HİZMET] ${ad} kartı gösterilmiyor — ${sebep}`
      + (cozum ? ` · ${cozum}` : ""),
  );
}

/**
 * Dış servise erişilemedi.
 *
 * ⚠ ADRESİ DE YAZIYOR. Kendi sunucusunda duran biri için
 * "erişilemiyor" tek başına işe yaramaz; hangi adrese
 * çıkamadığını bilmesi gerekiyor — güvenlik duvarı kuralını
 * ona göre açacak.
 */
export function servisUlasilmaz(ad: string, adres: string, hata: unknown): void {
  const h = hata instanceof Error ? hata.message : String(hata);
  birKezUyar(
    `ulasilmaz:${ad}`,
    `[HİZMET] ${ad} verisi alınamadı — ${adres} adresine ulaşılamıyor`
      + ` · ${h.slice(0, 120)}`
      + " · sunucunun bu adrese çıkışı açık mı kontrol et",
  );
}
