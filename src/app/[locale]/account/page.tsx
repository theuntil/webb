import type { Metadata } from "next";
import SavedList from "@/components/account/SavedList";
import SonucToast from "@/components/account/SonucToast";
import { redirect } from "next/navigation";
import { assertLocale, href, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { createAuthedClient } from "@/lib/supabase/server";
import { hesapVerisi } from "@/lib/hesap";
import HesapKabugu, { hesapSekmeleri } from "@/components/account/HesapKabugu";
import Icon from "@/components/ui/Icon";
import AccountComments from "@/components/account/AccountComments";
import ProfileSection from "@/components/account/ProfileSection";
import { SekmeBag } from "@/components/account/HesapGecis";
import AccountProfile from "@/components/account/AccountProfile";
import BildirimSayfasi from "@/components/bildirim/BildirimSayfasi";
import TakipSayfasi from "@/components/bildirim/TakipSayfasi";
import { getCityOptions, getCocukGuvenlik } from "@/lib/queries";
import { getSiteSettings } from "@/lib/settings";
import { cerezKimlikleri } from "@/lib/hesap-ayar";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(assertLocale(locale));
  return { title: dict.nav.account, robots: { index: false } };
}

type Tab = "profile" | "saved" | "likes" | "comments" | "settings" | "bildirimler" | "takip";

export default async function AccountPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ locale: raw }, q] = await Promise.all([params, searchParams]);
  const locale = assertLocale(raw) as Locale;

  const sb = await createAuthedClient();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) redirect(href(locale, "login"));

  const dict = await getDictionary(locale);

  /**
   * HATA YUTULMUYOR.
   *
   * Eskiden `const { data: profile }` yazılıp `error` göz ardı
   * ediliyordu. `my_profile` görünümü yetki hatası verdiğinde
   * profil `null` oluyor ve sayfa sessizce BOŞ görünüyordu —
   * kullanıcının yaşadığı sorun buydu.
   *
   * Artık hata varsa ekranda yazıyor.
   */
  /*
   * ⚠ PROFİL VE SAYAÇLAR ORTAK KAYNAKTAN.
   * Panel kabuğu da aynı veriyi istiyor; `hesapVerisi()`
   * `cache()` ile sarılı olduğu için veritabanına tek kez
   * gidiliyor.
   */
  const [{ profile, hata: profileError, sayac }, cityOptions, siteAyar] =
    await Promise.all([hesapVerisi(), getCityOptions(), getSiteSettings()]);
  /* 43: "Çerez tercihleri" satırı yalnız çerez bandı varsa (GA ya da Meta Pixel kimliği tanımlı) */
  const cerez = cerezKimlikleri(siteAyar.analytics_id, siteAyar.meta_pixel_id);

  if (profileError || !profile) {
    return (
      <div style={{ padding: "40px var(--gut)", maxWidth: 520, marginInline: "auto" }}>
        <div style={{
          background: "var(--s1)", border: "1px solid rgba(229,72,77,.35)",
          borderRadius: 20, padding: 22,
        }}>
          <h1 style={{ fontSize: 18, fontWeight: 800, color: "#E5484D", marginBottom: 10 }}>
            {dict.panel.profileLoadError}
          </h1>
          <p style={{ fontSize: 14, color: "var(--mu)", lineHeight: 1.6 }}>
            {profileError ?? dict.panel.profileMissing}
          </p>
        </div>
      </div>
    );
  }

  // Eksik bilgi varsa önce tamamlansın (53: kullanıcı adı da — giriş dönüşüyle aynı kural)
  if (!profile.onboarded_at || !profile.username) redirect(href(locale, "complete-profile"));

  /*
   * ⚠ AVATAR VE "kullanıcı adı değiştirilebilir mi" HESABI
   *   BURADAN KALKTI. İkisi de artık onları kullanan yerde:
   *   avatar panel kabuğunda, 30 günlük kilit `AccountProfile`
   *   içinde. Burada durdukları sürece iki yerde hesaplanıyor
   *   ve biri değişince diğeri unutuluyordu.
   */
  /* 36: sitede yalnız okur paneli; yazarlık panelde (eski ?tab=articles/new yer imleri profile açılır) */

  const tab: Tab =
    q.tab === "profile" ? "profile"
    : q.tab === "likes" ? "likes"
    : q.tab === "comments" ? "comments"
    : q.tab === "settings" ? "settings"
    /* 30e: kişisel bildirimler ve takip */
    : q.tab === "bildirimler" ? "bildirimler"
    : q.tab === "takip" ? "takip"
    : q.tab === "saved" ? "saved"
    /*
     * ⚠ VARSAYILAN "PROFİL", "KAYDETTİKLERİM" DEĞİL.
     * Hesabına giren biri önce kendi bilgilerini görmek
     * istiyor; kaydettikleri ikinci sırada.
     */
    : "profile";

  const [savedRes, likesRes, commentsRes] = await Promise.all([
    tab === "saved"
      ? sb.from("my_saved").select("*").order("saved_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
    tab === "likes"
      ? sb.from("my_likes").select("*").order("liked_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
    tab === "comments"
      ? sb.from("my_comments").select("*").order("created_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
  ]);

  /* Profil sekmesinde gösterilecek kaydedilenler */
  const profilKayit = tab === "profile"
    ? await sb.from("my_saved").select("*")
        .order("saved_at", { ascending: false }).limit(6)
    : { data: [] };

  /**
   * KAPAK GÖRSELLERİ
   *
   * `my_saved` / `my_likes` yalnızca `cover_media_id` taşıyor,
   * medya satırını değil. Kartlarda görsel gösterebilmek için
   * kapaklar TEK sorguda toplu çekiliyor — haber başına ayrı
   * sorgu atmak 50 gidiş-dönüş demekti.
   */
  const listRows = [
    ...((savedRes.data ?? []) as SavedRow[]),
    ...((likesRes.data ?? []) as SavedRow[]),
    /* Profildeki kayıtlar da dahil (yoksa kartlar görselsiz kalıyordu) */
    ...((profilKayit.data ?? []) as SavedRow[]),
  ];
  const coverIds = listRows
    .map((r) => r.cover_media_id)
    .filter((x): x is string => Boolean(x));

  const coverMap = new Map<string, MediaLite>();
  if (coverIds.length) {
    /*
     * ⚠ İKİ KAYNAKTAN OKUNUYOR.
     *
     * `public_media` yalnızca YAYINDAKİ haberlerin medyasını
     * veriyor (`a.status = 'published'`). Doğru bir kural ama
     * yazarın onay bekleyen haberinin kapağı hiç gelmiyordu.
     *
     * `my_media` yazarın kendi haberlerini durum farketmeksizin
     * açıyor. İkisi birleştiriliyor: okur için değişen bir şey
     * yok, yazar kendi kapağını görüyor.
     */
    const [genel, benim] = await Promise.all([
      sb.from("public_media")
        .select("id, type, storage_key, poster_key, variants, width, height")
        .in("id", coverIds),
      sb.from("my_media")
        .select("id, type, storage_key, poster_key, variants, width, height")
        .in("id", coverIds),
    ]);

    for (const m of (genel.data ?? []) as MediaLite[]) coverMap.set(m.id, m);
    for (const m of (benim.data ?? []) as MediaLite[]) coverMap.set(m.id, m);
  }

  /*
   * 44: YORUM SATIRLARINDAKİ HABER KAPAKLARI DA ÇOCUK MODUNA UYUYOR.
   * `my_comments` güvenlik bilgisini taşımıyor (kaydedilen/beğenilen
   * görünümleri `public_articles.*` ile taşıyor); tek çağrıda toplu
   * okunuyor. Haritada olmayan haber "incelenmedi" sayılıp örtülüyor.
   */
  const yorumlar = (commentsRes.data ?? []) as CommentRow[];
  const yorumGuvenlik: Record<string, boolean> = tab === "comments" && yorumlar.length > 0
    ? await getCocukGuvenlik([...new Set(yorumlar.map((c) => c.article_id).filter(Boolean))])
    : {};

  const withCover = (rows: SavedRow[]) =>
    rows.map((r) => ({
      ...r,
      cover: r.cover_media_id ? coverMap.get(r.cover_media_id) ?? null : null,
    }));

  /* Sayaçlar `hesapVerisi()` içinde tek turda okunuyor */
  const counts = sayac;

  /*
   * ⚠ SEKME LİSTESİ ORTAK.
   * Aynı liste hem burada hem panel kabuğunda gerekiyor; iki
   * kopya tutmak birini güncelleyip diğerini unutmak demekti.
   */
  const { tumu: tumSekmeler } = hesapSekmeleri(dict, sayac);
  const acik = tumSekmeler.find((s) => s.key === tab);

  return (
    <HesapKabugu
      locale={locale}
      dict={dict}
      aktif={tab}
      baslik={acik?.label}
      /* 44: bütün sekmeler aynı genişlikte (önceden profil ve listeler geniş, ayarlar dar) */
      dar

    >
      <SonucToast />

      {tab === "profile" && (
        <ProfileSection
          userId={auth.user.id}
          avatarKey={profile.avatar_key ?? null}
          avatarUrl={profile.avatar_url ?? null}
          coverKey={profile.cover_key ?? null}
          name={profile.display_name ?? ""}
          username={profile.username ?? ""}
          verified={Boolean(profile.email_verified_at)}
          dict={dict}
          stats={counts}
        />
      )}

      {/*
        ---- Kısayol listesi ----
        Tasarımda profil kartının hemen altında, bölümlere giden
        ok işaretli bir bağlantı kartı var. Mobilde yan menü
        olmadığı için asıl gezinme yolu burası.
      */}
      {tab === "profile" && (
        <section className="kb-acc-kart" style={{ marginTop: 14 }}>
          {tumSekmeler
            .filter((s) => s.key !== "profile")
            .map((s) => (
              <SekmeBag key={s.key} k={s.key} href={`${href(locale, "account")}?tab=${s.key}`} className="kb-acc-kisayol">
                <span className="kb-acc-kisayol-ikon">
                  <Icon name={s.icon} size={17} strokeWidth={1.7} />
                </span>
                <span className="kb-acc-kisayol-ad">{s.label}</span>
                {s.sayi ? <span className="kb-acc-kisayol-sayi">{s.sayi}</span> : null}
                <span className="kb-acc-kisayol-ok">
                  <Icon name="chevronRight" size={17} />
                </span>
              </SekmeBag>
            ))}
        </section>
      )}

      {/* ---- Kaydedilen haberler ---- */}
      {tab === "profile" && (profilKayit.data ?? []).length > 0 && (
        <section>
          <h2 className="kb-acc-altbaslik">{dict.panel.savedYours}</h2>
          <SavedList
            items={withCover((profilKayit.data ?? []) as SavedRow[])}
            locale={locale}
            dict={dict}
            empty={dict.auth.noSaved}
            tur="saved"
          />
        </section>
      )}

      {tab === "saved" && (
        <SavedList
          items={withCover((savedRes.data ?? []) as SavedRow[])}
          locale={locale}
          dict={dict}
          empty={dict.auth.noSaved}
          tur="saved"
        />
      )}

      {tab === "likes" && (
        <SavedList
          items={withCover((likesRes.data ?? []) as unknown as SavedRow[])}
          locale={locale}
          dict={dict}
          empty={dict.auth.noLikes}
          tur="likes"
        />
      )}

      {tab === "comments" && (
        <AccountComments
          items={yorumlar.map((c) => ({ ...c, cocuk_guvenli: yorumGuvenlik[c.article_id] ?? null }))}
          locale={locale}
          dict={dict}
        />
      )}

      {tab === "bildirimler" && <BildirimSayfasi locale={locale} dict={dict} sehir={profile.city_slug ?? null} />}

      {tab === "takip" && <TakipSayfasi locale={locale} dict={dict} />}

      {tab === "settings" && (
        <AccountProfile
          firstName={profile?.first_name ?? ""}
          lastName={profile?.last_name ?? ""}
          username={profile?.username ?? ""}
          email={profile?.email ?? null}
          citySlug={profile?.city_slug ?? null}
          verifiedAt={profile?.email_verified_at ?? null}
          usernameChangedAt={profile?.username_changed_at ?? null}
          cities={cityOptions}
          dict={dict}
          locale={locale}
          cerezVar={Boolean(cerez.ga || cerez.piksel)}
        />
      )}

    </HesapKabugu>
  );
}

interface MediaLite {
  id: string; type: "image" | "video";
  storage_key: string | null; poster_key: string | null;
  variants: Record<string, unknown>;
  width: number | null; height: number | null;
}

interface SavedRow {
  /** Haber adresi kategori altında kurulur; yoksa eski biçim */
  category_slug?: string | null;
  id: string; slug: string; title: string;
  summary: string | null; published_at: string; saved_at: string;
  cover_media_id?: string | null;
  cover?: MediaLite | null;
}
interface CommentRow {
  id: string; body: string; status: string; created_at: string;
  article_id: string; article_slug: string; article_title: string;
}


