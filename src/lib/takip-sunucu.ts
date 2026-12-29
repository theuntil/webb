import "server-only";
import { createAuthedClient } from "@/lib/supabase/server";
import { publicConfig } from "@/lib/config";
import type { TakipIlk, TakipTuru } from "@/lib/takip-turleri";

/* ══════════════════════════════════════════════════════════════
   TAKİP DURUMU — SAYFAYLA BİRLİKTE (50)

   ┌─ "TAKİP ET" 1–2 SANİYE GÖRÜNÜP SONRA DÜZELİYORDU ⚠️ ─────────┐
   │ Takip düğmesi durumu tarayıcıda, sayfa açıldıktan sonra      │
   │ soruyordu; o sürede varsayılan "Takip et" çiziliyordu. Takip │
   │ eden okur sayfayı yenileyince ya da geri gelince önce        │
   │ "Takip et", sonra "Takip ediliyor" görüyordu.                 │
   │                                                                │
   │ Sayfalar her istekte çiziliyor (yerleşim `force-dynamic`) ve │
   │ okurun oturumu çerezde: durum artık sayfa çizilirken okunup   │
   │ düğmeye veriliyor, ilk görüntü doğru. Haber sayfasındaki     │
   │ "kaydedildi" bilgisi de aynı yoldan geliyor (isArticleSaved). │
   └────────────────────────────────────────────────────────────────┘

   ⚠ OKUNAMAZSA `null`: düğme eskisi gibi tarayıcıda soruyor.
   ⚠ `an` SUNUCUNUN ÇİZİM ANI: geri gelindiğinde tarayıcı önbellekteki
     eski sayfayı gösterir; düğme kendi son bilgisini (bu andan yeniyse)
     öne alıyor (TakipDugmesi).
   ══════════════════════════════════════════════════════════════ */

export async function takipIlkDurum(tur: TakipTuru, hedefId: string): Promise<TakipIlk | null> {
  if (!publicConfig().supabaseUrl) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(hedefId)) return null;
  try {
    const sb = await createAuthedClient();
    const { data, error } = await sb.rpc("takip_durumu", { p_tur: tur, p_hedef: hedefId });
    if (error || !data) return null;
    const j = data as { takip?: boolean; takipci?: number };
    return { takip: Boolean(j.takip), takipci: Number(j.takipci ?? 0), an: Date.now() };
  } catch {
    return null;
  }
}
