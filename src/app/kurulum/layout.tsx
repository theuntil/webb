import type { Metadata } from "next";
import type { ReactNode } from "react";

/*
 * 30m · KURULUM EKRANI
 * Kök düzen yalnız bir kabuk (`<html>` dil düzeninde basılıyor); kurulum
 * ekranı dil düzeninin DIŞINDA, kendi `<html>`'ini basıyor. Arama
 * motorları dizine eklemesin.
 */
export const metadata: Metadata = {
  title: "Site kurulumu",
  robots: { index: false, follow: false },
};

export default function KurulumDuzeni({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
