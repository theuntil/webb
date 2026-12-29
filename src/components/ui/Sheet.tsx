"use client";
import type { ReactNode } from "react";
import Tabaka from "./Tabaka";

/**
 * TABAKA (SHEET) — 44: `Tabaka`nın ince sarmalı
 *
 * E-posta değiştirme, profil/kapak fotoğrafı ve dil seçici bu
 * adla çağırıyor. Önceden kendi kabuğu vardı (başka genişlik,
 * köşe, başlık ve iç boşluk); hesap ayarlarındaki öbür
 * pencerelerle aynı görünmüyordu. Artık tek kabuk `Tabaka`:
 * aynı genişlik, aynı başlık, aynı iç boşluk (`.kb-pencere-govde`).
 * `maxWidth` yalnız gerçekten geniş içerik isteyen yerde verilir.
 */
export default function Sheet({
  open, onClose, title, children, footer, maxWidth,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** İçerik; işlev verilirse kayarak kapanan `kapan` geçiliyor (50: hizmetler paneli) */
  children: ReactNode | ((kapan: () => void) => ReactNode);
  /** Alt şerit; işlevse kayarak kapanan `kapan`ı alıyor (Vazgeç düğmesi için) */
  footer?: ReactNode | ((kapan: () => void) => ReactNode);
  maxWidth?: number;
}) {
  return (
    <Tabaka acik={open} kapat={onClose} baslik={title} yukseklik="oto" genislik={maxWidth} altlik={footer}>
      {(kapan) => <div className="kb-pencere-govde">{typeof children === "function" ? children(kapan) : children}</div>}
    </Tabaka>
  );
}
