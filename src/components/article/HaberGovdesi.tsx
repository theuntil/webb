/**
 * HABER GÖVDESİ (58) — `articles.body` blokları: biçimli paragraf (kalın, italik, bağlantı), büyük ve küçük ara başlık,
 * alıntı, liste, metin içi görsel, haber kartı, ayırıcı.
 *
 * ⚠ `data-tts-blok` SIRASI `plainText` İLE AYNI: paragraf, başlık, alıntı ve her liste maddesi birer okunan öğe;
 *   görsel, kart ve ayırıcı okunmaz. Sesli anlatım kelimeleri bu öğelerin içinde sarmalar (biçim korunur).
 * ⚠ Bağlantı ve görsel anahtarı burada da denetlenir (sunucu kayıtta denetliyor; eski ya da elle yazılmış veri
 *   için ikinci kapı): güvensiz bağlantı düz metin kalır, desene uymayan görsel çizilmez.
 */
import React from "react";
import Link from "next/link";
import type { Dictionary } from "@/i18n/get-dictionary";
import { haberYolu, type Locale } from "@/i18n/config";
import type { Article } from "@/lib/types";
import { pickImage } from "@/lib/media";
import { relativeTime } from "@/lib/format";
import {
  baglantiGuvenli, disBaglanti, gorselAnahtariGecerli, type GovdeBlok, type Parca,
} from "@/lib/haber-govde";
import CocukKapak from "@/components/site/CocukKapak";
import VarsayilanGorsel from "@/components/site/VarsayilanGorsel";

function satirlar(t: string): React.ReactNode {
  const l = t.split("\n");
  if (l.length === 1) return t;
  /* satır sonu: "\n" metin düğümü + <br> (metnin okunan hâli sesli anlatımın düz metniyle aynı kalır) */
  return l.map((s, i) => (
    <React.Fragment key={i}>
      {i > 0 ? <>{"\n"}<br /></> : null}
      {s}
    </React.Fragment>
  ));
}

function SatirIci({ metin, runs, site }: { metin: string; runs?: Parca[]; site: string | null }) {
  if (!runs || runs.length === 0) return <>{metin}</>;
  return (
    <>
      {runs.map((p, i) => {
        let el: React.ReactNode = satirlar(p.t);
        if (p.i) el = <em>{el}</em>;
        if (p.b) el = <strong>{el}</strong>;
        if (p.a && baglantiGuvenli(p.a)) {
          el = disBaglanti(p.a, site)
            ? <a href={p.a} target="_blank" rel="noopener noreferrer">{el}</a>
            : <a href={p.a}>{el}</a>;
        }
        return <React.Fragment key={i}>{el}</React.Fragment>;
      })}
    </>
  );
}

function HaberKarti({ a, locale, dict }: { a: Article; locale: Locale; dict: Dictionary }) {
  const kapak = pickImage(a.cover, "thumb", a.cover_url);
  const zaman = relativeTime(a.published_at, locale);
  return (
    <aside className="kb-govde-haber" aria-label={dict.article.related}>
      <Link href={haberYolu(locale, a.slug, a.category_slug)} className="kb-govde-kart">
        <span className="kb-govde-kart-gorsel">
          {kapak ? <img src={kapak} alt="" loading="lazy" decoding="async" /> : <VarsayilanGorsel />}
          <CocukKapak guvenli={a.cocuk_guvenli} kucuk />
        </span>
        <span className="kb-govde-kart-metin">
          <span className="kb-govde-kart-ust">
            {a.category_name ? <span className="kb-govde-kart-etiket">{a.category_name}</span> : null}
            {zaman ? <time dateTime={a.published_at}>{zaman}</time> : null}
          </span>
          <span className="kb-govde-kart-baslik">{a.title}</span>
        </span>
        <span className="kb-govde-kart-ok" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </span>
      </Link>
    </aside>
  );
}

export default function HaberGovdesi({
  bloklar, kartlar, cdn, site, locale, dict, oneri,
}: {
  bloklar: GovdeBlok[];
  /** metindeki haber kartları (yalnız yayındakiler; bulunmayan çizilmez) */
  kartlar: Article[];
  cdn: string;
  site: string | null;
  locale: Locale;
  dict: Dictionary;
  /** metnin ortasına (en az 6 blokta, ortadan sonraki ilk paragrafın ardına) konacak öneri */
  oneri?: React.ReactNode;
}) {
  const kart = new Map(kartlar.map((a) => [a.id, a]));
  const kok = cdn.replace(/\/+$/, "");
  const yarim = Math.floor(bloklar.length / 2);
  const oneriYeri = oneri && bloklar.length >= 6 ? bloklar.findIndex((b, i) => i >= yarim && b.type === "paragraph") : -1;
  return (
    <>
      {bloklar.map((b, i) => {
        let el: React.ReactNode = null;
        switch (b.type) {
          case "paragraph":
            el = <p data-tts-blok style={{ overflowWrap: "anywhere" }}><SatirIci metin={b.text} runs={b.runs} site={site} /></p>;
            break;
          case "heading":
            el = b.level === 3
              ? <h3 data-tts-blok className="kb-govde-h3">{b.text}</h3>
              : <h2 data-tts-blok className="kb-govde-h2">{b.text}</h2>;
            break;
          case "quote":
            el = <blockquote className="kb-govde-alinti"><p data-tts-blok><SatirIci metin={b.text} runs={b.runs} site={site} /></p></blockquote>;
            break;
          case "list": {
            const ogeler = b.items.map((x, j) => (
              <li key={j} data-tts-blok><SatirIci metin={x.text} runs={x.runs} site={site} /></li>
            ));
            el = b.ordered ? <ol className="kb-govde-liste">{ogeler}</ol> : <ul className="kb-govde-liste">{ogeler}</ul>;
            break;
          }
          case "image": {
            if (!kok || !gorselAnahtariGecerli(b.key)) break;
            const buyuk = `${kok}/${b.key}`;
            const kucuk = gorselAnahtariGecerli(b.kucuk) ? `${kok}/${b.kucuk}` : null;
            el = (
              <figure className="kb-govde-gorsel">
                <img src={buyuk} srcSet={kucuk && b.w ? `${kucuk} 960w, ${buyuk} ${b.w}w` : undefined}
                  sizes={kucuk ? "(max-width: 800px) 100vw, 760px" : undefined}
                  width={b.w} height={b.h} alt={b.alt ?? b.caption ?? ""} loading="lazy" decoding="async" />
                {b.caption ? <figcaption>{b.caption}</figcaption> : null}
              </figure>
            );
            break;
          }
          case "article": {
            const a = kart.get(b.id);
            if (a) el = <HaberKarti a={a} locale={locale} dict={dict} />;
            break;
          }
          case "divider":
            el = <hr className="kb-govde-ayirici" />;
            break;
        }
        if (!el) return null;
        return (
          <React.Fragment key={i}>
            {el}
            {i === oneriYeri ? oneri : null}
          </React.Fragment>
        );
      })}
    </>
  );
}
