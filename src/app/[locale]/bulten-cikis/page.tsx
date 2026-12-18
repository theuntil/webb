import type { Metadata } from "next";
import { assertLocale, href } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { createPublicClient } from "@/lib/supabase/server";
import BultenSonuc from "@/components/site/BultenSonuc";
import BultenKabuk from "@/components/site/BultenKabuk";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { robots: { index: false } };
}

/**
 * ABONELİKTEN ÇIKIŞ
 *
 * Her bültenin altındaki bağlantı. Tek tık, onay ekranı yok:
 * çıkmak isteyen birine ikinci bir engel koymak hem yasanın
 * istediği şeye aykırı hem de "spam" işaretlenmenin en hızlı
 * yolu.
 *
 * ⚠ ZATEN ÇIKMIŞSA DA BAŞARI GÖSTERİLİYOR. `unsubscribe_newsletter`
 *   ikinci çağrıda `false` dönüyor (güncellenecek satır yok) ama
 *   okurun gördüğü sonuç aynı: artık mail gelmiyor. Hata ekranı
 *   göstermek yanlış bilgi olurdu.
 */
export default async function BultenCikisPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ locale: raw }, q] = await Promise.all([params, searchParams]);
  const locale = assertLocale(raw);
  const dict = await getDictionary(locale);
  const t = dict.bulten;

  let ok = false;
  /*
   * ⚠ "ZATEN ÇIKMIŞTI" AYRI BİR DURUM.
   *   Eskiden iki hâl aynı ekrana düşüyordu: yeni çıkan da,
   *   aylar önce çıkmış olan da "Abonelikten çıktın" görüyordu.
   *   İkincisi için o cümle yanlış — hiçbir şey olmadı — ve o
   *   okurun aradığı şey genelde geri dönmek.
   */
  let zatenCikmisti = false;
  if (q.token) {
    const sb = createPublicClient();
    const { data } = await sb.rpc("unsubscribe_newsletter", { p_token: q.token });
    ok = data === true;

    if (!ok) {
      /* Jeton geçerli ama zaten çıkmışsa: sonuç yine "çıktın". */
      const { data: tercih } = await sb.rpc("newsletter_tercih_oku", { p_token: q.token });
      const t2 = tercih as { bulundu?: boolean; cikti?: boolean } | null;
      zatenCikmisti = Boolean(t2?.bulundu && t2?.cikti);
      ok = zatenCikmisti;
    }
  }

  /*
   * ⚠ "GERİ AL" YALNIZCA ÇIKIŞ GERÇEKTEN OLDUYSA GÖSTERİLİYOR.
   *   Jeton geçersizken de düğme çıksaydı, okur basar ve hiçbir
   *   şey olmazdı — hatayı iki kez yaşamış olurdu.
   */
  return (
    <BultenKabuk locale={locale}>
      <BultenSonuc
        ok={ok}
        zatenCikmisti={zatenCikmisti}
        baslik={zatenCikmisti ? t.cikmisBaslik : ok ? t.cikisBaslik : dict.common.error}
        metin={zatenCikmisti ? t.cikmisMetin : ok ? t.cikisMetin : t.cikisHata}
        eylemAdres={href(locale, "home")}
        eylemEtiket={dict.nav.home}
        geriToken={ok && q.token ? q.token : undefined}
        geriEtiket={zatenCikmisti ? t.tekrarAbone : t.geriAl}
        geriBasarili={zatenCikmisti ? t.tekrarAcildi : t.geriAlindi}
        geriHata={t.geriHata}
      />
    </BultenKabuk>
  );
}
