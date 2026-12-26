import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Article } from "@/lib/types";
import KaydirmaliRay from "./KaydirmaliRay";
import OneCikanKart from "./OneCikanKart";

/**
 * 51: öne çıkanlar kartlarıyla yana kaydırılan sıra — "Öne çıkanlar", kategori sıraları (Spor, Magazin,
 * Politika, Asayiş…) ve şehir sıraları (Ankara, İstanbul…). Masaüstünde ekranda dört kart, telefonda
 * bir buçuk kart; fazlası kaydırılarak görülür.
 */
export default function HaberRayi({ articles, locale, dict, etiket }: {
  articles: Article[]; locale: Locale; dict: Dictionary; etiket?: string;
}) {
  if (!articles.length) return null;
  return (
    <KaydirmaliRay className="kb-haber-rayi" onceki={dict.common.onceki} sonraki={dict.common.sonraki} etiket={etiket}>
      {articles.map((a) => <OneCikanKart key={a.id} a={a} locale={locale} dict={dict} />)}
    </KaydirmaliRay>
  );
}
