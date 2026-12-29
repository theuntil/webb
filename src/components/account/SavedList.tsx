"use client";
import Empty from "@/components/account/Empty";
import KartCikarButonu from "@/components/account/KartCikarButonu";
import { pickImage } from "@/lib/media";
import { haberYolu, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import Link from "next/link";
import CocukKapak from "@/components/site/CocukKapak";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";

/* ══════════════════════════════════════════════════════════════
   KAYDEDİLENLER / BEĞENİLENLER LİSTESİ

   ⚠ İSTEMCİ BİLEŞENİ.
   Kart çıkarıldığında listeden anında kaybolması gerekiyor;
   sunucu bileşeninde durum tutulamaz.
   ══════════════════════════════════════════════════════════════ */

export type SavedRow = {
  id: string; slug: string; title: string;
  summary: string | null; category_slug?: string | null;
  cover?: unknown;
  /** `my_saved` / `my_likes` görünümleri `public_articles.*` taşıyor */
  cocuk_guvenli?: boolean | null;
};

export default function SavedList({
  items, locale, empty, tur,
}: {
  items: SavedRow[];
  locale: Locale;
  dict: Dictionary;
  empty: string;
  tur: "saved" | "likes";
}) {
  const liste = items;

  if (!liste.length) return <Empty text={empty} />;

  return (
    /*
      ⚠ HER KART AYRI DEĞİL, TEK KART İÇİNDE SATIRLAR.
      Önce her haber kendi çerçeveli kutusundaydı; aralarındaki
      10 px boşluk ve çift çerçeve listeyi parçalı gösteriyordu.
      Tasarımda tek beyaz kart var, satırlar saç teli bir çizgiyle
      ayrılıyor.
    */
    <div className="kb-acc-kart">
      {liste.map((a) => {
        const img = pickImage(a.cover as never, "thumb");
        return (
          <div key={a.id} className="kb-acc-satir">
            {/*
              ⚠ GÖRSEL YOKSA DA KUTU DURUYOR — başlıkların
              hizası bozulmasın (bkz. AccountArticles).
            */}
            <Link
              href={haberYolu(locale, a.slug, a.category_slug)}
              className="kb-acc-satir-kapak"
              tabIndex={-1}
              aria-hidden="true"
            >
              {/* 52: görselsiz haberde varsayılan haber görseli (Ayarlar › Marka) */}
              {img ? <img src={img} alt="" loading="lazy" /> : <VarsayilanGorsel />}
              {/* 44: çocuk modunda sitenin geri kalanıyla aynı örtü */}
              <CocukKapak guvenli={a.cocuk_guvenli} kucuk />
            </Link>

            <div className="kb-acc-satir-orta">
              {/*
                ⚠ BAŞLIK VE ÖZET TEK BAĞLANTIDA.
                Önce kartın TAMAMI bağlantıydı ve kayıt düğmesi
                onun içindeydi: düğmeye basınca habere gidiyordu.
                Şimdi bağlantı yalnızca metni kapsıyor.
              */}
              <Link
                href={haberYolu(locale, a.slug, a.category_slug)}
                style={{ color: "inherit", textDecoration: "none", minWidth: 0 }}
              >
                <h3 style={{
                  display: "-webkit-box", WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical", overflow: "hidden",
                }}>
                  {a.title}
                </h3>
              </Link>
              {a.summary && (
                <p style={{
                  margin: 0, fontSize: 14, lineHeight: 1.45, color: "var(--h-tx2)",
                  display: "-webkit-box", WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical", overflow: "hidden",
                }}>
                  {a.summary}
                </p>
              )}
            </div>

            {/*
              Kayıt/beğeni düğmesi.
              Kart listeden ÇIKMIYOR; sadece ikon değişiyor.
            */}
            <div className="kb-acc-eylemler">
              <KartCikarButonu articleId={a.id} tur={tur} />
            </div>
          </div>
        );
      })}
    </div>
  );
}


/**
 * Liste yükleme iskeleti.
 *
 * ⚠ GERÇEK KARTLA AYNI ÖLÇÜDE.
 * Farklı yükseklikte olsaydı veri gelince liste zıplar, okur
 * yerini kaybederdi.
 */
export function SavedIskelet({ adet = 6 }: { adet?: number }) {
  return (
    <ul className="kb-acc-iskelet" aria-hidden>
      {Array.from({ length: adet }).map((_, i) => (
        <li key={i}>
          <span className="kb-isk-gorsel" />
          <span className="kb-isk-metin">
            <span className="kb-isk-satir" style={{ height: 14 }} />
            <span className="kb-isk-satir" style={{ height: 14, width: "72%" }} />
            <span className="kb-isk-satir" style={{ height: 11, width: "38%" }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
