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

/* 57: belgeler arası sayfa geçişi (`@view-transition`) kaldırıldı; geçişin iptal reddini karşılayan dinleyiciye
   (43) artık gerek yok — tarayıcı geçiş nesnesi kurmuyor. */
const BETIK = `(function(){try{
var m = window.matchMedia("(max-width:${PLATFORM_SINIR}px)").matches;
document.documentElement.setAttribute("data-platform", m ? "webmobil" : "web");
}catch(e){document.documentElement.setAttribute("data-platform","web");}})();`;

/** 32 (G-01): satır içi betik isteğin nonce'unu taşır (zorla kipinde nonce'suz betik çalışmaz) */
export default function PlatformScript({ nonce }: { nonce?: string }) {
  /* nonce: tarayıcı değeri DOM'dan gizliyor (CSP güvenliği); React geliştirme kipinde uyuşmazlık sayıyordu */
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: BETIK }} />;
}
