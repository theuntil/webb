/* ══════════════════════════════════════════════════════════════
   30r · ŞEHİR SİSTEMİ TEK YAPI                         npm test
   Şehir bağlantıları konum sayfasına gider; eski şehir adresi
   yalnız yedek (kalıcı yönlenir). Konum sayfası ölçümde "sehir"
   türünde sayılır (panel istatistiği bozulmaz).
   ══════════════════════════════════════════════════════════════ */
import { href } from "@/i18n/config";
import { sehirAdresi } from "@/components/site/sehir-adresi";
import { navHref } from "@/components/site/NavLink";
import { sayfaTuru } from "./izleme";
import type { NavItem } from "./types";

let ok = 0;
let top = 0;
function check(ad: string, kosul: boolean): void {
  top++;
  if (kosul) ok++;
  else console.log(`  ✗ ${ad}`);
}

/* şehir bağlantısı */
check("il: konum sayfası", sehirAdresi("tr", { slug: "bursa", konum_yol: "turkiye/bursa" }) === href("tr", "konum", "turkiye/bursa"));
check("il: konum adresi /konum/… biçiminde", sehirAdresi("tr", { slug: "bursa", konum_yol: "turkiye/bursa" }).endsWith("/konum/turkiye/bursa"));
check("KKTC: bölge yolu", sehirAdresi("tr", { slug: "kktc", konum_yol: "kibris/kktc" }).endsWith("/konum/kibris/kktc"));
check("konum yok: eski adres (yönlenir)", sehirAdresi("tr", { slug: "diger", konum_yol: null }) === href("tr", "city", "diger"));
check("konum alanı hiç yok: eski adres", sehirAdresi("tr", { slug: "bursa" }) === href("tr", "city", "bursa"));

/* menüdeki şehir öğesi */
const oge = (yol: string | null): NavItem => ({
  id: "1", location: "header", parent_id: null, kind: "city", label: { tr: "Bursa" }, target_slug: "bursa",
  url: null, icon: null, category_color: null, sort_order: 1, open_new_tab: false, city_konum_yol: yol,
});
check("menü: şehir öğesi konum sayfasına", navHref(oge("turkiye/bursa"), "tr") === href("tr", "konum", "turkiye/bursa"));
check("menü: konumsuz şehir öğesi eski adrese", navHref(oge(null), "tr") === href("tr", "city", "bursa"));

/* ölçüm: konum sayfası şehir türünde */
check("ölçüm: /konum/turkiye/bursa → sehir", sayfaTuru("/konum/turkiye/bursa") === "sehir");
check("ölçüm: /en/location/turkiye → sehir", sayfaTuru("/en/location/turkiye") === "sehir");
check("ölçüm: /konum dizini → sehir", sayfaTuru("/konum") === "sehir");
check("ölçüm: /konumlar-hakkinda değil", sayfaTuru("/konumlar-hakkinda") !== "sehir");
check("ölçüm: eski /city/bursa → sehir", sayfaTuru("/city/bursa") === "sehir");

console.log(`tek konum (30r): ${ok}/${top}`);
if (ok !== top) process.exit(1);
