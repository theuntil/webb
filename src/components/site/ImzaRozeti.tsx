import type { ImzaGorseli } from "@/lib/types";

/**
 * KÜNYE ROZETİ (43) — haberin sahibinin yuvarlak görseli.
 *
 * Logo arka plansız (saydam PNG olduğu gibi), yuvarlak kırpılır ve
 * sığdırılır; yazar fotoğrafı yuvarlağı doldurur. Koyu zeminde (manşet
 * ya da koyu tema) koyu zemin logosu. Görsel yoksa baş harf (o zaman
 * zemin gerekir) ya da hiçbir şey.
 */
export default function ImzaRozeti({
  imza, ad, boyut, koyuZemin = false, harfYok = false,
}: {
  imza: ImzaGorseli | null | undefined;
  ad: string;
  boyut: number;
  /** her temada koyu zemin (manşet görselinin üstü) */
  koyuZemin?: boolean;
  /** görsel yoksa hiçbir şey çizme */
  harfYok?: boolean;
}) {
  if (!imza) {
    if (harfYok) return null;
    return (
      <span className="kb-imza kb-imza--harf" aria-hidden style={{ width: boyut, height: boyut, fontSize: Math.round(boyut * 0.4) }}>
        {(ad || "•").trim().slice(0, 1).toLocaleUpperCase("tr")}
      </span>
    );
  }
  const sinif = imza.foto ? "kb-imza kb-imza--foto" : "kb-imza";
  if (koyuZemin || imza.foto || imza.acik === imza.koyu) {
    return (
      <span className={sinif} aria-hidden style={{ width: boyut, height: boyut }}>
        <img src={koyuZemin ? imza.koyu : imza.acik} alt="" loading="lazy" decoding="async" />
      </span>
    );
  }
  return (
    <span className={sinif} aria-hidden style={{ width: boyut, height: boyut }}>
      <img className="kb-imza-acik" src={imza.acik} alt="" loading="lazy" decoding="async" />
      <img className="kb-imza-koyu" src={imza.koyu} alt="" loading="lazy" decoding="async" />
    </span>
  );
}
