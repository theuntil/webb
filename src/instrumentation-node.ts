/**
 * AÇILIŞIN NODE TARAFI — `instrumentation.ts` yalnız Node çalışma
 * zamanında çağırıyor (açıklama orada). Edge derlemesine girmiyor.
 */
export async function sunucuBaslat(): Promise<void> {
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
