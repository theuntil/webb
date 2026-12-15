/* ══════════════════════════════════════════════════════════════
   SAYFA TÜRÜ

   ┌─ KURAL TEK YERDE ⚠️ ────────────────────────────────────────┐
   │ Aynı liste hem `middleware.ts` içinde hem düzende ayrı     │
   │ yazılıydı. Biri değiştiğinde diğeri unutulunca sunucu ve   │
   │ istemci farklı karar veriyor, React uyumsuzluk hatası      │
   │ (#418) üretiyordu.                                           │
   │                                                              │
   │ `middleware.ts` bu dosyayı içe aktaramıyor (kenar çalışma  │
   │ ortamı), ama listeler burada tanımlı ve orası da buradan   │
   │ okuyor.                                                      │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/*
 * ┌─ YALNIZCA İNGİLİZCE ADRESLER YAZILIYDI ⚠️ ─────────────────┐
 * │ ÖLÇÜLEN SORUN: /hesabim sayfasında footer görünüyordu —    │
 * │ oysa panel ekranında olmaması gerekiyordu.                 │
 * │                                                              │
 * │ Sebep: liste yalnızca "account" içeriyordu. Türkçe         │
 * │ varsayılan dil ve adres ÖNEKSİZ geliyor: `/hesabim`.       │
 * │ `bolumEsler` dil önekini soyuyor ama ROTA ADINI            │
 * │ çevirmiyor; `/hesabim` hiçbir zaman `/account`a eşleşmedi. │
 * │                                                              │
 * │ Sunucu tarafı doğru karar veriyordu (middleware yeniden    │
 * │ yazılmış `/tr/account` yolunu görüyor), ama `CiplakDegilse`│
 * │ istemcide `usePathname()` ile GERÇEK adrese bakıyor ve     │
 * │ sunucunun kararını eziyordu. Bu yüzden hata yalnızca       │
 * │ tarayıcıda görünüyordu.                                      │
 * │                                                              │
 * │ ⚠ ÇEVİRİLER `i18n/config.ts` İLE AYNI KALMALI. Oraya yeni │
 * │   bir dil ya da rota eklenirse buraya da eklenecek.        │
 * └──────────────────────────────────────────────────────────────┘
 */

/** Header ve footer olmayan, tam genişlik ekranlar */
export const CIPLAK_BOLUMLER = [
  "login", "giris", "dukhul", "vhod",
  "signup", "kayit", "tasjil", "registraciya",
  "reset-password", "sifre-sifirla", "istiadat-kalima", "sbros-parolya",
  "complete-profile", "profil-tamamla", "ikmal-almilaf", "zapolnit-profil",
  "verify-email", "eposta-dogrula", "tawthiq-albarid", "podtverdit-pochtu",
  "reels",
  /*
   * ┌─ /app DA TAM SADE ⚠️ ──────────────────────────────────────┐
   * │ Uygulama indirme sayfası bir mağaza vitrinidir: başlık,   │
   * │ alt bilgi ve mobil sekme çubuğu ekranı bölüyor, hepsi de  │
   * │ okuru SİTEYE geri çağırıyor — oysa sayfanın tek işi       │
   * │ mağazaya göndermek. Kendi "Ana sayfa" çıkışı var.         │
   * │                                                              │
   * │ ⚠ İKİ YOL BİRDEN YAZILI.                                   │
   * │   Okurun gördüğü adres  : /app                             │
   * │   Middleware'in yazdığı : /tr/page/app                     │
   * │   `bolumEsler` yalnızca DİL önekini soyuyor, rota adını    │
   * │   çevirmiyor. Tek biçim yazılsaydı sunucu ile istemci      │
   * │   farklı karar verir, React #418 uyumsuzluğu çıkardı.      │
   * └──────────────────────────────────────────────────────────────┘
   */
  "app", "page/app",
  /*
   * ⚠ BÜLTEN SAYFALARI — `middleware.ts` İLE AYNI LİSTE.
   *   Üç yol da çevrilmiyor, her dilde aynı biçimde yazılıyor
   *   (bkz. `lib/bulten-yol.ts`). Biri değişirse ikisi birden
   *   değişmeli; sunucu ve istemci farklı karar verirse React
   *   #418 uyumsuzluğu çıkar.
   */
  "bulten-tercih", "bulten-cikis", "bulten-onay",
] as const;

/**
 * Hesap paneli — header, footer ve reklam YOK.
 *
 * ⚠ Burası bir uygulama ekranı: kendi gezinmesini taşıyor,
 *   sitenin başlığı ve alt bilgisi üstüne binmiyor, reklam
 *   gösterilmiyor.
 */
export const PANEL_BOLUMLER = [
  "account", "hesabim", "hisabi", "akkaunt",
] as const;

/**
 * Yol bu bölümlerden birine mi ait?
 *
 * ⚠ DİL ÖNEKİ SOYULUYOR.
 * Türkçe varsayılan olduğu için öneksiz geliyor: `/hesabim`.
 * Diğer dillerde önekli: `/en/account`.
 */
export function bolumEsler(yol: string, bolumler: readonly string[]): boolean {
  const sade = yol.replace(/^\/(tr|en|ar|ru)(?=\/|$)/, "") || "/";

  return bolumler.some(
    (b) => sade === `/${b}` || sade.startsWith(`/${b}/`),
  );
}

export function ciplakMi(yol: string): boolean {
  return bolumEsler(yol, CIPLAK_BOLUMLER);
}

export function panelMi(yol: string): boolean {
  return bolumEsler(yol, PANEL_BOLUMLER);
}
