import "server-only";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { publicConfig } from "@/lib/config";
import { paketAl } from "@/lib/yapilandirma/sunucu";

function env(): { url: string; anon: string } {
  /* 30m: ayar paketi bu pakette henüz yüklenmemişse diskten (bkz. lib/yapilandirma) */
  paketAl();
  const { supabaseUrl: url, supabaseAnonKey: anon } = publicConfig();
  if (!url || !anon) {
    throw new Error(
      "Supabase ayarı yok: site yönetim paneline bağlı değil " +
      "(panel › Ayarlar › Altyapı › Bağlantı kodu; sitenin adresini açıp kodu girin).",
    );
  }
  return { url, anon };
}

/**
 * Oturumsuz okuma istemcisi.
 *
 * Herkese açık içerik için kullanılır ve çerez OKUMAZ — bu sayede
 * sayfalar statik render edilip ISR ile önbelleklenebilir. Çereze
 * dokunan bir istemci kullanılsaydı Next her isteği dinamik sayar
 * ve önbellek tamamen devre dışı kalırdı.
 */
/*
 * ┌─ HERKESE AÇIK OKUMALAR KISA SÜRE ÖNBELLEKTE ⚠️ (yama 276 · hız) ─┐
 * │ Ana sayfa tek çizimde ~30 sorgu atıyordu; sayfa çerez okuduğu   │
 * │ için (oturum, tema) her istekte hepsi yeniden gidiyordu. Yük    │
 * │ altında (anlık bildirimden sonraki akın gibi) Node her isteği    │
 * │ sıfırdan topluyor, gecikme saniyelere çıkıyordu.                 │
 * │                                                                   │
 * │ Artık bu istemcinin OKUMALARI Next'in veri önbelleğinde          │
 * │ `ONBELLEK_SN` saniye tutuluyor:                                   │
 * │   • GET/HEAD /rest/v1/… (görünümler, tablolar) — hepsi anon     │
 * │   • POST /rpc/… YALNIZ `OKUMA_RPC` listesindekiler. Liste         │
 * │     veritabanında STABLE (yazamayan) işlevlerden seçildi.        │
 * │ ⚠ YAZAN RPC (bülten kaydı, onay vb.) ASLA LİSTEYE EKLENMEZ: önbellek │
 * │   isteği hiç göndermezdi, kayıt sessizce kaybolurdu.             │
 * │ Yayın/düzenleme `revalidatePath` çağırıyor; yolun veri önbelleği  │
 * │ de onunla temizleniyor. Next yalnız 200 yanıtı saklıyor.         │
 * └───────────────────────────────────────────────────────────────────┘
 */
const ONBELLEK_SN = 15;
const OKUMA_RPC = new Set([
  "cocuk_guvenlik", "en_cok_okunanlar", "haber_konulari", "home_yazarlar",
  "kategori_adlari", "konu_sayfa", "piyasa_gecmis_oku", "politika",
  "politikalar", "uygulama_sozlesme", "yazarlar_listesi",
  /* yama 314: sitenin dilleri ve sözlük paketi (okura açık, STABLE) */
  "public_diller", "public_dil_paketi",
  /*
   * 30r: konum (şehir) sayfası, haberin konumları, site haritası — okura açık, STABLE.
   * ⚠ Listede olmayan RPC `no-store` gider: ISR'li yol (sitemap.xml) içinde o istek hata verir,
   *   supabase-js hatayı yutar ve harita konumsuz çıkardı (30r e2e'de yakalandı).
   */
  "konum_getir", "konum_cocuklari", "haber_konumlari_getir", "public_konum_haritasi",
  /* 74: kategori/şehir vitrini (ISR'li ana sayfa, kategori ve konum sayfası) ve piyasa serisi — okura açık, STABLE */
  "vitrin_kimlikleri", "piyasa_seri_oku",
]);

function onbellekliFetch(girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> {
  const adres = typeof girdi === "string" ? girdi : girdi instanceof URL ? girdi.href : girdi.url;
  const yontem = (ayar?.method
    ?? (typeof girdi === "object" && !(girdi instanceof URL) ? girdi.method : "GET")).toUpperCase();
  const rpc = /\/rest\/v1\/rpc\/([a-z0-9_]+)/.exec(adres)?.[1];
  const okuma = rpc
    ? OKUMA_RPC.has(rpc) && (yontem === "POST" || yontem === "GET")
    : adres.includes("/rest/v1/") && (yontem === "GET" || yontem === "HEAD");
  return okuma
    ? fetch(girdi, { ...ayar, next: { revalidate: ONBELLEK_SN } })
    : fetch(girdi, { ...ayar, cache: "no-store" });
}

export function createPublicClient() {
  const { url, anon } = env();
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-application-name": "kuzeybati-web" }, fetch: onbellekliFetch },
  });
}

/**
 * Oturumlu istemci — yorum, beğeni ve hesap sayfaları için.
 * Çerez okuduğu için bunu kullanan sayfa dinamik olur.
 */
/*
 * yama 277 · `ekBaslik`: yalnız sunucu uçlarının veritabanına
 * kanıt taşıması için (ör. `/api/yorum` → `x-kb-sunucu`). Tarayıcıya
 * giden hiçbir istemcide kullanılmaz.
 */
export async function createAuthedClient(ekBaslik?: Record<string, string>) {
  const { url, anon } = env();
  const store = await cookies();

  return createServerClient(url, anon, {
    ...(ekBaslik ? { global: { headers: ekBaslik } } : {}),
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(list: { name: string; value: string; options: CookieOptions }[]) {
        try {
          for (const { name, value, options } of list) {
            store.set(name, value, options);
          }
        } catch {
          // Server Component içinden çağrıldığında yazma engellenir;
          // oturum yenilemesini middleware zaten yapıyor.
        }
      },
    },
  });
}

/**
 * Bearer jetonuyla istemci.
 *
 * ┌─ MOBİL İÇİN ⚠️ ────────────────────────────────────────────┐
 * │ Mobil uygulama çerez gönderemiyor; oturumu `Authorization` │
 * │ başlığında taşıyor.                                          │
 * │                                                              │
 * │ ⚠ ANON ANAHTARLA KURULUYOR.                                 │
 * │ Servis anahtarıyla kurulsaydı RLS aşılır ve jetonun kime   │
 * │ ait olduğu önemsizleşirdi. Anon anahtar + kullanıcı jetonu │
 * │ = kullanıcının kendi yetkisi.                                │
 * └──────────────────────────────────────────────────────────────┘
 */
export function createTokenClient(jeton: string, ekBaslik?: Record<string, string>) {
  /*
   * ⚠ `publicConfig()` KULLANILIYOR, HAM `process.env` DEĞİL.
   * Bu dosyadaki diğer iki istemci zaten öyle. Docker imajında
   * `NEXT_PUBLIC_*` derleme anında gömülmemiş olabiliyor; yalnızca
   * `SUPABASE_URL` tanımlıyken burası `undefined` alıp fırlatıyor
   * ve `Authorization: Bearer` ile gelen her mobil istek 500
   * veriyordu.
   */
  const { url, anon } = env();
  return createClient(
    url,
    anon,
    {
      global: { headers: { ...(ekBaslik ?? {}), Authorization: `Bearer ${jeton}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}
