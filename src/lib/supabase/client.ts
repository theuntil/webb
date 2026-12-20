"use client";
import { createBrowserClient } from "@supabase/ssr";
import { publicConfig } from "@/lib/config";

let cached: ReturnType<typeof createBrowserClient> | null = null;

/**
 * Tarayıcı istemcisi — tek örnek, her çağrıda yeniden kurulmaz.
 *
 * Ayarlar `NEXT_PUBLIC_*` gömülü değerlerden DEĞİL, sunucunun
 * sayfaya yerleştirdiği `window.__KB_CONFIG` üzerinden okunur.
 * Böylece aynı Docker imajı her ortamda çalışır.
 */
export function supabaseBrowser() {
  if (!cached) {
    const { supabaseUrl, supabaseAnonKey } = publicConfig();
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error(
        "Supabase ayarları bulunamadı. Sunucuda SUPABASE_URL ve " +
        "SUPABASE_ANON_KEY tanımlı olmalı.",
      );
    }
    cached = createBrowserClient(supabaseUrl, supabaseAnonKey);
  }
  return cached;
}

/**
 * Kritik bir çağrıdan ÖNCE oturumu tazeler.
 *
 * ┌─ ÖLÇÜLEN SORUN ⚠️ ─────────────────────────────────────────┐
 * │ "Hesabımı sil" çalışmıyordu. Ağ kaydı:                     │
 * │   POST /rest/v1/rpc/hesap_silme_bilgi → 401                │
 * │   POST /rest/v1/rpc/hesabimi_sil      → 401                │
 * │                                                              │
 * │ Gerçek PostgREST'e karşı yeniden üretildi; 401'in İKİ ayrı │
 * │ sebebi var ve ikisi de aynı kodu veriyor:                   │
 * │                                                              │
 * │   oturumsuz : {"code":"42501","message":"permission denied  │
 * │                for function hesap_silme_bilgi"}             │
 * │   süresi geçmiş jeton : {"code":"PGRST301",                 │
 * │                "message":"JWT expired"}                     │
 * │                                                              │
 * │ Geçerli jetonla aynı çağrı 200 dönüyor. Yani fonksiyonun   │
 * │ yetkisinde sorun yok — tarayıcıdaki jeton ölmüş.           │
 * │                                                              │
 * │ Erişim jetonu bir saat yaşıyor. Sekme arka planda beklerse │
 * │ ya da bilgisayar uykuya girerse istemcinin otomatik        │
 * │ yenileme zamanlayıcısı geç kalıyor; kullanıcı sayfada      │
 * │ oturumu açık görünüyor ama ilk tıklamada 401 alıyor.       │
 * │                                                              │
 * │ ⚠ GERİ ALINAMAZ İŞLEMLERDE BU ŞART. Hesap silme yarıda    │
 * │   kalınca kullanıcı "sildim mi, silmedim mi" bilmiyor.     │
 * └──────────────────────────────────────────────────────────────┘
 *
 * @returns oturum tazeyse `true`; oturum yoksa ya da
 *          yenilenemiyorsa `false` (çağıran giriş sayfasına
 *          yönlendirmeli).
 */
export async function oturumTazele(): Promise<boolean> {
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getSession();
  const oturum = data.session;
  if (!oturum) return false;

  /*
   * ⚠ 60 SANİYELİK PAY. Tam sınırda yenilemek, istek yoldayken
   *   jetonun ölmesine izin veriyordu.
   */
  const kalan = (oturum.expires_at ?? 0) * 1000 - Date.now();
  if (kalan > 60_000) return true;

  const { data: yeni, error } = await sb.auth.refreshSession();
  return Boolean(yeni?.session) && !error;
}
