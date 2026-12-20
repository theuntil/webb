/**
 * GÖRSELLER YUMUŞAKÇA BELİRİR (44; 50: gidip gelme düzeltildi, arka plan görselleri de)
 *
 * Görsel inene kadar görünmez, inince kısa ve hızlı bir solmayla gelir.
 * Belgenin başında, React'ten önce çalışan satır içi betik; sayfa
 * yüklenirken inen görseller de kapsanıyor.
 *
 * ┌─ GÖRSEL GÖRÜNÜP SÖNÜYOR, SONRA BİRDEN GELİYORDU ⚠️ ───────────┐
 * │ Solma tek anahtar kareyle yazılmıştı: animate([{opacity: 0}]). │
 * │ Web Animations'ta tek kare BİTİŞ karesidir; başlangıç o anki │
 * │ değer (1) olur. Sonuç: görsel tam görünüyor, 0'a doğru        │
 * │ sönüyor, animasyon bitince birden geri geliyordu — panelde ve │
 * │ sitede "gidip gelme". Artık iki kare: 0 → öğenin değeri.       │
 * └────────────────────────────────────────────────────────────────┘
 *
 * ┌─ 53 · GÖRSEL GİDİP GELİYORDU (YENİDEN ÇİZİLEN SAYFADA) ⚠️ ─────────────┐
 * │ Hafıza ÖĞE başınaydı. Liste tazelenince, sayfa değişince ya da bileşen  │
 * │ yeniden kurulunca aynı görsel YENİ bir <img> öğesi oluyor; srcset ya da  │
 * │ loading="lazy" olan görselde tarayıcı önbellekten bile olsa `complete`   │
 * │ bir an yanlış dönüyor → görsel gizleniyor, birkaç kare sonra solarak     │
 * │ geliyordu: "geliyor, gidiyor, yeniden geliyor". Artık ADRES hafızası da  │
 * │ var: bu sayfada bir kez inen adres (src, srcset adayları, arka plan)     │
 * │ yeni öğede de gizlenmez, örtülmez; tarayıcı önbellekten hemen çizer.     │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ BİR KEZ GÖRÜNEN GÖRSEL YENİDEN GİZLENMEZ. Kaynağı değişen (src,
 *   srcset) ama daha önce görünmüş görselde tarayıcı yenisi inene kadar
 *   eskisini gösteriyor; gizlemek boşluk ve zıplama demek.
 * ⚠ SATIR İÇİ ARKA PLAN GÖRSELLERİ DE (panel küçük resimleri, kapaklar):
 *   öğenin kendisi gizlenmiyor (içindeki yazı ve simgeler hemen görünsün),
 *   görselin üstüne öğenin zemin renginde iç gölge konuyor, görsel inince
 *   o gölge solarak kalkıyor.
 * ⚠ GÖRSELİN ÖZNİTELİĞİNE DOKUNULMUYOR (React sunucu/istemci uyuşmazlığı
 *   sayıyordu): gizleme ve solma Web Animations ile.
 * ⚠ Önbellekten hazır gelen görsel hiç beklemiyor (solma yok, gecikme yok).
 * ⚠ Hata veren görsel tutulmuyor (normal hâliyle görünür).
 * ⚠ "Hareketi azalt" tercihinde ya da eski tarayıcıda hiçbir şey
 *   yapılmıyor; betik çalışmazsa görseller her zamanki gibi görünür.
 *
 * Yönetim panelinde (kuzeybati-admin › src/lib/gorsel-yumusak.ts) aynı betiğin kopyası var; biri değişirse öbürü de.
 */
export const GORSEL_YUMUSAK = `(function () {
  try {
    var dg = document, kok = dg.documentElement;
    if (typeof kok.animate !== 'function' || typeof MutationObserver !== 'function' || typeof WeakMap !== 'function' || typeof WeakSet !== 'function' || typeof Set !== 'function') return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var SURE = 240, EGRI = 'cubic-bezier(.2,.7,.3,1)';
    var tut = new WeakMap(), goruldu = new WeakSet(), zemin = new WeakMap(), inen = new Set();
    var tam = function (u) { try { return new URL(u, dg.baseURI).href; } catch (h) { return u; } };
    var adresler = function (g) {
      var l = [], s = g.getAttribute('src'), ss = g.getAttribute('srcset');
      if (g.currentSrc) l.push(g.currentSrc);
      if (s) l.push(tam(s));
      if (ss) { var p = ss.split(','); for (var i = 0; i < p.length; i++) { var u = p[i].trim().split(/\\s+/)[0]; if (u) l.push(tam(u)); } }
      return l;
    };
    var hatirla = function (g) { if (g.currentSrc) inen.add(g.currentSrc); var s = g.getAttribute('src'); if (s) inen.add(tam(s)); };
    var biliniyor = function (g) { var l = adresler(g); for (var i = 0; i < l.length; i++) if (inen.has(l[i])) return true; return false; };
    var belir = function (g) {
      try { g.animate([{ opacity: 0 }, { opacity: getComputedStyle(g).opacity }], { duration: SURE, easing: EGRI }); } catch (h) {}
    };
    var gizle = function (g) {
      if (tut.has(g) || goruldu.has(g)) return;
      if (g.complete) { if (g.naturalWidth > 0) { goruldu.add(g); hatirla(g); } return; }
      if (biliniyor(g)) { goruldu.add(g); return; }
      try { tut.set(g, g.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' })); } catch (h) {}
    };
    var yuklendi = function (e) {
      var g = e.target;
      if (!g || g.tagName !== 'IMG') return;
      if (e.type === 'load') { goruldu.add(g); hatirla(g); }
      var a = tut.get(g);
      if (!a) return;
      tut.delete(g);
      a.cancel();
      if (e.type === 'load') belir(g);
    };
    var URL_RE = /url\\(\\s*(['"]?)([^'")]+)\\1\\s*\\)/g;
    var arkaPlan = function (el) {
      var bi = (el.style && el.style.backgroundImage) || '';
      var once = zemin.get(el);
      if (bi.indexOf('url(') < 0) { if (once && once.tut) { once.tut.cancel(); once.tut = null; } return; }
      if (once && once.bi === bi) return;
      if (once && once.tut) { once.tut.cancel(); once.tut = null; }
      var k = { bi: bi, goruldu: false, tut: null };
      zemin.set(el, k);
      var adr = [], m;
      URL_RE.lastIndex = 0;
      while ((m = URL_RE.exec(bi))) { if (!/^data:/i.test(m[2])) adr.push(m[2]); }
      if (!adr.length || (once && once.goruldu)) { k.goruldu = true; return; }
      var res = [];
      for (var i = 0; i < adr.length; i++) {
        var u = tam(adr[i]);
        if (inen.has(u)) continue;
        var im = new Image(); im.src = u;
        if (im.complete && im.naturalWidth > 0) inen.add(u); else res.push(im);
      }
      if (!res.length) { k.goruldu = true; return; }
      var cs = getComputedStyle(el), renk = cs.backgroundColor, golge = cs.boxShadow;
      if (!renk || renk === 'transparent' || /rgba\\([^)]*,\\s*0\\)$/.test(renk)) renk = kok.getAttribute('data-theme') === 'dark' ? '#262722' : '#EDF0EA';
      var ek = golge && golge !== 'none' ? ', ' + golge : '';
      var ort = 'inset 0 0 0 100vmax ' + renk + ek;
      try { k.tut = el.animate([{ boxShadow: ort }, { boxShadow: ort }], { duration: 1, fill: 'forwards' }); } catch (h) { k.goruldu = true; return; }
      var kalan = res.length;
      var bitti = function () {
        if (--kalan > 0 || zemin.get(el) !== k || !k.tut) return;
        k.goruldu = true;
        k.tut.cancel();
        k.tut = null;
        try { el.animate([{ boxShadow: ort }, { boxShadow: 'inset 0 0 0 100vmax transparent' + ek }], { duration: SURE, easing: EGRI }); } catch (h) {}
      };
      var indi = function () { inen.add(this.src); bitti(); };
      for (var j = 0; j < res.length; j++) { if (res[j].complete) { if (res[j].naturalWidth > 0) inen.add(res[j].src); bitti(); } else { res[j].onload = indi; res[j].onerror = bitti; } }
    };
    var tara = function (d) {
      if (d.nodeType !== 1) return;
      if (d.tagName === 'IMG') gizle(d);
      else if (d.style && d.style.backgroundImage) arkaPlan(d);
      if (!d.firstElementChild) return;
      var ic = d.getElementsByTagName('img');
      for (var i = 0; i < ic.length; i++) gizle(ic[i]);
      var bg = d.querySelectorAll('[style*="url("]');
      for (var j = 0; j < bg.length; j++) arkaPlan(bg[j]);
    };
    new MutationObserver(function (kayitlar) {
      for (var i = 0; i < kayitlar.length; i++) {
        var r = kayitlar[i];
        if (r.type === 'childList') { for (var j = 0; j < r.addedNodes.length; j++) tara(r.addedNodes[j]); }
        else if (r.target.tagName === 'IMG') { if (r.attributeName !== 'style') gizle(r.target); }
        else if (r.attributeName === 'style') arkaPlan(r.target);
      }
    }).observe(kok, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'style'] });
    dg.addEventListener('load', yuklendi, true);
    dg.addEventListener('error', yuklendi, true);
  } catch (e) {}
})();`;
