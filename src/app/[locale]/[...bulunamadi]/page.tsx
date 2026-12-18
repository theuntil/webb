import { notFound } from "next/navigation";

/* ══════════════════════════════════════════════════════════════
   YAKALAYICI ROTA

   ┌─ NEDEN GEREKLİ ⚠️ ─────────────────────────────────────────┐
   │ Tanımlı hiçbir rotaya uymayan adres Next.js'in kendi ham  │
   │ 404 ekranına düşüyordu: sitenin başlığı, menüsü ve        │
   │ tasarımı olmayan boş bir sayfa.                            │
   │                                                              │
   │ Bu rota her şeyi yakalayıp `notFound()` çağırıyor; böylece │
   │ `[locale]/not-found.tsx` devreye giriyor ve okur site      │
   │ düzeni içinde bir 404 görüyor.                             │
   └──────────────────────────────────────────────────────────────┘

   ⚠ EN SON EŞLEŞİYOR.
   Next.js önce daha belirgin rotaları deniyor; bu dosya
   yalnızca hiçbiri tutmazsa çalışıyor.
   ══════════════════════════════════════════════════════════════ */

export default function Bulunamadi(): never {
  notFound();
}
