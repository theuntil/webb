"use client";
import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cihazTuru } from "@/lib/cihaz-turu";
import { NABIZ_MS } from "@/lib/izleme";

/* ══════════════════════════════════════════════════════════════
   ZİYARET KAYDI VE SÜRE ÖLÇÜMÜ

   ┌─ KAYIT NEDEN YİNE BURADA ⚠️ ──────────────────────────────┐
   │ Kayıt bir ara middleware'e taşındı. Gerçek bir okurla     │
   │ ölçünce görüldü ki middleware YUMUŞAK GEZİNMEYİ           │
   │ GÖREMİYOR:                                                   │
   │                                                              │
   │     Okur 4 sayfa gezdi  →  1 satır yazıldı                 │
   │                                                              │
   │ Linke tıklandığında tarayıcı HTML istemiyor, yalnızca     │
   │ RSC verisi çekiyor; middleware o isteği prefetch'ten      │
   │ ayırt edemediği için bilerek eliyor. Gerçek sitede        │
   │ gezinmenin çoğu yumuşak olduğundan sayılar ciddi biçimde  │
   │ EKSİK çıkıyordu.                                            │
   │                                                              │
   │ Bu bileşen her iki durumu da görüyor — tam yükleme de     │
   │ yumuşak gezinme de aynı `useEffect`i tetikliyor.           │
   └──────────────────────────────────────────────────────────────┘

   ┌─ BOT KAPISI ARTIK ÇAĞRININ KENDİSİ ⚠️ ────────────────────┐
   │ Tarama botları JavaScript çalıştırmıyor; bu bileşen       │
   │ onlarda hiç koşmuyor ve `/api/izle` isteği hiç gitmiyor.  │
   │                                                              │
   │ Tanıtıcı metnine bakan süzgeçten kat kat güvenilir:       │
   │ tanıtıcı tek satırlık bir yalan, JS motoru değil. Günde   │
   │ ~15.000 sahte görüntülenme tam da bu yüzden yazılıyordu:  │
   │ tarama çiftlikleri gerçek Chrome tanıtıcısı gönderiyor.   │
   └──────────────────────────────────────────────────────────────┘

   ┌─ OTURUM KİMLİĞİ GÖNDERİLMİYOR ⚠️ ─────────────────────────┐
   │ Kimlik `kb_vid` çerezinde ve çerez `httpOnly` — JS onu    │
   │ okuyamıyor, okumamalı da. Sunucu isteği alırken çerezi    │
   │ zaten görüyor; kimliği oradan çıkarıyor. İstemciden gelen │
   │ bir kimlik taklit edilebilirdi.                             │
   └──────────────────────────────────────────────────────────────┘

   ┌─ HABER OKUMASINDAN AYRI ⚠️ ───────────────────────────────┐
   │ article_views → haberin OKUNMA sayısı (4 sn kuralı)        │
   │ page_views    → her SAYFA ziyareti                          │
   │ Toplanmıyorlar; farklı sorulara cevap veriyorlar.           │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */

/**
 * Cihaz — EKRAN GENİŞLİĞİNDEN.
 *
 * ⚠ User-agent kullanılmıyor: botlar masaüstü tanıtıcısı
 * gönderdiği için panelde mobil oranı %1 görünüyordu. Gerçek
 * genişlik yalnızca tarayıcıda biliniyor.
 */
function cihaz(): string {
  /* yama 312 (S-03): tarayıcı kimliği ve Client Hints önce, genişlik en son */
  const n = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  return cihazTuru({
    ua: navigator.userAgent,
    mobilIpucu: n.userAgentData?.mobile ?? null,
    dokunmaNoktasi: navigator.maxTouchPoints,
    genislik: window.innerWidth,
  });
}

/**
 * Açık haberin kimliği.
 *
 * Haber sayfası `<body data-haber-id="...">` yazıyor; başka
 * sayfalarda öznitelik yok ve `null` dönüyor.
 *
 * ⚠ BU ALAN OLMADAN haber bazlı ve şehir bazlı istatistikler
 * hep SIFIR gösteriyordu. Layout haber kimliğini bilmediği
 * için prop olarak geçirmek mümkün değil; sayfanın kendisinden
 * okunuyor.
 */
function haberKimligi(): string | null {
  if (typeof document === "undefined") return null;
  const v = document.body?.dataset?.haberId;
  return v && v.length > 10 ? v : null;
}

export default function SayfaTakip({ locale }: { locale: string }) {
  const yol = usePathname();
  const sorgu = useSearchParams();
  const aramaSorgusu = sorgu?.get("q") ?? null;

  const sonAnahtar = useRef<string | null>(null);
  const baslangic = useRef<number>(Date.now());
  /*
   * Süre hangi yola yazılacak: gezinme olduğunda `yol` zaten
   * YENİ sayfayı gösteriyor, süre ise ESKİ sayfaya ait.
   */
  const olculenYol = useRef<string | null>(null);
  /* 66: nabızın bildirdiği sayfa (gezinmeyle güncellenir) */
  const gecerliYol = useRef<string | null>(null);
  gecerliYol.current = yol;

  /*
   * 66 — NABIZ: sekme görünürken 45 sn'de bir "buradayım" (panel › Erişim › Şu an sitede; ziyaret sayılmaz).
   * Sekme gizlenince durur, görünür olunca hemen bir nabız ve yeniden başlar.
   */
  useEffect(() => {
    let zamanlayici: ReturnType<typeof setInterval> | null = null;
    const at = () => {
      const p = gecerliYol.current;
      if (!p || document.visibilityState !== "visible") return;
      void fetch("/api/izle", {
        method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
        body: JSON.stringify({ kind: "nabiz", path: p }),
      }).catch(() => { /* ağ hatası: sayfa etkilenmez */ });
    };
    const basla = () => { if (!zamanlayici) zamanlayici = setInterval(at, NABIZ_MS); };
    const dur = () => { if (zamanlayici) { clearInterval(zamanlayici); zamanlayici = null; } };
    const degisti = () => { if (document.visibilityState === "visible") { at(); basla(); } else dur(); };
    if (document.visibilityState === "visible") basla();
    document.addEventListener("visibilitychange", degisti);
    return () => { dur(); document.removeEventListener("visibilitychange", degisti); };
  }, []);

  useEffect(() => {
    if (!yol) return;

    /*
     * ⚠ ANAHTAR İLE KAYDEDİLEN YOL AYRI.
     *
     * Arama sayfasında sorgu değişince yeni bir ziyaret sayılmalı,
     * bu yüzden değişiklik anahtarına `?q=` giriyor.
     *
     * Ama VERİTABANINA sorgusuz yol yazılıyor: süre beacon'ı
     * satırı (oturum + yol) ile buluyor ve iki istekte yol
     * birebir aynı olmak zorunda. Sorgu girseydi arama
     * sayfalarının süresi hiç eşleşmezdi.
     */
    const anahtar = yol.startsWith("/arama") && aramaSorgusu
      ? `${yol}?q=${aramaSorgusu}`
      : yol;

    if (sonAnahtar.current === anahtar) return;

    /** Önceki sayfanın süresini gönder */
    const sureyiGonder = () => {
      const hedef = olculenYol.current;
      if (!hedef) return;
      const sn = Math.round((Date.now() - baslangic.current) / 1000);
      if (sn < 1) return;

      const govde = JSON.stringify({ kind: "sure", path: hedef, seconds: sn });
      try {
        /*
         * ⚠ `sendBeacon` ŞART.
         * Normal `fetch` sayfa kapanırken iptal ediliyor ve süre
         * hiç ulaşmıyor. Beacon tarayıcı tarafından kuyruğa
         * alınıp arka planda gönderiliyor.
         */
        navigator.sendBeacon("/api/izle", new Blob([govde], { type: "application/json" }));
      } catch {
        void fetch("/api/izle", { method: "POST", body: govde, keepalive: true });
      }
      olculenYol.current = null;
    };

    sureyiGonder();
    sonAnahtar.current = anahtar;

    /*
     * 800 ms bekleniyor: hızlı geçilen sayfalar (yanlış tıklama,
     * yönlendirme zinciri) sayılmasın.
     */
    const zaman = setTimeout(() => {
      let kaynak: string | null = null;
      try {
        kaynak = document.referrer || null;
        /*
         * Kendi sayfalarımız arası geçiş kaynak sayılmaz.
         * Sunucu da ayrıca eliyor; burada erken elemek gereksiz
         * veri göndermeyi önlüyor.
         */
        if (kaynak && new URL(kaynak).hostname === window.location.hostname) {
          kaynak = null;
        }
      } catch { /* bozuk referrer */ }

      baslangic.current = Date.now();
      olculenYol.current = yol;

      /*
       * YAMA 307: anlık bildirimden açıldıysa servis çalışanı adrese
       * `kb_giris=bildirim` ekler; ilk görüntülenme "Anlık bildirim"
       * kaynağı sayılır, işaret adresten silinir (paylaşılan bağlantıya
       * taşınmasın).
       */
      let giris: string | null = null;
      try {
        const u = new URL(window.location.href);
        if (u.searchParams.get("kb_giris") === "bildirim") {
          giris = "bildirim";
          u.searchParams.delete("kb_giris");
          window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
        }
      } catch { /* adres okunamadı */ }

      void fetch("/api/izle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "ziyaret",
          path: yol,
          ref_id: haberKimligi(),
          locale,
          referrer: kaynak,
          giris,
          platform: cihaz(),
          screen_w: window.innerWidth,
        }),
      }).catch(() => { /* ağ hatası: sayfa etkilenmez */ });
    }, 800);

    /* Sekme kapanırken / arka plana alınırken süreyi gönder */
    const gizlendi = () => { if (document.visibilityState === "hidden") sureyiGonder(); };
    document.addEventListener("visibilitychange", gizlendi);
    window.addEventListener("pagehide", sureyiGonder);

    return () => {
      clearTimeout(zaman);
      document.removeEventListener("visibilitychange", gizlendi);
      window.removeEventListener("pagehide", sureyiGonder);
    };
  /*
   * YAMA 307: bağımlılık bütün sorgu nesnesi değil yalnız `q`. Adresten
   * `kb_giris` işareti silinince (replaceState) etki yeniden çalışıp süre
   * dinleyicilerini sökmesin.
   */
  }, [yol, aramaSorgusu, locale]);

  return null;
}
