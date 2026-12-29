"use client";
import { useSimdi } from "@/components/site/ZamanSaglayici";
import { dakika, kalanMetin, siradaki, type NamazMetinleri } from "@/components/home/NamazSerit";

/**
 * NAMAZ VAKİTLERİ — HİZMET SAYFASI GÖVDESİ (44)
 *
 * Üstte sıradaki vakit (adı, saati, kalan süre), altında altı vakit
 * eşit kutularda. Sıradaki vakit şeritteki kartla aynı hesapla
 * tarayıcıda bulunuyor (`siradaki`): sayfa önbellekli olduğundan
 * sunucunun bulduğu "sıradaki" birkaç dakika eski kalabiliyordu;
 * yatsıdan sonra yarının imsakı gösteriliyor. Saatler Türkiye saati.
 */
export default function NamazSayfasi({
  times, yarinImsak, yontem, dil, m,
}: {
  times: { key: string; time: string }[];
  yarinImsak: string | null;
  /** hesaplama yönteminin adı (kaynak satırı) */
  yontem: string;
  /** tarih biçimi için dil etiketi */
  dil: string;
  m: NamazMetinleri;
}) {
  const simdi = useSimdi();
  const s = siradaki(times, simdi, yarinImsak);
  const tarih = new Intl.DateTimeFormat(dil, { day: "numeric", month: "long", weekday: "long", timeZone: "Europe/Istanbul" }).format(simdi);
  const ad = (k: string) => m.etiketler[k] ?? k;

  return (
    <div className="kb-hz-dizi">
      {s ? (
        <section className="kb-hz-kart kb-namaz-ust" aria-live="polite">
          <div className="kb-namaz-ust-sol">
            <span className="kb-namaz-ust-etiket">{m.siradaki}{s.yarin ? ` · ${m.yarin}` : ""}</span>
            <strong className="kb-namaz-ust-ad">{ad(s.vakit.key)}</strong>
            <span className="kb-namaz-ust-kalan">{kalanMetin(s.kalanDk, m)}</span>
          </div>
          <strong className="kb-namaz-ust-saat">{s.vakit.time}</strong>
        </section>
      ) : null}

      <ul className="kb-namaz-izgara">
        {times.map((t) => {
          const sira = s !== null && !s.yarin && s.vakit.key === t.key;
          const gecti = s !== null && !sira && (s.yarin || dakika(t.time) < dakika(s.vakit.time));
          return (
            <li key={t.key} className="kb-namaz-vakit" data-sira={sira ? "" : undefined} data-gecti={gecti ? "" : undefined}>
              <span className="kb-namaz-vakit-ad">{ad(t.key)}</span>
              <strong className="kb-namaz-vakit-saat">{t.time}</strong>
            </li>
          );
        })}
      </ul>

      <p className="kb-hz-dipnot">{m.sehir} · {tarih} · {yontem}</p>
    </div>
  );
}
