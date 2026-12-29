"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

/* ══════════════════════════════════════════════════════════════
   ÇEVİRİSİ OLMAYAN HABER — OKUR NOTU

   ┌─ ÇEVİRİYİ KUZEYBATI AI ÜRETİYOR ⚠️ ─────────────────────────┐
   │ Okur isteğiyle model çalışmıyor. Çeviri, önem eşiğini geçen │
   │ haberde yayından birkaç dakika sonra panelden geliyor; diğer│
   │ haberler özgün dilinde okunuyor. Bu bileşen yalnız çeviri   │
   │ YOKKEN sayfaya konuyor ve bunu okura söylüyor.               │
   └──────────────────────────────────────────────────────────────┘

   ┌─ SAYFA ÖNBELLEKTEN GELMİŞ OLABİLİR ⚠️ ──────────────────────┐
   │ Haber sayfası 5 dk önbellekli. Çeviri sayfa basıldıktan     │
   │ sonra geldiyse tek bir sorgu (`haber_ceviri_iste`, okur için │
   │ yalnız okuma) bunu görüyor ve sayfa tazeleniyor.             │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

export default function CeviriIsteyici({
  haberId, dil, yazi,
}: {
  haberId: string;
  dil: string;
  /** Okura gösterilecek not (özgün dilde okunuyor) */
  yazi: string;
}) {
  const router = useRouter();

  useEffect(() => {
    let iptal = false;
    void (async () => {
      const { data, error } = await supabaseBrowser().rpc("haber_ceviri_iste", {
        p_article_id: haberId, p_locale: dil,
      });
      if (iptal || error) return;
      if ((data as { durum?: string } | null)?.durum === "hazir") router.refresh();
    })();
    return () => { iptal = true; };
  }, [haberId, dil, router]);

  return (
    <p
      style={{
        margin: "0 0 16px", padding: "10px 13px", borderRadius: 16,
        background: "var(--s2)", fontSize: 13, color: "var(--mu)",
      }}
    >
      {yazi}
    </p>
  );
}
