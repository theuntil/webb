import type { ReactNode } from "react";
import { cizimBitinceBirak } from "@/lib/cizim-bellek";
import "./globals.css";
import "./kimlik.css";

/**
 * Kök layout sadece bir kabuk. Gerçek <html> etiketi ve dil/yön
 * bilgisi [locale]/layout.tsx içinde belirleniyor — çünkü `dir`
 * ve `lang` dile bağlı ve burada henüz dil bilinmiyor.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  /* 65: çizim bitince isteğin belleği bırakılsın — bkz. lib/cizim-bellek.ts */
  cizimBitinceBirak();
  return children;
}
