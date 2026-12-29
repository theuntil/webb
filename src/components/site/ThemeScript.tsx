import { GORSEL_YUMUSAK } from "@/lib/gorsel-yumusak";

/**
 * Tema VE yazı boyutu, ilk boyama ÖNCESİNDE uygulanmalı. React
 * hydration'ı beklersek koyu temayı seçmiş kullanıcı bir kare
 * beyaz ekran görür; yazı boyutu da bir kare zıplar. Bu yüzden
 * senkron inline script.
 *
 * ⚠ ASIL SAVUNMA ARTIK ÇEREZ.
 * Sunucu `kb-theme` çerezini okuyup `<html data-theme>` olarak
 * ilk bayta gömüyor (bkz. [locale]/layout.tsx). Bu script iki
 * durumda devrede:
 *   • çerezi olmayan ilk ziyaretçi — sistem tercihinden seçiyor
 *   • çerez ile localStorage ayrışmışsa — çerezi tazeliyor
 *
 * Sunucu zaten doğru attribute'ü koyduysa burada hiçbir şey
 * değişmiyor; yeniden boyama olmuyor.
 */
/* 44: görseller yumuşakça belirir — açıklama ve gerekçe lib/gorsel-yumusak.ts */
const script = `${GORSEL_YUMUSAK}
(function () {
  try {
    var el = document.documentElement;
    var sunucu = el.getAttribute('data-theme');
    var saved = localStorage.getItem('kb-theme');
    var prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
    var theme = saved || sunucu || (prefersLight ? 'light' : 'dark');

    if (theme !== sunucu) el.setAttribute('data-theme', theme);

    /*
     * Çerez tazeleniyor: sonraki sayfa yüklemesinde sunucu
     * doğru temayı ilk bayta gömebilsin. Bir yıl, site kökü.
     */
    document.cookie = 'kb-theme=' + theme + ';path=/;max-age=31536000;samesite=lax';

    /* 44: çocuk modu ilk boyamadan önce: bulanıklık CSS ile hemen (içerik bir an görünmesin) */
    if (localStorage.getItem('kb_cocuk') === '1') el.setAttribute('data-cocuk', '1');

    var read = localStorage.getItem('kb-read');
    if (read === 's' || read === 'm' || read === 'l' || read === 'xl') {
      el.setAttribute('data-read', read);
    }
  } catch (e) {
    if (!document.documentElement.getAttribute('data-theme')) {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }
})();
`;

/** 32 (G-01): satır içi betik isteğin nonce'unu taşır (zorla kipinde nonce'suz betik çalışmaz) */
export default function ThemeScript({ nonce }: { nonce?: string }) {
  /* nonce: tarayıcı değeri DOM'dan gizliyor (CSP güvenliği); React geliştirme kipinde uyuşmazlık sayıyordu */
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: script }} />;
}
