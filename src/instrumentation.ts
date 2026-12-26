/**
 * AÇILIŞ (30m)
 *
 * Web konteynerinde ortam değişkeni yok: site ayarlarını yönetim
 * panelinden alıyor (`lib/yapilandirma`). Sunucu ilk isteği karşılamadan
 * önce bağlantı ve son sağlam paket diskten okunuyor, paket bir kez
 * isteniyor (en çok birkaç saniye beklenir) ve dakikalık yenileme başlıyor.
 *
 * Okura giden ayarlar (Supabase, CDN, site adresi…) ilk kez geldiğinde ya
 * da panelde değiştiğinde site kendi önbelleğini tazeliyor: imaj ayarsız
 * derlendiği için derlemede üretilen sayfalar (site haritası, manifest,
 * piyasa uçları) ayarsızdı.
 */
export async function register(): Promise<void> {
  /*
   * ⚠ KOŞUL BLOK BİÇİMİNDE, ERKEN DÖNÜŞLE DEĞİL (44).
   *   `if (… !== "nodejs") return;` ardından gelen dinamik içe aktarmalar
   *   derleyicinin edge derlemesinde de çözülüyordu; geliştirme kipinde
   *   `node:crypto` edge'de "UnhandledSchemeError" verip API uçlarını 500'e
   *   düşürüyordu. Blok biçiminde koşul derlemede sabitleniyor ve edge
   *   paketine Node modülü girmiyor (Next'in önerdiği biçim).
   */
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { sunucuBaslat } = await import("./instrumentation-node");
    await sunucuBaslat();
  }
}
