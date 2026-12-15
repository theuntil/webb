import type { NavItem } from "@/lib/types";
import type { Locale } from "@/i18n/config";
import { navHref } from "./NavLink";

/* ══════════════════════════════════════════════════════════════
   AKTİF MENÜ ÖĞESİ — TEK KAYNAK

   ┌─ AYNI MANTIK İKİ YERDE AYRI YAZILMIŞTI ⚠️ ─────────────────┐
   │ Masaüstü menüsü (`NavPills`) bu hesabı adres çubuğundan    │
   │ yapıyordu. Mobil menü şeridi ise Header içinde ESKİ        │
   │ mantıkta kalmıştı:                                          │
   │                                                              │
   │   item.kind === "home" && !active                            │
   │                                                              │
   │ `active` özelliğini sayfaların çoğu göndermiyor, dolayısıyla│
   │ bu koşul HER SAYFADA doğru çıkıyordu: mobilde hangi sayfada │
   │ olursan ol "Ana sayfa" seçili görünüyordu. Masaüstünde      │
   │ düzeltilen hata mobilde düzeltilmemişti.                     │
   │                                                              │
   │ Mantık artık tek dosyada. İki menü de buradan okuyor;       │
   │ biri düzeltilip diğeri geride kalamaz.                      │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/** Yoldan dil önekini atar: "/tr/kategori/spor" → "/kategori/spor" */
export function dilsiz(yol: string): string {
  return yol.replace(/^\/(tr|en|ar|ru)(?=\/|$)/, "") || "/";
}

/**
 * Bu menü öğesi şu anki sayfaya karşılık geliyor mu?
 *
 * Karşılaştırma ADRES üzerinden: menü öğesinin gideceği yer ile
 * bulunduğumuz yer. Böylece kategori, şehir, kurumsal sayfa —
 * hepsi tek kuralla çözülüyor ve yeni bir sayfa eklendiğinde
 * ayrıca bir şey yapmak gerekmiyor.
 *
 * ⚠ HİÇBİRİ SEÇİLİ OLMAYABİLİR.
 * Okur arama, iletişim ya da bir yazar sayfasındaysa menüde
 * karşılığı yok — o zaman hiçbiri vurgulanmıyor. Eskiden bu
 * durumda Ana sayfa yanıyordu ve okur nerede olduğunu şaşırıyordu.
 */
export function aktifMi(item: NavItem, locale: Locale, yol: string): boolean {
  const simdi = dilsiz(yol);
  const hedef = dilsiz(navHref(item, locale));

  if (item.kind === "home") return simdi === "/";

  /*
   * ┌─ SİTE İÇİ "url" MADDELERİ DE VURGULANIYOR ⚠️ ─────────────┐
   * │ Burada `kind === "url"` olan her madde için koşulsuz       │
   * │ `false` dönüyordu: "dış bağlantı hiçbir zaman aktif        │
   * │ olmaz". Gerekçe doğru ama kural fazla genişti —            │
   * │ panelden eklenen bir "url" maddesi SİTE İÇİNE de          │
   * │ bakabiliyor. Menüdeki "Reels" tam böyle: `kind = "url"`,  │
   * │ `url = "/reels"`. Sonuç: Reels sayfasındayken menüde      │
   * │ hiçbir şey seçili görünmüyordu.                            │
   * │                                                              │
   * │ Ayrım artık türe değil ADRESE bakıyor: `/` ile başlayan    │
   * │ (ama `//` ile başlamayan) bir adres site içidir ve normal │
   * │ maddeler gibi karşılaştırılıyor. Şema içeren ya da `//`   │
   * │ ile başlayan adresler gerçekten dışarıdır, vurgulanmıyor. │
   * └──────────────────────────────────────────────────────────────┘
   */
  if (item.kind === "url") {
    const ham = (item.url ?? "").trim();
    const siteIci = ham.startsWith("/") && !ham.startsWith("//");
    if (!siteIci) return false;
    const u = dilsiz(ham.split(/[?#]/)[0] ?? "");
    if (u === "/") return simdi === "/";
    return simdi === u || simdi.startsWith(u + "/");
  }

  if (hedef === "/") return simdi === "/";

  /*
   * Alt sayfalar da sayılıyor: "/kategori/spor/2" (sayfalama)
   * ya da "/kategori/spor?siralama=..." Spor sekmesini yakıyor.
   */
  return simdi === hedef || simdi.startsWith(hedef + "/");
}
