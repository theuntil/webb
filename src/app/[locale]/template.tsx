import type { ReactNode } from "react";

/**
 * 37: sayfa geçişi. Şablon her gezinmede yeniden kurulur; içerik kısa bir saydamlık geçişiyle gelir
 * (kimlik.css › .kb-gecis). Dönüşüm yok: sabit konumlu katmanlar (alt çubuk, pencereler) yerinden oynamasın.
 * "Hareketi azalt" açıksa geçiş yok.
 */
export default function Gecis({ children }: { children: ReactNode }) {
  return <div className="kb-gecis">{children}</div>;
}
