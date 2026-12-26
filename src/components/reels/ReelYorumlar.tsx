"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { assetUrl } from "@/lib/media";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import { kuralIletisi } from "@/lib/yorum-kural";

/* ══════════════════════════════════════════════════════════════
   REELS YORUMLARI

   Masaüstü: sağ sütun · Mobil: alttan açılan sayfa

   ⚠ YORUMLAR İSTEMCİDE ÇEKİLİYOR.
   Akış sunucuda önbelleklenebiliyor; yorumlar sürekli
   değiştiği için oraya karıştırılmıyor.

   ⚠ KART GÖRÜNENE KADAR ÇEKİLMİYOR.
   Sekiz kartın yorumları peşinen çekilseydi ilk açılış
   sekiz gereksiz sorgu demekti.
   ══════════════════════════════════════════════════════════════ */

/*
 * ┌─ ALAN ADLARI GÖRÜNÜMLE UYUŞMUYORDU ⚠️ ────────────────────┐
 * │ Burada `display_name`, `username`, `avatar_key`           │
 * │ isteniyordu ama `public_comments` görünümünde bu adlar    │
 * │ yok — görünüm profili `left join` ile bağlayıp alanları   │
 * │ `author_` önekiyle sunuyor:                                │
 * │                                                              │
 * │   42703 — column public_comments.display_name              │
 * │           does not exist                                     │
 * │                                                              │
 * │ Sonuç: sorgu 400 dönüyor, `data` null kalıyor ve liste    │
 * │ hep BOŞ çiziliyordu. Yorum sayacı da `onSayi(0)` ile      │
 * │ sıfırlanıyordu. Hata hiçbir yerde yakalanmadığı için      │
 * │ "reels'te kimse yorum yapmamış" gibi görünüyordu.          │
 * │                                                              │
 * │ Adlar görünümün gerçek sütunlarına çekildi. Bu alanlar    │
 * │ aşağıda iyimser eklemede de kullanılıyor; orada da aynı   │
 * │ adlar yazılıyor ki tek bir biçim olsun.                    │
 * └──────────────────────────────────────────────────────────────┘
 */
interface Yorum {
  id: string;
  body: string;
  created_at: string;
  user_id: string | null;
  author_name: string | null;
  author_username: string | null;
  author_avatar: string | null;
  /** Kendi gönderdiği, henüz onaylanmamış yorum */
  bekliyor?: boolean;
}

export default function ReelYorumlar({
  articleId, acik, onKapat, mobil, locale, dict, girisli, girisIste, onSayi,
  yorumAcik = true,
}: {
  articleId: string;
  /** Haber yoruma açık mı (yama 276 · bölüm 13): kapalıysa yazma satırı yok */
  yorumAcik?: boolean;
  acik: boolean;
  onKapat: () => void;
  mobil: boolean;
  locale: Locale;
  dict: Dictionary;
  girisli: boolean;
  girisIste: () => void;
  onSayi: (n: number) => void;
}) {
  const sb = supabaseBrowser();
  const [liste, setListe] = useState<Yorum[]>([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [cekildi, setCekildi] = useState(false);
  const [metin, setMetin] = useState("");
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  /* Gönderirken "kapalı" dönerse (haber o arada kapatıldı) satır da kapanır */
  const [kapandi, setKapandi] = useState(false);
  const yazilabilir = yorumAcik && !kapandi;
  const alan = useRef<HTMLTextAreaElement>(null);

  const yukle = useCallback(async () => {
    if (cekildi || yukleniyor) return;
    setYukleniyor(true);

    const { data } = await sb
      .from("public_comments")
      .select("id, body, created_at, user_id, "
            + "author_name, author_username, author_avatar")
      .eq("article_id", articleId)
      .order("created_at", { ascending: false })
      .limit(50);

    setYukleniyor(false);
    setCekildi(true);
    const satirlar = (data ?? []) as Yorum[];
    setListe(satirlar);
    onSayi(satirlar.length);
  }, [sb, articleId, cekildi, yukleniyor, onSayi]);

  useEffect(() => { if (acik) void yukle(); }, [acik, yukle]);

  /* Mobilde açıkken arka plan kaymasın */
  useEffect(() => {
    if (!mobil || !acik) return;
    const eski = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onKapat(); };
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = eski;
      window.removeEventListener("keydown", esc);
    };
  }, [mobil, acik, onKapat]);

  async function gonder() {
    if (!girisli) { girisIste(); return; }
    const govde = metin.trim();
    if (govde.length < 2) { setHata(dict.comments.tooShort); return; }

    setGonderiliyor(true);
    setHata(null);

    /*
     * ⚠ SUNUCU UCUNDAN (yama 276): `post_comment` doğrudan çağrılınca
     *   IP izi gitmiyordu ve yasaklı adres Reels'ten yorum yazabiliyordu.
     *   Haber sayfasıyla aynı uç (`/api/yorum`) — iz sunucuda çıkıyor.
     */
    const yanit = await fetch("/api/yorum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId, body: govde, parentId: null }),
    }).catch(() => null);
    const sonuc = (await yanit?.json().catch(() => ({}))) as { error?: string } | undefined;

    setGonderiliyor(false);
    if (!yanit || !yanit.ok) {
      const msg = sonuc?.error ?? "";
      if (/kapal/i.test(msg)) setKapandi(true);
      setHata(
        /* 30i: yorum güvenliği kuralı */
        kuralIletisi(msg, dict.comments)
        ?? (msg === "ip_engelli" ? dict.comments.blocked
        : /kapal/i.test(msg) ? dict.comments.closed
        : /sınır|sinir|sık|rate/i.test(msg) ? dict.comments.tooOften
        : /kısa/i.test(msg) ? dict.comments.tooShort
        : dict.comments.sendFailed),
      );
      return;
    }

    setMetin("");

    /*
     * ⚠ KENDİ YORUMU LİSTEYE EKLENİYOR.
     *
     * Yorum onaydan geçiyor ve başkalarına görünmüyor — ama
     * yazan kişiye görünmeli. Eklenmediğinde kullanıcı
     * "gitmedi" sanıp aynı yorumu tekrar tekrar gönderiyordu.
     *
     * Haber sayfasındaki davranışın aynısı: satır "onay
     * bekliyor" etiketiyle listede duruyor.
     */
    const { data: u } = await sb.auth.getUser();
    let ad: string | null = null;
    let kullanici: string | null = null;
    let avatar: string | null = null;

    if (u.user) {
      const { data: prof } = await sb
        .from("profiles")
        .select("display_name, username, avatar_key")
        .eq("id", u.user.id)
        .maybeSingle();
      const o = prof as {
        display_name?: string | null;
        username?: string | null;
        avatar_key?: string | null;
      } | null;
      ad = o?.display_name ?? null;
      kullanici = o?.username ?? null;
      avatar = o?.avatar_key ?? null;
    }

    setListe((p) => [{
      id: `bekleyen-${Date.now()}`,
      body: govde,
      created_at: new Date().toISOString(),
      user_id: u.user?.id ?? null,
      /* `profiles` sütun adları — görünümün adlarına çevriliyor */
      author_name: ad,
      author_username: kullanici,
      author_avatar: avatar,
      bekliyor: true,
    }, ...p]);
    onSayi(liste.length + 1);
  }

  const zaman = (t: string) => {
    const fark = Date.now() - new Date(t).getTime();
    const dk = Math.floor(fark / 60000);
    if (dk < 1) return dict.common.justNow;
    if (dk < 60) return dict.common.minutesShort.replace("{n}", String(dk));
    const sa = Math.floor(dk / 60);
    if (sa < 24) return dict.common.hoursShort.replace("{n}", String(sa));
    return new Date(t).toLocaleDateString(locale, { day: "numeric", month: "short" });
  };

  const govde = (
    <>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: mobil ? "16px 18px 12px" : "22px 20px 14px",
        borderBottom: `1px solid ${mobil ? "rgba(255,255,255,.12)" : "var(--bd)"}`,
        fontSize: 14, fontWeight: 700,
        color: mobil ? "#fff" : "var(--tx)",
        flexShrink: 0,
      }}>
        <span>{dict.comments.title}{liste.length ? ` · ${liste.length}` : ""}</span>
        <button
          type="button"
          onClick={onKapat}
          aria-label={dict.common.close}
          style={{
            background: "none", border: "none", cursor: "pointer",
            color: "inherit", opacity: .6, padding: 4, lineHeight: 0,
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div style={{
        flex: 1, overflowY: "auto",
        padding: mobil ? "14px 18px" : "16px 20px",
      }}>
        {yukleniyor && (
          <p style={{
            fontSize: 13, textAlign: "center", paddingBlock: 24,
            color: mobil ? "rgba(255,255,255,.5)" : "var(--mu)",
          }}>…</p>
        )}

        {!yukleniyor && !liste.length && (
          <p style={{
            fontSize: 13.5, textAlign: "center", paddingBlock: 30,
            color: mobil ? "rgba(255,255,255,.5)" : "var(--mu)",
          }}>
            {dict.comments.beFirst}
          </p>
        )}

        {liste.map((y) => (
          <div key={y.id} style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            <span style={{
              width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
              background: mobil ? "rgba(255,255,255,.15)" : "var(--s2)",
              display: "grid", placeItems: "center", overflow: "hidden",
              fontSize: 12.5, fontWeight: 700,
              color: mobil ? "#fff" : "var(--tx)",
            }}>
              {y.author_avatar
                ? (
                  <img src={assetUrl(y.author_avatar) ?? ""} alt=""
                    style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                )
                : (y.author_name ?? y.author_username ?? "?").slice(0, 1).toUpperCase()}
            </span>

            <div style={{ minWidth: 0, flex: 1 }}>
              <span style={{
                fontSize: 13, fontWeight: 700,
                color: mobil ? "#fff" : "var(--tx)",
                marginInlineEnd: 7,
              }}>
                {y.author_name ?? y.author_username ?? "Okur"}
              </span>
              <span style={{
                fontSize: 13.5, lineHeight: 1.5,
                color: mobil ? "rgba(255,255,255,.86)" : "var(--tx)",
                overflowWrap: "anywhere",
              }}>
                {y.body}
              </span>
              <div style={{
                fontSize: 11.5, marginTop: 3,
                display: "flex", alignItems: "center", gap: 7,
                color: mobil ? "rgba(255,255,255,.45)" : "var(--mu)",
              }}>
                {zaman(y.created_at)}
                {y.bekliyor && (
                  <span
                    title={dict.comments.pendingHint}
                    style={{
                      fontSize: 10.5, fontWeight: 700,
                      padding: "2px 7px", borderRadius: 999,
                      background: "rgba(255,159,10,.18)", color: "#FF9F0A",
                    }}
                  >
                    {dict.auth.pendingReview}
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{
        padding: mobil
          ? "12px 16px calc(14px + env(safe-area-inset-bottom))"
          : "14px 18px 18px",
        borderTop: `1px solid ${mobil ? "rgba(255,255,255,.12)" : "var(--bd)"}`,
        flexShrink: 0,
      }}>
        {hata && (
          <p style={{
            fontSize: 12.5, marginBottom: 8,
            color: hata.includes("onaya") ? "#16a34a" : "#e5484d",
          }}>
            {hata}
          </p>
        )}
        {!yazilabilir ? (
          <p data-yorum-kapali style={{
            margin: 0, fontSize: 13.5, fontWeight: 600,
            color: mobil ? "rgba(255,255,255,.7)" : "var(--mu)",
          }}>
            {dict.comments.closed}
          </p>
        ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea
            ref={alan}
            value={metin}
            onChange={(e) => { setMetin(e.target.value); setHata(null); }}
            onFocus={() => { if (!girisli) { alan.current?.blur(); girisIste(); } }}
            placeholder={dict.comments.placeholder}
            rows={1}
            maxLength={800}
            style={{
              flex: 1, resize: "none", borderRadius: 16,
              border: `1px solid ${mobil ? "rgba(255,255,255,.18)" : "var(--bd)"}`,
              background: mobil ? "rgba(255,255,255,.08)" : "var(--s2)",
              color: mobil ? "#fff" : "var(--tx)",
              padding: "11px 13px", fontSize: 14, lineHeight: 1.4,
              outline: "none", fontFamily: "inherit",
              maxHeight: 96, boxSizing: "border-box",
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void gonder(); }
            }}
          />
          <button
            type="button"
            onClick={() => void gonder()}
            disabled={gonderiliyor || metin.trim().length < 2}
            style={{
              padding: "11px 17px", borderRadius: 16, border: "none",
              background: metin.trim().length < 2
                ? (mobil ? "rgba(255,255,255,.12)" : "var(--s2)")
                : "var(--ac)",
              color: metin.trim().length < 2
                ? (mobil ? "rgba(255,255,255,.4)" : "var(--mu)")
                : "var(--ac-fg)",
              fontSize: 13.5, fontWeight: 700,
              cursor: metin.trim().length < 2 ? "default" : "pointer",
              flexShrink: 0,
            }}
          >
            {gonderiliyor ? "…" : dict.comments.submit}
          </button>
        </div>
        )}
      </div>
    </>
  );

  /* ---- mobil: alttan açılan sayfa ---- */
  if (mobil) {
    return (
      <>
        <div
          onClick={onKapat}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,.5)",
            opacity: acik ? 1 : 0,
            pointerEvents: acik ? "auto" : "none",
            transition: "opacity .25s ease", zIndex: 60,
          }}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-hidden={!acik}
          style={{
            position: "fixed", insetInline: 0, bottom: 0,
            height: "72dvh", zIndex: 61,
            background: "#16181a",
            /* 50: sitenin pencereleriyle aynı köşe ve tutamaç (ui/Tabaka); reels karanlık kalıyor */
            borderRadius: "32px 32px 0 0",
            display: "flex", flexDirection: "column",
            transform: acik ? "translateY(0)" : "translateY(100%)",
            transition: "transform .32s cubic-bezier(.32,.72,0,1)",
          }}
        >
          <div style={{
            width: 40, height: 5, borderRadius: 99, flexShrink: 0,
            background: "rgba(255,255,255,.25)", margin: "10px auto 2px",
          }} />
          {govde}
        </div>
      </>
    );
  }

  /* ---- masaüstü: sağ sütun ---- */
  return (
    <aside style={{
      display: "flex", flexDirection: "column",
      height: "100%", overflow: "hidden",
      borderInlineStart: "1px solid var(--bd)",
      background: "var(--s1)",
    }}>
      {govde}
    </aside>
  );
}
