"use client";
import { useState } from "react";
import { pickImage } from "@/lib/media";
import OnayPenceresi from "@/components/ui/OnayPenceresi";
import { supabaseBrowser } from "@/lib/supabase/client";
import { href, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import { formatDate } from "@/lib/format";
import Icon from "@/components/ui/Icon";
import Empty from "./Empty";
import Link from "next/link";
import CocukKapak from "@/components/site/CocukKapak";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";

interface Row {
  id: string;
  article_cover?: unknown; body: string; status: string; created_at: string;
  article_slug: string; article_title: string;
  /** 44: sayfada `cocuk_guvenlik` ile toplu ekleniyor (görünümde yok) */
  cocuk_guvenli?: boolean | null;
}

/**
 * YORUMLARIM
 *
 * Kullanıcı yalnızca KENDİ yorumunu silebilir; yetki kontrolü
 * `delete_own_comment` içinde, veritabanı tarafında yapılır.
 * Buradaki filtre sadece arayüzü sadeleştirir.
 *
 * Silinen yorum listeden kaybolur ama veritabanında kalır:
 * 5651 sayılı kanun IP ve zaman kaydının saklanmasını istiyor.
 */
export default function AccountComments({
  items, locale, dict,
}: {
  items: Row[];
  locale: Locale;
  dict: Dictionary;
}) {
  const [list, setList] = useState(items);
  const [busy, setBusy] = useState<string | null>(null);

  /*
   * Silinmesi onaylanacak yorumun kimliği.
   * null ise pencere kapalı.
   */
  const [silinecek, setSilinecek] = useState<string | null>(null);
  /* 44: silinen satır yumuşakça çıkar, sonra listeden düşer */
  const [cikan, setCikan] = useState<string | null>(null);

  async function remove(id: string) {
    setBusy(id);
    const sb = supabaseBrowser();
    const { error } = await sb.rpc("delete_own_comment", { p_comment_id: id });
    setBusy(null);
    if (error) return;
    setCikan(id);
    window.setTimeout(() => {
      setList((prev) => prev.filter((c) => c.id !== id));
      setCikan((x) => (x === id ? null : x));
    }, 240);
  }

  if (!list.length) return <Empty text={dict.auth.noComments} />;

  const badge = (s: string) =>
    s === "approved" ? { text: dict.auth.published, color: "#30D158" }
    : s === "rejected" ? { text: dict.auth.rejected, color: "var(--dn)" }
    : { text: dict.auth.pendingReview, color: "#FF9F0A" };

  return (
    <>
      <OnayPenceresi
        acik={silinecek !== null}
        baslik={dict.stats.deleteComment}
        aciklama={dict.stats.deleteCommentConfirm}
        onayYazi={dict.common.delete}
        onIptal={() => setSilinecek(null)}
        onOnay={() => {
          const id = silinecek;
          setSilinecek(null);
          if (id) void remove(id);
        }}
      />
    {/*
      ⚠ TEK KART İÇİNDE SATIRLAR.
      Önce her yorum kendi çerçeveli kutusundaydı; tasarımda
      beyaz tek kart ve saç teli ayraçlar var.
    */}
    <div className="kb-acc-kart">
      {list.map((c) => {
        const b = badge(c.status);
        const img = pickImage(c.article_cover as never, "thumb");
        return (
          /* 44: satır ortalı — silme düğmesi dikeyde ortada (önceden üstte kalıyordu) */
          <div key={c.id} className="kb-acc-satir" data-cikiyor={cikan === c.id ? "" : undefined}>
            {/* ⚠ Görsel yoksa da kutu duruyor — hizalar bozulmasın */}
            <span className="kb-acc-satir-kapak">
              {/* 52: görselsiz haberde varsayılan haber görseli (Ayarlar › Marka) */}
              {img ? <img src={img} alt="" loading="lazy" /> : <VarsayilanGorsel />}
              <CocukKapak guvenli={c.cocuk_guvenli} kucuk />
            </span>

            <div className="kb-acc-satir-orta">
              <div className="kb-acc-kunye">
                <span className="kb-acc-rozet" data-durum={
                  c.status === "approved" ? "published"
                  : c.status === "rejected" ? "rejected" : "pending_review"
                }>
                  {b.text}
                </span>
                <span style={{ color: "var(--h-tx3)" }}>·</span>
                <span>{formatDate(c.created_at, locale)}</span>
              </div>

              <p style={{
                margin: 0, fontSize: 15, lineHeight: 1.5,
                overflowWrap: "anywhere", color: "var(--h-tx)",
              }}>
                {c.body}
              </p>

              <Link
                href={href(locale, "news", c.article_slug)}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 4,
                  fontSize: 13, fontWeight: 600, color: "var(--h-tx2)",
                  textDecoration: "none", minWidth: 0,
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {c.article_title}
                </span>
                <Icon name="chevronRight" size={14} />
              </Link>
            </div>

            <div className="kb-acc-eylemler">
              <button
                type="button"
                onClick={() => setSilinecek(c.id)}
                disabled={busy === c.id}
                className="kb-acc-yuvarlak"
                data-tehlike
                /*
                 * ⚠ ÖNCE `profile.commentDeleted` ("Yorum silindi")
                 *   YAZIYORDU. O, silme sonrası bildirim metni;
                 *   düğmenin kendisi "Yorumu sil" olmalı.
                 */
                title={dict.stats.deleteComment}
                aria-label={dict.stats.deleteComment}
                style={{ opacity: busy === c.id ? 0.4 : 1 }}
              >
                <Icon name="trash" size={17} strokeWidth={1.9} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
    </>
  );
}
