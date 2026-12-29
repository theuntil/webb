import { NextResponse, type NextRequest } from "next/server";
import { createAuthedClient } from "@/lib/supabase/server";
import { istekKimligi } from "@/lib/rate-limit";
import { dilVar, varsayilanDil } from "@/i18n/config";
import { dilKaydi } from "@/i18n/kayit-sunucu";
import { ipBiberi } from "@/lib/yapilandirma/ayar";
import { ipOzeti, ipGecisBasligi } from "@/lib/ip-ozet";
import { jsonGovde } from "@/lib/govde";

export const dynamic = "force-dynamic";

/**
 * BÜLTEN KAYDI — SUNUCU TARAFINDAN
 *
 * ┌─ NEDEN ARTIK TARAYICIDAN DEĞİL ⚠️ ─────────────────────────┐
 * │ `subscribe_newsletter` tarayıcıdan doğrudan çağrılıyordu ve │
 * │ `p_ip_hash` HİÇ gönderilmiyordu. Veritabanındaki "aynı      │
 * │ IP'den saatte 5 kayıt" kuralı o yüzden hiç çalışmıyordu.    │
 * │                                                              │
 * │ Ölçüldü (50.000 haberlik kopyada, 8 ardışık kayıt):         │
 * │   ip_hash gönderilmeden : 8 denemenin 8'i KABUL             │
 * │   ip_hash gönderilseydi : 8 denemenin 5'i kabul             │
 * │                                                              │
 * │ ⚠ BU YALNIZCA ÇÖP KAYIT DEĞİL, GİDEN MAİL DEMEKTİ. Her    │
 * │   kabul edilen kayıt bir onay maili kuyruğa koyuyor. Yani   │
 * │   formu döngüye alan biri, sunucumuza istediği adrese mail  │
 * │   attırabiliyordu; alan adının gönderim itibarı yanardı.     │
 * │                                                              │
 * │ İzi tarayıcıya hesaplatmak çözüm DEĞİL: istemci kendi       │
 * │ adresini bilmez, bilse de yalan söyleyebilir. Adres yalnızca│
 * │ sunucuda güvenilir. Yorum gönderme de aynı sebeple           │
 * │ `/api/yorum` üzerinden geçiyor — biçim birebir aynı:         │
 * │ sha256'nın ilk 32 karakteri.                                 │
 * └──────────────────────────────────────────────────────────────┘
 *
 * ⚠ OTURUM GEREKMİYOR. Bülten herkese açık; `createPublicClient`
 *   anon anahtarıyla çağırıyor ve `subscribe_newsletter`
 *   SECURITY DEFINER olduğu için tabloya yazma yetkisi anon'da
 *   değil, fonksiyonda duruyor.
 */
export async function POST(req: NextRequest) {
  const govde = (await jsonGovde(req).catch(() => ({}))) as {
    email?: string;
    locale?: string;
    source?: string;
    sehirIds?: unknown;
    kategoriIds?: unknown;
    ad?: string;
  };

  const eposta = String(govde.email ?? "").trim();
  if (eposta === "" || eposta.length > 254) {
    return NextResponse.json({ ok: false, message: "gecersiz_eposta" }, { status: 400 });
  }

  /*
   * ⚠ KİMLİKLER BURADA DA SÜZÜLÜYOR. Veritabanı zaten var
   *   olmayan ili atıyor; bu süzgeç gövdenin şeklini garanti
   *   ediyor — dizi yerine nesne gelirse PostgREST uuid[]
   *   dönüşümünde patlar ve okur "bir hata oluştu" görürdü.
   */
  /*
   * ⚠ ŞEHİR ARTIK TEK (YAMA 270). Dilim 81'den 1'e indi:
   *   SQL zaten 1'e kırpıyor, ama 81 kimlik göndermek boşuna
   *   gövde taşımak ve "neden sadece biri kaydoldu?" sorusunu
   *   sunucuya ertelemek demekti.
   */
  const kimlikSuz = (x: unknown) =>
    Array.isArray(x)
      ? x.filter((v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v))
      : [];

  const sehirIds = kimlikSuz(govde.sehirIds).slice(0, 1);
  const kategoriIds = kimlikSuz(govde.kategoriIds).slice(0, 20);

  /* yama 314: yayındaki diller kayıttan; değilse varsayılan dil */
  await dilKaydi();
  const dil = dilVar(String(govde.locale)) ? String(govde.locale) : varsayilanDil();

  const ip = istekKimligi(req);
  /* 32 (G-02): biberli HMAC (veritabanının ip_ozetle'siyle aynı) */
  const biber = ipBiberi();
  const iz = ip ? ipOzeti(ip, biber) : null;

  /*
   * ┌─ yama 277 · OTURUMLU İSTEMCİ ⚠️ ──────────────────────────┐
   * │ Bu uç anonim istemciyle çağırıyordu; giriş yapmış okur    │
   * │ bile veritabanına "anonim" görünüyordu. Artık anonim yeni │
   * │ kayıt onay bağlantısı bekliyor (başkasının adresini abone │
   * │ yapmak engellendi); okur KENDİ hesabının adresini        │
   * │ yazdığında oturum çerezi gidiyor ve kayıt anında oluyor.  │
   * └────────────────────────────────────────────────────────────┘
   */
  const sb = await createAuthedClient(ipGecisBasligi(ip, biber));
  const { data, error } = await sb.rpc("subscribe_newsletter", {
    p_email: eposta,
    p_locale: dil,
    p_source: String(govde.source ?? "footer").slice(0, 30),
    p_ip_hash: iz,
    p_sehir_ids: sehirIds,
    p_kategori_ids: kategoriIds,
    p_ad: String(govde.ad ?? "").slice(0, 80) || null,
  });

  if (error) {
    return NextResponse.json({ ok: false, message: "hata" }, { status: 400 });
  }

  const satir = Array.isArray(data) ? data[0] : null;
  return NextResponse.json({
    ok: Boolean(satir?.ok),
    already: Boolean(satir?.already),
    message: String(satir?.message ?? "hata"),
  });
}
