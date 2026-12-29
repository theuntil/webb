import { NextResponse } from "next/server";
import { createTokenClient } from "@/lib/supabase/server";
import { jetonReddi } from "@/lib/oturum-hatasi";

/**
 * 74 — UYGULAMA JETONU VERİTABANINDA DOĞRULANIR.
 *
 * iOS/Android `Authorization: Bearer <jeton>` gönderir. Eskiden site jetonu kimlik sunucusuna (/auth/v1/user)
 * sorduruyordu; uygulamanın kendi REST çağrıları aynı jetonla çalışırken site "giriş yapmalısın" diyebiliyordu
 * (fotoğraf yükleme) ve Erişim kaydı girişli okuru adsız yazıyordu. Artık:
 *   · imza ve süre PostgREST'te (geçersiz/süresi dolmuş jeton → 401),
 *   · oturum hâlâ açık mı, hesap silinmiş/engelli mi → `kb_oturum_kimligi()` (kimlik sunucusunun yaptığı denetim),
 *   · veritabanı eskiyse (işlev yok) eski yol: kimlik sunucusu.
 * Jeton ve kişi bilgisi günlüğe yazılmaz.
 */
export type BearerIstemci = ReturnType<typeof createTokenClient>;

export interface UygulamaKimligi {
  uid: string;
  eposta: string | null;
  sb: BearerIstemci;
}

export type KimlikRet = {
  durum: 401 | 403 | 503;
  /** istemcinin tanıdığı kod: loginRequired · sessionClosed · accountBlocked · authUnavailable */
  kod: "loginRequired" | "sessionClosed" | "accountBlocked" | "authUnavailable";
};

const KIMLIK_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `Authorization: Bearer …` → jeton (yoksa ya da aşırı uzunsa null) */
export function bearerJetonu(basliklar: Headers): string | null {
  const b = basliklar.get("authorization") ?? "";
  if (!b.toLowerCase().startsWith("bearer ")) return null;
  const j = b.slice(7).trim();
  return j && j.length <= 8192 ? j : null;
}

export function kimlikRetMi(x: UygulamaKimligi | KimlikRet): x is KimlikRet {
  return (x as KimlikRet).kod !== undefined;
}

/**
 * Ret yanıtı. ⚠ 401'de `error` her zaman "loginRequired" (eski sözleşme: iOS 1.1.4 ve öncesi bu kodu tanıyor ve
 * "giriş yapmalısın" diyor); ayrıntı `sebep` alanında ("sessionClosed" — yeni sürüm "oturum kapandı" yazar).
 * 403 (`accountBlocked`) ve 503 (`authUnavailable`) kendi kodlarıyla.
 */
export function retYaniti(r: KimlikRet): NextResponse {
  const govde = r.durum === 401 ? { error: "loginRequired", ...(r.kod !== "loginRequired" ? { sebep: r.kod } : {}) } : { error: r.kod };
  return NextResponse.json(govde, { status: r.durum });
}

interface RpcHatasi { code?: string; message?: string }

function jwtHatasi(e: RpcHatasi | null, durum: number): boolean {
  if (durum === 401) return true;
  const kod = String(e?.code ?? "");
  return kod === "PGRST301" || kod === "PGRST302" || kod === "PGRST303" || /jwt/i.test(e?.message ?? "");
}

/** Eski veritabanı (kb_oturum_kimligi yok): kimlik sunucusu */
async function eskiYol(sb: BearerIstemci, jeton: string): Promise<UygulamaKimligi | KimlikRet> {
  const { data, error } = await sb.auth.getUser(jeton);
  if (data?.user?.id) return { uid: data.user.id, eposta: data.user.email?.toLowerCase() ?? null, sb };
  if (jetonReddi(error as { status?: number; name?: string; code?: string } | null)) {
    return { durum: 401, kod: "loginRequired" };
  }
  return { durum: 503, kod: "authUnavailable" };
}

const SEBEP: Record<string, KimlikRet> = {
  oturum_yok: { durum: 401, kod: "loginRequired" },
  hesap_yok: { durum: 401, kod: "loginRequired" },
  oturum_kapali: { durum: 401, kod: "sessionClosed" },
  hesap_engelli: { durum: 403, kod: "accountBlocked" },
};

/**
 * Bearer jetonun sahibi. `ekBaslik`: istemciye eklenecek sunucu başlıkları (ör. yorum ucunun IP geçiş başlığı).
 * Dönen `sb` aynı jetonla PostgREST istemcisidir (okurun kendi RPC'leri).
 */
export async function bearerKimligi(jeton: string, ekBaslik?: Record<string, string>): Promise<UygulamaKimligi | KimlikRet> {
  const sb = createTokenClient(jeton, ekBaslik);
  const { data, error, status } = await sb.rpc("kb_oturum_kimligi");
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return eskiYol(sb, jeton);
    if (jwtHatasi(error, status)) return { durum: 401, kod: "loginRequired" };
    console.error("[uygulama-oturumu] oturum doğrulanamadı:", { durum: status, kod: error.code ?? "" });
    return { durum: 503, kod: "authUnavailable" };
  }
  const j = (data ?? {}) as { ok?: boolean; sebep?: string; uid?: string; eposta?: string | null };
  if (j.ok === true && typeof j.uid === "string" && KIMLIK_DESENI.test(j.uid)) {
    return { uid: j.uid, eposta: typeof j.eposta === "string" ? j.eposta : null, sb };
  }
  return SEBEP[String(j.sebep ?? "")] ?? { durum: 401, kod: "loginRequired" };
}
