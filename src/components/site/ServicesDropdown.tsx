"use client";
import type { RefObject } from "react";
import { HIZMET_GORUNUM, HIZMET_SIRA } from "./hizmetler";
import Icon from "@/components/ui/Icon";
import AcilirKutu from "@/components/ui/AcilirKutu";
import { serviceHref, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Link from "next/link";

/* ══════════════════════════════════════════════════════════════
   HİZMETLER — MASAÜSTÜ AÇILIR KUTUSU

   ┌─ NEDEN AYRI BİLEŞEN ⚠️ ───────────────────────────────────┐
   │ Masaüstünde de mobildeki gibi ALTTAN kayan bir panel      │
   │ açılıyordu. Fare kullanıcısı düğmeye tıklıyor, ekranın    │
   │ öbür ucunda bir şey beliriyordu; bağlantı kopuk           │
   │ hissettiriyordu.                                            │
   │                                                              │
   │ Bu bileşen düğmenin HEMEN ALTINA açılıyor. Mobildeki      │
   │ `ServicesSheet` olduğu gibi duruyor — dar ekranda alttan  │
   │ açılan panel doğru davranış.                                │
   └──────────────────────────────────────────────────────────────┘

   ┌─ KONUMLANDIRMA ARTIK PORTAL'DA ⚠️ ────────────────────────┐
   │ Kutu `position: absolute` ile düğmenin kabına göre         │
   │ konumlanıyordu. O kap header'ın 54px'lik satırının        │
   │ içindeydi ve o satırda `overflow: hidden` vardı — kutu    │
   │ düğmenin 10px altında açıldığı için kırpılıyor ve         │
   │ görünmez oluyordu.                                          │
   │                                                              │
   │ Konumlandırma `AcilirKutu`ya devredildi: kutu `body`ye    │
   │ portal ediliyor, düğme ölçülüp altına hizalanıyor.        │
   │ Kırpan ata kalmadığı için sorun kökten bitti.             │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/*
 * ⚠ LİSTE ARTIK ELLE YAZILMIYOR.
 * `hizmetler.ts` tek kaynak; yeni hizmet eklenince burada
 * unutulup menüden kaybolamıyor (deprem tam da bu yüzden
 * görünmüyordu).
 */
const SERVICES = HIZMET_SIRA.map((key) => ({ key, ...HIZMET_GORUNUM[key] }));

export default function ServicesDropdown({
  open, onClose, locale, dict, acikHizmetler, capRef,
}: {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  dict: Dictionary;
  /*
   * Panelden açık olan hizmetler. Verilmezse hepsi gösteriliyor
   * — bileşen ayarı bilmek zorunda kalmasın diye.
   */
  acikHizmetler?: Record<string, boolean>;
  /** Kutunun hizalanacağı düğme */
  capRef: RefObject<HTMLElement | null>;
}) {
  return (
    <AcilirKutu
      open={open}
      onClose={onClose}
      capRef={capRef}
      genislik={330}
      etiket={dict.nav.services}
      kacisDesen="[data-hizmet-dugme]"
    >
      <div style={{
        display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8,
      }}>
        {SERVICES.filter((s) => acikHizmetler?.[s.key] !== false).map((s) => (
          <Link
            key={s.key}
            href={serviceHref(locale, s.key)}
            onClick={onClose}
            role="menuitem"
            style={{
              display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: 9,
              padding: "14px 6px", borderRadius: 16,
              background: "var(--s2)", color: "var(--tx)",
              textDecoration: "none",
              transition: "background .14s ease",
            }}
          >
            <span style={{
              width: 40, height: 40, borderRadius: 16,
              background: s.tint, color: s.color,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Icon name={s.icon} size={20} />
            </span>
            <span style={{
              fontSize: 12.5, fontWeight: 700, textAlign: "center",
              lineHeight: 1.25,
            }}>
              {dict.srv[s.key]}
            </span>
          </Link>
        ))}
      </div>
    </AcilirKutu>
  );
}
