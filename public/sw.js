/* eslint-disable */
/*
 * ══════════════════════════════════════════════════════════════
 * SERVİS İŞÇİSİ — tarayıcı bildirimleri
 *
 * ┌─ BU DOSYA KÖK DİZİNDE OLMAK ZORUNDA ⚠️ ────────────────────┐
 * │ Servis işçisinin "kapsamı" bulunduğu dizinle sınırlı.      │
 * │ `/_next/static/sw.js` adresinden sunulsaydı yalnızca o     │
 * │ dizini yönetirdi ve site genelinde bildirim alamazdı.      │
 * │ Bu yüzden `public/` içinde, yani `/sw.js` adresinde.        │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ İÇİNDE NEXT.JS YOK ⚠️ ────────────────────────────────────┐
 * │ Servis işçisi ayrı bir çalışma ortamı: React yok, DOM yok, │
 * │ `window` yok. Buraya uygulama kodundan bir şey import      │
 * │ etmek sessizce çalışmayan bir işçi üretiyor.                │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ ÖNBELLEK YOK, BİLEREK ⚠️ ─────────────────────────────────┐
 * │ Bir haber sitesinde çevrimdışı önbellek tehlikeli: okur    │
 * │ dünkü manşeti bugünün haberi sanıyor. Bu işçi yalnızca     │
 * │ bildirim taşıyor; `fetch` olayını hiç dinlemiyor, böylece  │
 * │ tüm istekler doğrudan ağa gidiyor.                          │
 * └──────────────────────────────────────────────────────────────┘
 * ══════════════════════════════════════════════════════════════
 */

self.addEventListener("install", () => {
  /*
   * ⚠ BEKLEMEDEN DEVREYE GİRİYOR.
   *   Varsayılan davranışta yeni işçi, eski işçi kapanana
   *   kadar "waiting" durumunda bekliyor. Okur sekmeyi hiç
   *   kapatmazsa günlerce eski işçi çalışıyor ve düzeltilen
   *   bir hata ona hiç ulaşmıyor.
   */
  self.skipWaiting();
});

self.addEventListener("activate", (olay) => {
  /* Açık sekmeleri de hemen bu işçiye bağla */
  olay.waitUntil(self.clients.claim());
});

/* ── Bildirim geldi ─────────────────────────────────────────── */
self.addEventListener("push", (olay) => {
  /*
   * ⚠ GÖVDE JSON OLMAYABİLİR.
   *   Tarayıcı testlerinde ve bazı aracı sunucularda düz
   *   metin geliyor. `JSON.parse` patlarsa `push` olayı
   *   sessizce düşüyor ve bildirim HİÇ gösterilmiyor —
   *   tarayıcı da bunu kullanıcıya söylemiyor.
   */
  let v = {};
  try {
    v = olay.data ? olay.data.json() : {};
  } catch (_) {
    try { v = { baslik: olay.data.text() }; } catch (_) { v = {}; }
  }

  const baslik = v.baslik || "Kuzeybatı Haber";
  const secenekler = {
    body: v.govde || "",
    icon: v.ikon || "/icon/bildirim-192.png",
    badge: v.rozet || "/icon/bildirim-mono.png",
    image: v.gorsel || undefined,
    /*
     * ⚠ `tag` BENZERSİZ OLMAK ZORUNDA.
     *   Sabit bir etiket verildiğinde her yeni bildirim
     *   öncekinin ÜZERİNE yazıyor: okur üç haber kaçırıp
     *   yalnızca son bildirimi görüyor.
     */
    tag: v.gonderi || `kb-${Date.now()}`,
    data: { yol: v.yol || "/", gonderi: v.gonderi || null },
    /*
     * ⚠ `renotify` OLMADAN SESSİZ KALIYOR.
     *   Aynı etiketle gelen bildirim varsayılan olarak
     *   titreşim ve ses çıkarmıyor.
     */
    renotify: v.sessiz !== true,
    /* yama 312: panel › Bildirimler › "Sesli bildirim" kapalıysa sessiz */
    silent: v.sessiz === true,
    requireInteraction: false,
    lang: v.dil || "tr",
    dir: v.dil === "ar" ? "rtl" : "auto",
  };

  olay.waitUntil(self.registration.showNotification(baslik, secenekler));
});

/* ── Bildirime tıklandı ─────────────────────────────────────── */
self.addEventListener("notificationclick", (olay) => {
  olay.notification.close();
  const yol = (olay.notification.data && olay.notification.data.yol) || "/";

  olay.waitUntil((async () => {
    /*
     * ⚠ YALNIZ KENDİ KÖKÜMÜZ: yük bizden gelse de "yol" başka bir
     *   adres ya da `javascript:` olursa ana sayfa açılıyor (açık
     *   yönlendirme olmasın).
     */
    let hedef = self.location.origin + "/";
    try {
      const u = new URL(String(yol), self.location.origin);
      if (u.origin === self.location.origin) {
        /* YAMA 307: istatistikte "Anlık bildirim" kaynağı (site ilk görüntülemede siler) */
        u.searchParams.set("kb_giris", "bildirim");
        hedef = u.href;
      }
    } catch (_) { /* bozuk yol: ana sayfa */ }
    const pencereler = await self.clients.matchAll({
      type: "window", includeUncontrolled: true,
    });

    /*
     * ⚠ AÇIK SEKME VARSA YENİSİ AÇILMIYOR.
     *   Her tıklamada `openWindow` çağırmak, okurun
     *   tarayıcısında onlarca sekme bırakıyordu. Aynı
     *   kökten açık bir pencere varsa oraya yönlendirilip
     *   öne alınıyor.
     */
    for (const p of pencereler) {
      if (p.url === hedef) { await p.focus(); return; }
    }
    for (const p of pencereler) {
      if ("navigate" in p) {
        try { const y = await p.navigate(hedef); if (y) { await y.focus(); return; } }
        catch (_) { /* bazı tarayıcılarda izin yok; pencere açılacak */ }
      }
    }
    await self.clients.openWindow(hedef);
  })());
});

/* ── Abonelik yenilendi ─────────────────────────────────────── */
self.addEventListener("pushsubscriptionchange", (olay) => {
  /*
   * ┌─ SESSİZ ABONELİK KAYBI ⚠️ ────────────────────────────────┐
   * │ Tarayıcı aboneliği kendiliğinden yenileyebiliyor (anahtar │
   * │ döndürme, profil taşıma). Eski adres o anda ölüyor ve     │
   * │ okur bir daha bildirim almıyor — hiçbir hata görmeden.    │
   * │ Yeni abonelik burada sunucuya yazılıyor.                   │
   * │                                                              │
   * │ ⚠ ANAHTARLAR `self.__KB` ÜZERİNDEN GELİYOR.                │
   * │   Servis işçisi uygulama koduna erişemiyor; kayıt         │
   * │   adresi ve VAPID anahtarı, abone olunurken                │
   * │   `postMessage` ile buraya veriliyor ve burada            │
   * │   saklanıyor.                                                │
   * └──────────────────────────────────────────────────────────────┘
   */
  olay.waitUntil((async () => {
    const ayar = await ayarOku();
    if (!ayar || !ayar.vapid || !ayar.url || !ayar.anahtar) return;

    const yeni = olay.newSubscription ?? await self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64ToU8(ayar.vapid),
    });
    if (!yeni) return;

    const j = yeni.toJSON();
    const baslik = {
      "content-type": "application/json",
      apikey: ayar.anahtar,
      authorization: `Bearer ${ayar.anahtar}`,
    };
    const yazildi = await fetch(`${ayar.url}/rest/v1/rpc/bildirim_cihaz_kaydet`, {
      method: "POST",
      headers: baslik,
      body: JSON.stringify({
        p: {
          jeton: j.endpoint, saglayici: "webpush", platform: "web",
          p256dh: j.keys && j.keys.p256dh, auth: j.keys && j.keys.auth,
          locale: ayar.dil || "tr", ua: self.navigator && self.navigator.userAgent,
        },
      }),
    }).then((r) => r.ok, () => false);

    /*
     * ⚠ ESKİ ADRES SUNUCUDAN AYRILIYOR (yama 276 · bölüm 35).
     *   Yalnız yeni adres yazıldıysa: yazılamadıysa eski kayıt en
     *   azından bir sonraki eşitlemeye kadar duruyor.
     */
    const eski = olay.oldSubscription && olay.oldSubscription.endpoint;
    if (yazildi && eski && eski !== j.endpoint) {
      await fetch(`${ayar.url}/rest/v1/rpc/bildirim_cihaz_ayir`, {
        method: "POST", headers: baslik, body: JSON.stringify({ p_jeton: eski }),
      }).catch(() => {});
    }
  })());
});

/* ── Uygulamadan gelen ayar ─────────────────────────────────── */
const AYAR_DEPO = "kb-bildirim-ayar";

self.addEventListener("message", (olay) => {
  if (!olay.data || olay.data.tip !== "kb-ayar") return;
  olay.waitUntil(ayarYaz(olay.data.ayar));
});

/*
 * ⚠ `localStorage` SERVİS İŞÇİSİNDE YOK.
 *   İlk denemede onu kullanmıştım; işçi "localStorage is not
 *   defined" ile düşüyor ve bildirim hiç gelmiyordu. Cache
 *   Storage işçide çalışan tek kalıcı depo.
 */
async function ayarYaz(ayar) {
  const c = await caches.open(AYAR_DEPO);
  await c.put("/ayar", new Response(JSON.stringify(ayar), {
    headers: { "content-type": "application/json" },
  }));
}

async function ayarOku() {
  try {
    const c = await caches.open(AYAR_DEPO);
    const r = await c.match("/ayar");
    return r ? await r.json() : null;
  } catch (_) { return null; }
}

function b64ToU8(b64) {
  const pay = "=".repeat((4 - (b64.length % 4)) % 4);
  const ham = atob((b64 + pay).replace(/-/g, "+").replace(/_/g, "/"));
  const u8 = new Uint8Array(ham.length);
  for (let i = 0; i < ham.length; i++) u8[i] = ham.charCodeAt(i);
  return u8;
}
