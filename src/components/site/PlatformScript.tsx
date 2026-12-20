/* ══════════════════════════════════════════════════════════════
   PLATFORM İŞARETİ — BOYAMADAN ÖNCE

   ┌─ NEDEN SUNUCUDA KARAR VERİLMİYOR ⚠️ ───────────────────────┐
   │ "Web" ile "webin mobil hâli" ayrımı kullanıcı ajanına     │
   │ bakılarak sunucuda da yapılabilirdi. Yapılmadı:            │
   │                                                              │
   │ • Sayfalar önbelleğe giriyor. Ajana göre dallanmak ya      │
   │   önbelleği ikiye bölerdi ya da ilk isteyenin sürümünü     │
   │   herkese servis ederdi — telefona masaüstü ayarları.      │
   │ • Ajan dizgesi yalan söyleyebiliyor; ekran genişliği       │
   │   söylemiyor.                                                │
   │                                                              │
   │ Bu yüzden karar tarayıcıda, ama BOYAMADAN ÖNCE veriliyor.  │
   │ İşaret `<html data-platform>` olarak duruyor; CSS ve       │
   │ JavaScript aynı işareti okuyor.                             │
   └──────────────────────────────────────────────────────────────┘

   ┌─ NEDEN BİR AN YANLIŞ GÖRÜNMÜYOR ⚠️ ────────────────────────┐
   │ Betik `<head>` içinde, senkron. Tarayıcı ilk kareyi        │
   │ çizmeden önce işaret yerinde oluyor. React'in etkisiyle    │
   │ (useEffect) yapılsaydı ilk kare masaüstü değerleriyle      │
   │ çizilir, sonra atlardı: kapalı olması gereken bir bölüm    │
   │ bir an görünürdü.                                            │
   └──────────────────────────────────────────────────────────────┘

   ⚠ SINIR 768 px. Tailwind'in `md` kırılımıyla aynı; başka bir
     sayı seçmek, arayüzün mobil sayıldığı yerle ayarın mobil
     sayıldığı yeri ayırırdı.
   ══════════════════════════════════════════════════════════════ */

export const PLATFORM_SINIR = 768;

/*
 * ┌─ "Transition was aborted because of invalid state" ⚠️ (43) ─┐
 * │ Sayfa geçişi (`@view-transition { navigation: auto }`) bir  │
 * │ sayfadan ötekine geçerken tarayıcının kendi ViewTransition  │
 * │ nesnesini kuruyor. Geçiş sırasında pencere boyu değişirse   │
 * │ (telefonda adres çubuğu, klavye, döndürme) tarayıcı geçişi  │
 * │ haklı olarak iptal ediyor ve nesnenin vaatleri reddediliyor;│
 * │ kimse karşılamadığı için konsola "yakalanmamış hata" olarak │
 * │ düşüyordu. Geçiş yine iptal ediliyor (sayfa normal açılır), │
 * │ yalnız reddi karşılayan yok değil artık.                    │
 * └──────────────────────────────────────────────────────────────┘
 */
const BETIK = `(function(){try{
var m = window.matchMedia("(max-width:${PLATFORM_SINIR}px)").matches;
document.documentElement.setAttribute("data-platform", m ? "webmobil" : "web");
}catch(e){document.documentElement.setAttribute("data-platform","web");}
try{var b=function(){},g=function(e){var v=e&&e.viewTransition;if(!v)return;
[v.ready,v.finished,v.updateCallbackDone].forEach(function(p){if(p&&p.catch)p.catch(b);});};
window.addEventListener("pagereveal",g);window.addEventListener("pageswap",g);}catch(e){}})();`;

/** 32 (G-01): satır içi betik isteğin nonce'unu taşır (zorla kipinde nonce'suz betik çalışmaz) */
export default function PlatformScript({ nonce }: { nonce?: string }) {
  /* nonce: tarayıcı değeri DOM'dan gizliyor (CSP güvenliği); React geliştirme kipinde uyuşmazlık sayıyordu */
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BETIK }} />;
}
