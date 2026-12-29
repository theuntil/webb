import { NextResponse, type NextRequest } from "next/server";
import { createAuthedClient } from "@/lib/supabase/server";
import { bearerJetonu, bearerKimligi, kimlikRetMi, retYaniti, type BearerIstemci } from "@/lib/uygulama-oturumu";
import { istekKimligi } from "@/lib/rate-limit";
import { olayAnahtari, ipBiberi } from "@/lib/yapilandirma/ayar";
import { ipOzeti, ipGecisBasligi } from "@/lib/ip-ozet";
import { jsonGovde } from "@/lib/govde";

export const dynamic = "force-dynamic";

/**
 * YORUM GÖNDERME — SUNUCU TARAFINDAN
 *
 * ┌─ NEDEN ARTIK TARAYICIDAN DEĞİL ⚠️ ─────────────────────────┐
 * │ `post_comment` tarayıcıdan doğrudan çağrılıyordu ve         │
 * │ `p_ip_hash` HİÇ gönderilmiyordu (yalnızca `p_user_agent`).  │
 * │ Sonuç: IP yasağı yorumlarda hiç çalışmıyordu.               │
 * │                                                              │
 * │ İzi tarayıcıya hesaplatmak çözüm DEĞİL: istemci kendi       │
 * │ adresini bilmez, bilse de yalan söyleyebilir — yasaklı biri │
 * │ alanı boş gönderip kapıyı atlardı. Adres yalnızca sunucuda  │
 * │ güvenilir.                                                    │
 * │                                                              │
 * │ ⚠ İZ SUNUCUDA HESAPLANIYOR, AÇIK ADRES HİÇBİR YERE          │
 * │   YAZILMIYOR. Biçim mail servisiyle aynı: sha256'nın ilk    │
 * │   32 karakteri. Farklı olsaydı panelden yasaklanan adres    │
 * │   yorumlardaki izle eşleşmezdi.                              │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ┌─ MOBİL DE BU KAPIDAN GEÇİYOR ⚠️ (Adım 16) ──────────────────┐
 * │ iOS uygulaması `post_comment`i doğrudan çağırıyordu: IP     │
 * │ yasağı uygulamadan yazılan yorumlarda hiç çalışmıyordu.     │
 * │ Uygulama çerez gönderemiyor; `Authorization: Bearer` varsa  │
 * │ ondan, yoksa çerezden (`/api/yukleme` ile aynı kural).       │
 * │ İçerik süzgeci veritabanında (yama 106 + 221) — her yoldan  │
 * │ gelen yoruma aynı kural uygulanıyor.                         │
 * └──────────────────────────────────────────────────────────────┘
 */
/*
 * ┌─ yama 277 · SUNUCU KANITI ⚠️ ─────────────────────────────┐
 * │ `post_comment` REST'ten herkese açık ve IP izini çağıran  │
 * │ yazıyordu: site ucunu atlayan biri izi boş gönderip IP     │
 * │ yasağını deliyordu. Veritabanı izi artık yalnız bu başlık  │
 * │ doğruysa kabul ediyor; başlıksız gelen yorum incelemeye    │
 * │ düşüyor (iOS'un "site yoksa doğrudan yaz" yedeği dahil).   │
 * │ Anahtar `/api/izle`nin kullandığıyla aynı                  │
 * │ (IZLEME_OLAY_ANAHTARI); ayrı bir değişken yok.              │
 * └────────────────────────────────────────────────────────────┘
 */
function sunucuBasligi(ip: string | null = null): Record<string, string> | undefined {
  /* 30m: anahtar panelden (ayar paketi) — 32 (G-06): yorum amacının anahtarı */
  const sir = olayAnahtari("yorum");
  /* 32 (G-02): eski biçimli (biberzsiz) yasaklar için geçiş başlığı */
  const gecis = ipGecisBasligi(ip, ipBiberi());
  return sir ? { "x-kb-sunucu": sir, ...gecis } : Object.keys(gecis).length ? gecis : undefined;
}

/**
 * Yorumu yazan oturum: uygulama Bearer jetonu veritabanında doğrulanır (74 · `lib/uygulama-oturumu`), site çerezi
 * kimlik sunucusunda. Dönen istemci okurun kendi jetonuyla (post_comment okuru auth.uid()'den alır).
 */
async function oturum(req: NextRequest): Promise<
  { sb: BearerIstemci | Awaited<ReturnType<typeof createAuthedClient>>; uid: string } | NextResponse
> {
  const ip = istekKimligi(req);
  const jeton = bearerJetonu(req.headers);
  if (jeton) {
    const k = await bearerKimligi(jeton, sunucuBasligi(ip));
    /* 401'de yorum ucunun eski kodu ("unauthorized"); ayrıntı `sebep`te */
    if (kimlikRetMi(k)) {
      return k.durum === 401
        ? NextResponse.json({ error: "unauthorized", ...(k.kod !== "loginRequired" ? { sebep: k.kod } : {}) }, { status: 401 })
        : retYaniti(k);
    }
    return { sb: k.sb, uid: k.uid };
  }
  const sb = await createAuthedClient(sunucuBasligi(ip));
  const { data: { user } } = await sb.auth.getUser();
  /* 35: yorum yalnız üyeye (misafir yorumu kaldırıldı; veritabanı da reddediyor) — arayüz giriş penceresini açar */
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return { sb, uid: user.id };
}

/** yama 289: yorum güvenliği kuralı → arayüzün tanıdığı ad */
const KURAL_KODLARI: Record<string, string> = {
  KB430: "kural_sik",       // iki yorum arası bekleme
  KB431: "kural_gunluk",    // günlük sınır
  KB432: "kural_yeni_uye",  // yeni hesap bekleme süresi
  KB433: "kural_baglanti",  // bağlantı yasağı ya da sayısı
  KB434: "kural_yazi",      // yalnız emoji/simge
  KB435: "kural_tekrar",    // aynı yorum
  KB436: "kural_ifade",     // yasaklı ifade (reddet)
  /* yama 312: panel ayarlarının kapıları */
  KB437: "kural_yanit",     // yanıt yazma kapalı
  KB438: "kural_dogrulama", // e-posta doğrulaması gerekli
};

/*
 * yama 312 · GİZLİ TUZAK ALANI: formda insanın görmediği "website"
 * alanı var. Dolu gelirse (bot) ve panelde tuzak açıksa yorum
 * kaydedilmeden "gönderildi" denir — bot reddedildiğini anlamasın.
 */
async function tuzagaDustu(tuzak: unknown): Promise<boolean> {
  if (typeof tuzak !== "string" || tuzak.trim() === "") return false;
  try {
    const { data } = await (await createAuthedClient()).rpc("yorum_tuzak_acik");
    return data !== false;
  } catch {
    return true;
  }
}

function hataYaniti(error: { code?: string; message: string }) {
  /* 30i (yama 289): kural kodları sabit bir ada çevriliyor (arayüz okurun dilinde yazar) */
  const kural = KURAL_KODLARI[error.code ?? ""];
  if (kural) {
    return NextResponse.json({ error: kural },
      { status: error.code === "KB430" || error.code === "KB431" ? 429 : error.code === "KB444" ? 403 : 400 });
  }
  /* yasak 42501 ile geliyor; arayüz sebebini yazabilsin diye ayrı ad */
  const yasak = error.code === "42501" && /baglantidan/i.test(error.message);
  return NextResponse.json(
    { error: yasak ? "ip_engelli" : error.message },
    { status: yasak ? 403 : 400 },
  );
}

export async function POST(req: NextRequest) {
  const o = await oturum(req);
  if (o instanceof NextResponse) return o;
  const { sb } = o;

  const govde = (await jsonGovde(req).catch(() => ({}))) as {
    articleId?: string; body?: string; parentId?: string | null; website?: string;
  };

  if (await tuzagaDustu(govde.website)) {
    return NextResponse.json({ ok: true, comment: { status: "pending" } });
  }

  const haber = String(govde.articleId ?? "").trim();
  const metin = String(govde.body ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(haber) || metin.trim() === "") {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  /*
   * ⚠ ZİNCİRİN SONU — bkz. `lib/rate-limit.ts`. İlk değeri
   *   okumak, isteği gönderenin yazdığı dizgeyi yasak anahtarı
   *   yapmak demekti: yasaklı biri başlığı değiştirip geçerdi.
   */
  const ip = istekKimligi(req);
  /* 32 (G-02): biberli HMAC (veritabanının ip_ozetle'siyle aynı) */
  const iz = ip ? ipOzeti(ip, ipBiberi()) : null;

  const { data, error } = await sb.rpc("post_comment", {
    p_article_id: haber,
    p_body: metin,
    p_parent_id: govde.parentId ?? null,
    p_ip_hash: iz,
    p_user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
  });

  if (error) return hataYaniti(error);

  return NextResponse.json({ ok: true, comment: data });
}
