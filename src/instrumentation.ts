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
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { yapilandirmaBaslat } = await import("./lib/yapilandirma/sunucu");
  const { icSir } = await import("./lib/yapilandirma/ic");
  const sir = icSir();
  let zamanlayici: ReturnType<typeof setTimeout> | null = null;

  const onbellegiTazele = () => {
    if (zamanlayici) clearTimeout(zamanlayici);
    let deneme = 0;
    const dene = () => {
      deneme += 1;
      fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/revalidate`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-kb-ic": sir },
        body: JSON.stringify({ hepsi: true }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          console.log("[yapılandırma] Sayfa önbelleği yeni ayarlarla tazelendi.");
        })
        .catch(() => {
          /* sunucu henüz dinlemiyor olabilir */
          if (deneme < 10) zamanlayici = setTimeout(dene, 3_000);
          else console.warn("[yapılandırma] Sayfa önbelleği tazelenemedi; sayfalar kendi süreleriyle yenilenecek.");
        });
    };
    zamanlayici = setTimeout(dene, 2_000);
  };

  await yapilandirmaBaslat({ genelDegisince: onbellegiTazele });
}
