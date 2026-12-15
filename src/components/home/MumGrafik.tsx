/* ══════════════════════════════════════════════════════════════
   MUM GRAFİĞİ (mini)

   ┌─ GERÇEK MUM İÇİN VERİ YOK ⚠️ ─────────────────────────────┐
   │ Klasik mum çubuğu dört değer ister: açılış, en yüksek,    │
   │ en düşük, kapanış (OHLC). Sağlayıcının seri ucu           │
   │ (`/v1/series`, TCMB/EVDS) yalnızca GÜNLÜK KAPANIŞ         │
   │ veriyor — fitil çizecek en yüksek/en düşük yok.            │
   │                                                              │
   │ Uydurmak kolay olurdu ama yanıltıcı olurdu: fitil          │
   │ gördüğünde okur onu gerçek gün içi aralık sanar.          │
   │                                                              │
   │ Bunun yerine ardışık kapanışlardan MUM GÖVDESİ            │
   │ çiziliyor — bu türetme dürüst:                             │
   │                                                              │
   │     açılış(i)  = kapanış(i-1)                               │
   │     kapanış(i) = kapanış(i)                                 │
   │                                                              │
   │ Yani her gövde "o gün ne kadar yükseldi/düştü" diyor.     │
   │ Fitil YOK, çünkü veri yok.                                  │
   └──────────────────────────────────────────────────────────────┘

   ┌─ NEDEN SON N GÜN ⚠️ ──────────────────────────────────────┐
   │ 30 günün tamamı 62px genişliğe sığdırılınca her gövde     │
   │ 1px'den ince kalıyor ve gri bir lekeye dönüşüyordu.       │
   │ Son 14 gün bu ölçekte okunabilir kalınlıkta çiziliyor.    │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/** Bu ölçekte okunabilir kalan en fazla gövde sayısı */
const EN_FAZLA = 14;

export default function MumGrafik({
  points, width = 64, height = 26,
}: {
  /** Günlük kapanış serisi (eskiden yeniye) */
  points: number[];
  width?: number;
  height?: number;
}) {
  /* İki nokta olmadan tek bir gövde bile çizilemez */
  if (!points || points.length < 2) return null;

  const seri = points.slice(-(EN_FAZLA + 1));
  const n = seri.length - 1;           // gövde sayısı

  const min = Math.min(...seri);
  const max = Math.max(...seri);
  const span = max - min || 1;

  /*
   * ⚠ ÇİZİM 0-100 KUTUSUNDA, `preserveAspectRatio="none"` ile
   * esnetiliyor. Gövde genişliği de bu orana göre hesaplanıyor;
   * piksel cinsinden sabit verilseydi kutu boyutu değişince
   * gövdeler bozulurdu.
   */
  const adim = 100 / n;
  const govdeEn = Math.max(adim * 0.58, 2.2);

  /** Değeri 0-100 kutusunda y konumuna çevirir (ters eksen) */
  const y = (v: number) => 100 - ((v - min) / span) * 100;

  const govdeler = [];
  for (let i = 1; i < seri.length; i++) {
    const acilis = seri[i - 1];
    const kapanis = seri[i];
    const yukseldi = kapanis >= acilis;

    const ust = y(Math.max(acilis, kapanis));
    const alt = y(Math.min(acilis, kapanis));

    /*
     * ⚠ EN AZ BİR ÇİZGİ KALINLIĞI.
     * Değişmeyen günde gövde yüksekliği sıfır çıkıyor ve hiç
     * çizilmiyordu — grafikte boşluk oluşuyordu. Yatay çizgi
     * olarak gösteriliyor ("o gün değişmedi" bilgisi de bilgi).
     */
    const yukseklik = Math.max(alt - ust, 1.6);

    const x = (i - 1) * adim + (adim - govdeEn) / 2;

    govdeler.push(
      <rect
        key={i}
        x={x.toFixed(2)}
        y={ust.toFixed(2)}
        width={govdeEn.toFixed(2)}
        height={yukseklik.toFixed(2)}
        rx="0.8"
        fill={yukseldi ? "var(--ac2)" : "var(--dn)"}
        /*
         * Son gövde tam opak, öncekiler hafif soluk: gözün
         * önce bugüne gitmesi için.
         */
        opacity={i === seri.length - 1 ? 1 : 0.55}
      />,
    );
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
      focusable="false"
      style={{ display: "block", flexShrink: 0 }}
    >
      {govdeler}
    </svg>
  );
}
