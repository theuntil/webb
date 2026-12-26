"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useCocukModu } from "./CocukModu";

/* ══════════════════════════════════════════════════════════════
   ÇOCUK MODU — PARÇA PARÇA BULANIKLIK (44)

   Önceki sürümde başlık dışındaki her şey TEK perdenin altındaydı
   (reklam, etiketler, benzer haberler dahil); okur sayfanın neresinin
   gizlendiğini anlamıyordu. Artık yalnız içerik parçaları bulanık:
   başlık, kapak ve medya, sesli anlatım, yapay zekâ özeti, metin,
   gömüler. Açıklama ve "çocuk modunu kapat" bir kez, başlığın altında
   (CocukUyari).

   • Uygun denen haberde (`guvenli === true`) parçalar açık.
   • `her`: haber uygun olsa da çocuk modunda HER ZAMAN bulanık
     (yorumlar — okurların yazdığı, denetimsiz bölüm).

   ⚠ BULANIKLIK CSS'TE, İLK BOYAMADAN ÖNCE: `<html data-cocuk="1">`
     tema betiğinde (ThemeScript) yazılıyor; kural globals.css ›
     .kb-cocuk-parca. React yüklenene kadar içerik bir an açık
     görünmüyor. Yüklenince içerik ayrıca `inert` (odak ve ekran
     okuyucu da giremesin).
   ══════════════════════════════════════════════════════════════ */
export default function CocukParca({
  guvenli, her, not, children, className,
}: {
  guvenli?: boolean | null;
  /** haber uygun olsa da çocuk modunda bulanık (yorumlar) */
  her?: boolean;
  /** bulanıkken parçanın üstünde kısa açıklama */
  not?: string;
  children: ReactNode;
  className?: string;
}) {
  const { acik, hazir } = useCocukModu();
  const kilitli = hazir && acik && (Boolean(her) || guvenli !== true);
  /* 68: parça kilitlenince içindeki videolar durur (görsel/video CSS'te ayrıca görünmez: globals.css) */
  const ic = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (kilitli) ic.current?.querySelectorAll("video").forEach((v) => v.pause());
  }, [kilitli]);

  return (
    <div
      className={className ? `kb-cocuk-parca ${className}` : "kb-cocuk-parca"}
      data-guvenli={guvenli === true ? "1" : undefined}
      data-her={her ? "" : undefined}
    >
      <div ref={ic} className="kb-cocuk-parca-ic" inert={kilitli || undefined} aria-hidden={kilitli || undefined}>
        {children}
      </div>
      {not ? (
        <span className="kb-cocuk-not">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /><path d="m3 3 18 18" />
          </svg>
          {not}
        </span>
      ) : null}
    </div>
  );
}
