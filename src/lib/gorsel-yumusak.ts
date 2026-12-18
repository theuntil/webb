/**
 * GÖRSELLER YUMUŞAKÇA BELİRİR (44)
 *
 * Görsel inene kadar görünmez, inince kısa bir solmayla gelir (önceden
 * yarım yarım "pat" diye beliriyordu). Belgenin başında, React'ten önce
 * çalışan satır içi betik; sayfa yüklenirken inen görseller de kapsanıyor.
 *
 * ⚠ GÖRSELİN ÖZNİTELİĞİNE DOKUNULMUYOR. İlk sürüm inen görsele
 *   `data-yuklendi` yazıyordu; hidrasyondan önce eklenen öznitelik React'te
 *   sunucu/istemci uyuşmazlığı sayılıp geliştirme kipinde hata veriyordu.
 *   Gizleme ve solma Web Animations ile (biçem özniteliği de değişmiyor):
 *   görsel belgeye girer girmez (MutationObserver — ilk boyamadan önce)
 *   saydam tutuluyor, inince tutma kaldırılıp solma oynatılıyor.
 * ⚠ Önbellekten hazır gelen görsel hiç beklemiyor (solma yok, gecikme yok).
 * ⚠ Hata veren görsel tutulmuyor (normal hâliyle görünür).
 * ⚠ "Hareketi azalt" tercihinde ya da eski tarayıcıda hiçbir şey yapılmıyor;
 *   betik çalışmazsa görseller her zamanki gibi görünür.
 * ⚠ Bitmiş, `fill: forwards` tutma kare üretmiyor (pil/işlemci yükü yok).
 *
 * Yönetim panelinde aynı betiğin kopyası var (kuzeybati-admin
 * › src/lib/gorsel-yumusak.ts); biri değişirse öbürü de.
 */
export const GORSEL_YUMUSAK = `(function () {
  try {
    var dg = document, kok = dg.documentElement;
    if (typeof kok.animate !== 'function' || typeof MutationObserver !== 'function' || typeof WeakMap !== 'function') return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var tut = new WeakMap();
    var gizle = function (g) {
      if (g.complete || tut.has(g)) return;
      try { tut.set(g, g.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 0, fill: 'forwards' })); } catch (h) {}
    };
    var goster = function (e) {
      var g = e.target;
      if (!g || g.tagName !== 'IMG') return;
      var a = tut.get(g);
      if (!a) return;
      tut.delete(g);
      a.cancel();
      if (e.type === 'load') { try { g.animate([{ opacity: 0 }], { duration: 320, easing: 'ease-out' }); } catch (h) {} }
    };
    new MutationObserver(function (kayitlar) {
      for (var i = 0; i < kayitlar.length; i++) {
        var eklenen = kayitlar[i].addedNodes;
        for (var j = 0; j < eklenen.length; j++) {
          var d = eklenen[j];
          if (d.nodeType !== 1) continue;
          if (d.tagName === 'IMG') gizle(d);
          else if (d.firstElementChild) {
            var ic = d.getElementsByTagName('img');
            for (var k = 0; k < ic.length; k++) gizle(ic[k]);
          }
        }
      }
    }).observe(kok, { childList: true, subtree: true });
    dg.addEventListener('load', goster, true);
    dg.addEventListener('error', goster, true);
  } catch (e) {}
})();`;
