"use client";
/**
 * 51 · KONUMLAR DİZİNİ (okurun gönderdiği "Konumlar sayfası · Masaüstü 1440" tasarımı)
 *
 *   Ana sayfa / Konumlar  (gezinti yolu)
 *   [ ⌕ İl veya ülke ara                        ✕ ]   “ank” araması · 1 il · 0 ülke ve bölge
 *   ◉ Türkiye        → il kutuları (alfabetik; plaka YAZILMAZ, ama "34" yazınca İstanbul bulunur)
 *   ◉ Dünya          → kıtalara göre ülke kutuları, yuvarlak bayrakla (bayrağı olmayanda yerküre)
 *
 * Kutunun üstüne gelince yeşil zemin ve ok; telefonda iki sütun, ok yok.
 * Arama yalnız tarayıcıda (bütün liste sayfayla geliyor; sunucuya ek istek yok).
 */
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";

export interface DizinIl { ad: string; href: string; plaka: number | null }
export interface DizinUlke { ad: string; href: string; kod: string; bayrak: string | null }
export interface DizinKita { kod: string; ad: string; ulkeler: DizinUlke[] }
export interface DizinMetin {
  anaSayfa: string; baslik: string; ara: string; temizle: string; turkiye: string; dunya: string;
  /** “{q}” araması · {il} il · {ulke} ülke ve bölge */
  ozet: string;
  /** “{q}” ile eşleşen il bulunamadı. */
  ilYok: string;
  /** “{q}” ile eşleşen ülke ya da bölge bulunamadı. */
  ulkeYok: string;
}

/* Türkçe katlama: büyük/küçük ve aksan farkı aranmaz ("istanbul" = "İstanbul", "cekya" = "Çekya") */
const KATLA: Record<string, string> = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };
export function katla(s: string): string {
  return String(s || "").toLocaleLowerCase("tr")
    .replace(/[çğıöşüâîû]/g, (c) => KATLA[c] ?? c)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim();
}

/* Bilinen öteki adlar (yalnız aramada): "İngiltere" yazan Birleşik Krallık'ı bulsun */
const TAKMA: Record<string, string> = {
  GB: "İngiltere Britanya", US: "ABD Amerika", AE: "BAE Dubai", CZ: "Çek Cumhuriyeti",
  BY: "Beyaz Rusya", NL: "Felemenk", VA: "Vatikan Şehir Devleti", CY: "KKTC Kuzey Kıbrıs",
};

const Ok = () => (
  <svg className="kb-kx-ok" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const Kure = ({ boy }: { boy: number }) => (
  <svg aria-hidden="true" width={boy} height={boy} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" /><path d="M3 12h18" />
    <path d="M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9z" />
  </svg>
);
const yerlestir = (t: string, d: Record<string, string | number>) =>
  t.replace(/\{(\w+)\}/g, (_, k: string) => String(d[k] ?? ""));

export default function KonumDizini(props: {
  iller: DizinIl[]; kitalar: DizinKita[]; trBayrak: string | null; anaSayfaHref: string; metin: DizinMetin;
}) {
  const { iller, kitalar, trBayrak, anaSayfaHref, metin } = props;
  const [q, setQ] = useState("");
  const aranan = useDeferredValue(q);

  const dizin = useMemo(() => ({
    iller: iller.map((i) => ({ ...i, k: katla(i.ad), p: i.plaka == null ? "" : String(i.plaka).padStart(2, "0") })),
    kitalar: kitalar.map((g) => ({
      ...g, ulkeler: g.ulkeler.map((u) => ({ ...u, k: katla(`${u.ad} ${TAKMA[u.kod] ?? ""}`) })),
    })),
  }), [iller, kitalar]);

  const fq = katla(aranan);
  const sayi = /^\d+$/.test(fq);
  const ilSonuc = !fq ? dizin.iller : dizin.iller.filter((i) =>
    sayi ? (i.p !== "" && (Number(i.p) === Number(fq) || i.p.startsWith(fq))) : i.k.includes(fq));
  const gruplar = dizin.kitalar
    .map((g) => ({ ...g, ulkeler: !fq ? g.ulkeler : sayi ? [] : g.ulkeler.filter((u) => u.k.includes(fq)) }))
    .filter((g) => g.ulkeler.length > 0);
  const ulkeSayisi = gruplar.reduce((t, g) => t + g.ulkeler.length, 0);
  const tirnakli = `“${aranan.trim()}”`;
  const temizle = () => setQ("");

  return (
    <div className="kb-kx">
      <nav className="kb-kx-yol" aria-label={metin.baslik}>
        <Link href={anaSayfaHref}>{metin.anaSayfa}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{metin.baslik}</span>
      </nav>
      <h1 className="kb-kx-gizli">{metin.baslik}</h1>

      <div className="kb-kx-ara-alan">
        <div className="kb-kx-ara">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
          <label htmlFor="kb-kx-q" className="kb-kx-gizli">{metin.ara}</label>
          <input id="kb-kx-q" type="search" autoComplete="off" enterKeyHint="search" placeholder={metin.ara}
            value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape" && q) { e.preventDefault(); temizle(); } }} />
          {q ? (
            <button type="button" aria-label={metin.temizle} onClick={temizle}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          ) : null}
        </div>
        {aranan.trim() ? (
          <p role="status" className="kb-kx-ozet">
            {yerlestir(metin.ozet, { q: tirnakli, il: ilSonuc.length, ulke: ulkeSayisi })}
          </p>
        ) : null}
      </div>

      <section id="turkiye" className="kb-kx-bolum" aria-labelledby="kb-kx-tr">
        <div className="kb-kx-bas">
          {trBayrak
            ? <span className="kb-kx-ikon kb-kx-bayrak" aria-hidden="true" style={{ backgroundImage: `url(/assets/flags/${trBayrak}.svg)` }} />
            : <span className="kb-kx-ikon kb-kx-kure" aria-hidden="true"><Kure boy={28} /></span>}
          <h2 id="kb-kx-tr" className="kb-kx-h2">{metin.turkiye}</h2>
        </div>
        {ilSonuc.length === 0 ? (
          <div className="kb-kx-bos">
            <p>{yerlestir(metin.ilYok, { q: tirnakli })}</p>
            <button type="button" onClick={temizle}>{metin.temizle}</button>
          </div>
        ) : (
          <div className="kb-kx-izgara kb-kx-iller">
            {ilSonuc.map((i) => (
              <Link key={i.href} href={i.href} className="kb-kx-kutu">
                <span className="kb-kx-ad">{i.ad}</span><Ok />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section id="dunya" className="kb-kx-bolum kb-kx-dunya" aria-labelledby="kb-kx-w">
        <div className="kb-kx-bas">
          <span className="kb-kx-ikon kb-kx-kure kb-kx-yesil" aria-hidden="true"><Kure boy={28} /></span>
          <h2 id="kb-kx-w" className="kb-kx-h2">{metin.dunya}</h2>
        </div>
        {gruplar.length === 0 ? (
          <div className="kb-kx-bos">
            <p>{yerlestir(metin.ulkeYok, { q: tirnakli })}</p>
            <button type="button" onClick={temizle}>{metin.temizle}</button>
          </div>
        ) : gruplar.map((g) => (
          <div key={g.kod} className="kb-kx-grup">
            <div className="kb-kx-grup-bas">
              <h3>{g.ad}</h3>
              <span>{g.ulkeler.length}</span>
            </div>
            <div className="kb-kx-izgara kb-kx-ulkeler">
              {g.ulkeler.map((u) => (
                <Link key={u.href} href={u.href} className="kb-kx-kutu kb-kx-ulke">
                  {u.bayrak
                    ? <span className="kb-kx-bayrak kb-kx-kucuk" aria-hidden="true" style={{ backgroundImage: `url(/assets/flags/${u.bayrak}.svg)` }} />
                    : <span className="kb-kx-kure kb-kx-kucuk" aria-hidden="true"><Kure boy={18} /></span>}
                  <span className="kb-kx-ad">{u.ad}</span><Ok />
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
