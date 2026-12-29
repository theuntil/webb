"use client";
import type { ReactNode } from "react";
import Icon, { type IconName } from "@/components/ui/Icon";

/**
 * Hesap panelinin Wise düzenindeki ortak parçaları (43):
 * başlıklı grup kartı, simgeli satır (etiket + değer + sağda eylem),
 * hap düğme ve anahtar. Ayarlar ve bildirim tercihleri bunlardan kurulur.
 */

export function AyarGrubu({
  id, baslik, aciklama, children, tehlike,
}: {
  id: string;
  baslik: string;
  aciklama?: string;
  children: ReactNode;
  tehlike?: boolean;
}) {
  return (
    <section className="kb-ayar-grup" aria-labelledby={id} data-tehlike={tehlike ? "1" : undefined}>
      <div className="kb-ayar-bas">
        <h2 id={id} className="kb-ayar-baslik">{baslik}</h2>
        {aciklama ? <p className="kb-ayar-aciklama">{aciklama}</p> : null}
      </div>
      <div className="kb-ayar-kart">{children}</div>
    </section>
  );
}

export function AyarSatiri({
  simge, etiket, deger, not, rozet, eylem, tehlike, kimlik,
}: {
  simge: IconName;
  etiket: string;
  deger?: ReactNode;
  not?: ReactNode;
  rozet?: { metin: string; tur: "iyi" | "uyari" } | null;
  eylem?: ReactNode;
  tehlike?: boolean;
  kimlik?: string;
}) {
  return (
    <div className="kb-ayar-satir" data-tehlike={tehlike ? "1" : undefined} id={kimlik}>
      <span className="kb-ayar-simge" aria-hidden><Icon name={simge} size={20} strokeWidth={1.7} /></span>
      <span className="kb-ayar-metin">
        <span className="kb-ayar-etiket">
          {etiket}
          {rozet ? (
            <span className="kb-ayar-rozet" data-tur={rozet.tur}>
              <Icon name={rozet.tur === "iyi" ? "verified" : "warn"} size={12} strokeWidth={2} />
              {rozet.metin}
            </span>
          ) : null}
        </span>
        {deger !== undefined && deger !== null ? <span className="kb-ayar-deger">{deger}</span> : null}
        {not ? <span className="kb-ayar-not">{not}</span> : null}
      </span>
      {eylem ? <span className="kb-ayar-eylem">{eylem}</span> : null}
    </div>
  );
}

export function AyarDugmesi({
  metin, tikla, tur, mesgul, devreDisi, simge,
}: {
  metin: string;
  tikla: () => void;
  tur?: "ana" | "tehlike";
  mesgul?: boolean;
  devreDisi?: boolean;
  simge?: IconName;
}) {
  return (
    <button
      type="button"
      className="kb-ayar-dugme"
      data-tur={tur}
      onClick={tikla}
      disabled={mesgul || devreDisi}
      aria-busy={mesgul || undefined}
    >
      {mesgul ? <span className="kb-akis-donen" aria-hidden /> : simge ? <Icon name={simge} size={16} strokeWidth={1.8} /> : null}
      {metin}
    </button>
  );
}

/** Wise anahtarı — role="switch"; etiket ekran okuyucu için (görünen ad satırda) */
export function AyarAnahtari({
  acik, degis, etiket, mesgul, devreDisi,
}: {
  acik: boolean;
  degis: (v: boolean) => void;
  etiket: string;
  mesgul?: boolean;
  devreDisi?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="kb-anahtar"
      aria-checked={acik}
      aria-label={etiket}
      aria-busy={mesgul || undefined}
      disabled={devreDisi || mesgul}
      onClick={() => degis(!acik)}
    >
      <span aria-hidden />
    </button>
  );
}
