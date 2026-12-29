"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { publicConfig } from "@/lib/config";
import { useGiris } from "@/components/auth/GirisPenceresi";
import { supabaseBrowser } from "@/lib/supabase/client";
import { type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Comment } from "@/lib/types";
import { t } from "@/lib/format";
import OnayPenceresi from "@/components/ui/OnayPenceresi";
import SikayetPenceresi from "./SikayetPenceresi";
import DogrulamaPenceresi from "@/components/account/DogrulamaPenceresi";
import { bildirimHatasi } from "@/lib/bildirim-kutu";
import { kuralIletisi } from "@/lib/yorum-kural";
import { GoreliZaman } from "@/components/site/ZamanSaglayici";

/**
 * Yorumlar. Üyelik zorunlu, moderasyon açık.
 *
 * Yazma DOĞRUDAN tabloya değil `post_comment()` RPC'si üzerinden:
 * uzunluk, hız sınırı, hesap durumu ve onay kuralı tek yerde
 * (veritabanında) uygulanıyor. İstemciyi atlatan biri bu
 * kuralları da atlayamaz.
 */
/** yama 312: panelin yorum/etkileşim anahtarları (sitenin sunucusu ayardan doldurur) */
/* 35: misafir yorumu kalktı — yorum, yanıt, beğeni ve şikâyet yalnız üyeye */
export type YorumAyari = { yanit: boolean; begeni: boolean; sikayet: boolean; paylas: boolean };
const YORUM_AYAR_VARSAYILAN: YorumAyari = { yanit: true, begeni: true, sikayet: true, paylas: true };

export default function Comments({
  /*
   * ⚠ `requireApproval` ARTIK OKUNMUYOR (tür tanımında duruyor).
   *   Yorumlar anında yayında; yalnızca sakıncalı bulunanlar
   *   incelemeye düşüyor ve durum `post_comment`in döndürdüğü
   *   satırdan okunuyor. Ayara bakmak takılan yoruma
   *   "yayınlandı" derdi.
   */
  articleId, initial, locale, dict, enabled, maxLen,
  /**
   * Haberin yazarı.
   *
   * ⚠ SİLME DÜĞMESİ ÜÇ KİŞİYE ÇIKIYOR: yorumun sahibi,
   * HABERİN YAZARI ve yönetici. Önce yalnızca
   * `c.user_id === meId` kontrol ediliyordu, yani yazar kendi
   * haberinin yorumunu silmek için düğmeyi HİÇ göremiyordu
   * (veritabanı tarafı da reddediyordu — yama 194).
   */
  articleAuthorId,
  /**
   * Haber yoruma açık mı (yama 276 · bölüm 13). Kapalıyken kutu ve
   * "Yanıtla" gizleniyor, var olan yorumlar okunuyor. Kapı sunucuda
   * (`post_comment`); bu yalnızca arayüz.
   */
  yorumAcik = true,
  ayar = YORUM_AYAR_VARSAYILAN,
}: {
  articleId: string;
  yorumAcik?: boolean;
  /** yama 312: panel › Ayarlar › Üyelik ve etkileşim */
  ayar?: YorumAyari;
  initial: Comment[];
  locale: Locale;
  dict: Dictionary;
  enabled: boolean;
  articleAuthorId?: string | null;
  requireApproval: boolean;
  maxLen: number;
}) {
  const { girisIste } = useGiris();
  const [list, setList] = useState<Comment[]>(initial);
  /*
   * ⚠ DURUM İSTEMCİDE TAZELENİYOR. Sayfa önbellekli (5 dk); haber
   *   o arada yoruma kapatıldıysa kutu bayat HTML'de görünmesin.
   */
  const [acik, setAcik] = useState(yorumAcik);
  useEffect(() => { setAcik(yorumAcik); }, [yorumAcik]);
  /** Oturum sahibi yönetici mi — silme düğmesi için */
  const [yorumIzni, setYorumIzni] = useState<"hepsi" | "kendi" | null>(null);
  /*
   * ┌─ `window.confirm` KALDIRILDI ⚠️ ───────────────────────────┐
   * │ Silme işletim sisteminin kutusunu açıyordu: siteyle hiç   │
   * │ uyuşmayan görünüm, koyu temayı bilmiyor, ana iş           │
   * │ parçacığını kilitliyor. Proje bunun için zaten            │
   * │ `OnayPenceresi` yazmış ve her yerde onu kullanıyor;       │
   * │ burada atlanmıştı.                                          │
   * │                                                              │
   * │ ⚠ KANCA EN ÜSTTE. Bileşende `if (!enabled) return` ile    │
   * │   erken çıkış var; `useState` onun ALTINDA tanımlanınca    │
   * │   "React Hook is called conditionally" ile derleme         │
   * │   kırılıyordu.                                               │
   * └──────────────────────────────────────────────────────────────┘
   */
  const [silinecek, setSilinecek] = useState<string | null>(null);
  const [body, setBody] = useState("");
  /* yama 312: gizli tuzak alanı */
  const [tuzak, setTuzak] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);
  /** Kendi yorumunu silebilmek için oturum sahibinin kimliği */
  const [meId, setMeId] = useState<string | null>(null);

  /*
   * 30e: YORUM BEĞENİSİ. Sayı herkese, "ben beğendim" oturuma
   *   (`yorum_begeni_durumu`). Yalnız beğenisi olan yorumlar dönüyor;
   *   listede olmayan yorumun beğenisi sıfır.
   */
  const [begeniler, setBegeniler] = useState<Record<string, { sayi: number; ben: boolean }>>({});
  useEffect(() => {
    let iptal = false;
    void supabaseBrowser().rpc("yorum_begeni_durumu", { p_article: articleId })
      .then(({ data, error }: { data: unknown; error: unknown }) => {
        if (iptal || error || !Array.isArray(data)) return;
        const m: Record<string, { sayi: number; ben: boolean }> = {};
        for (const x of data as { id: string; sayi: number; ben: boolean }[]) m[x.id] = { sayi: x.sayi, ben: x.ben };
        setBegeniler(m);
      });
    return () => { iptal = true; };
  }, [articleId, meId]);

  /*
   * ⚠ YORUMLAR İSTEMCİDE YENİDEN ÇEKİLİYOR.
   *
   * Haber sayfası `revalidate = 300` ile ÖNBELLEKLİ: sunucu
   * render'ı tüm okurlar arasında paylaşılıyor. Kişiye özel
   * veri (kendi bekleyen yorumum) o render'da doğru olamaz —
   * ilk isteği kim yaptıysa onun görüşü herkese gidiyordu.
   *
   * Tarayıcı istemcisi oturumu taşıyor; `auth.uid()` doğru
   * çalışıyor ve okur kendi bekleyen yorumunu görüyor.
   */
  useEffect(() => {
    let iptal = false;
    void (async () => {
      const sb = supabaseBrowser();
      const { data } = await sb
        .from("public_comments")
        .select("*")
        .eq("article_id", articleId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (iptal || !data) return;
      setList(data as unknown as Comment[]);
    })();
    void (async () => {
      const { data, error } = await supabaseBrowser()
        .from("public_articles")
        .select("yorum_acik")
        .eq("id", articleId)
        .maybeSingle();
      /* Sütun yoksa (eski veritabanı) ya da hata: sunucunun dediği kalsın */
      if (iptal || error || !data) return;
      const v = (data as { yorum_acik?: boolean | null }).yorum_acik;
      if (typeof v === "boolean") setAcik(v);
    })();
    return () => { iptal = true; };
  }, [articleId]);

  /*
   * ══════════════════════════════════════════════════════════
   * PAYLAŞILAN YORUMA İNME
   *
   * ⚠ ÜÇ AYRI ŞEY BOZUYORDU:
   *
   *  1. Yorumlar İSTEMCİDE çekiliyor; adres çentiği sayfa
   *     açılırken var ama hedef DOM'da henüz yok.
   *  2. Tarayıcı kendi kaydırma geri yüklemesini uyguluyor ve
   *     bizim inişimizi eziyor.
   *  3. Görseller yüklendikçe sayfa uzuyor, hedef kayıyor.
   *
   * Sabit gecikme tahmin etmek yerine `MutationObserver`
   * kullanılıyor: hedef DOM'a girer girmez haber veriyor,
   * ağ hızından bağımsız çalışıyor.
   * ══════════════════════════════════════════════════════════
   */
  useEffect(() => {
    const hedef = window.location.hash;
    if (!hedef.startsWith("#yorum-")) return;

    let eski: ScrollRestoration | undefined;
    try {
      eski = history.scrollRestoration;
      history.scrollRestoration = "manual";
    } catch { /* eski tarayıcı */ }

    let bitti = false;
    const zamanlayicilar: ReturnType<typeof setTimeout>[] = [];

    /** Sticky header'ı hesaba katarak ortala */
    function konumlan(el: HTMLElement) {
      const y = el.getBoundingClientRect().top + window.scrollY
        - window.innerHeight / 2 + el.offsetHeight / 2;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    }

    function bak() {
      const el = document.getElementById(hedef.slice(1));
      if (!el || bitti) return;
      bitti = true;
      gozlemci.disconnect();

      konumlan(el);
      el.classList.add("kb-yorum-vurgu");

      /* Görseller yerleştikçe iki kez düzelt */
      zamanlayicilar.push(setTimeout(() => konumlan(el), 500));
      zamanlayicilar.push(setTimeout(() => konumlan(el), 1300));
      zamanlayicilar.push(
        setTimeout(() => el.classList.remove("kb-yorum-vurgu"), 3800),
      );
    }

    const gozlemci = new MutationObserver(bak);
    gozlemci.observe(document.body, { childList: true, subtree: true });
    bak();   // zaten oradaysa beklemeye gerek yok

    /* 10 saniyede gelmezse vazgeç — sonsuz gözlem yapmasın */
    zamanlayicilar.push(setTimeout(() => gozlemci.disconnect(), 10_000));

    return () => {
      gozlemci.disconnect();
      zamanlayicilar.forEach(clearTimeout);
      try { if (eski) history.scrollRestoration = eski; } catch { /* yok say */ }
    };
  }, []);
  const [busy, setBusy] = useState(false);
  const cdnBase = publicConfig().cdnBase;

  /* 30e: beğen / beğeniyi geri al — iyimser, hata olursa geri alınıyor */
  async function begen(id: string) {
    const sb = supabaseBrowser();
    const { data: u } = await sb.auth.getUser();
    if (!u.user) { girisIste(); return; }
    const onceki = begeniler[id] ?? { sayi: 0, ben: false };
    setBegeniler((m) => ({ ...m, [id]: { sayi: Math.max(0, onceki.sayi + (onceki.ben ? -1 : 1)), ben: !onceki.ben } }));
    const { data, error } = await sb.rpc(onceki.ben ? "yorum_begeni_kaldir" : "yorum_begen", { p_comment: id });
    if (error) {
      setBegeniler((m) => ({ ...m, [id]: onceki }));
      const k = bildirimHatasi(error);
      /* 43: doğrulanmamış okur — burada doğrulayıp beğeniye devam */
      if (k === "dogrulaOnce") { setDogrulama({ tur: "begeni", id }); return; }
      setNotice(k === "kapali" ? dict.comments.likeClosed : dict.bildirim[k]);
      return;
    }
    const j = data as { begendim: boolean; sayi: number };
    setBegeniler((m) => ({ ...m, [id]: { sayi: j.sayi, ben: j.begendim } }));
  }
  const [notice, setNotice] = useState<string | null>(null);
  /*
   * 43: e-posta doğrulaması gereken işlemde (yorum yazma, yorum beğenme)
   *     doğrulama penceresi; doğrulanınca işlem kendiliğinden yeniden deneniyor.
   *     Yorum taslağı kutuda kalıyor.
   */
  const [dogrulama, setDogrulama] = useState<{ tur: "begeni"; id: string } | { tur: "yorum" } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  /* 30k: şikâyet penceresi (hangi yorum) */
  const [sikayetEdilen, setSikayetEdilen] = useState<string | null>(null);
  async function sikayetAc(id: string) {
    const { data: u } = await supabaseBrowser().auth.getUser();
    if (!u.user) { girisIste(); return; }
    setSikayetEdilen(id);
  }

  /**
   * Yorum bağlantısını panoya kopyalar.
   *
   * Adres `#yorum-{id}` taşıyor; açan kişi doğrudan o yoruma
   * iniyor ve yorum kısaca vurgulanıyor.
   */
  function paylas(id: string) {
    const adres = `${window.location.origin}${window.location.pathname}#yorum-${id}`;
    void navigator.clipboard?.writeText(adres)
      .then(() => setNotice(dict.article.copied))
      .catch(() => setNotice(dict.common.error));
  }

  /* Toast: 2.6 saniye sonra kendiliğinden kayboluyor */
  useEffect(() => {
    if (!notice) return;
    const z = setTimeout(() => setNotice(null), 2600);
    return () => clearTimeout(z);
  }, [notice]);


  /* Giriş sonrası dönüşte yazdığı yorum kaybolmasın */
  useEffect(() => {
    try {
      const taslak = sessionStorage.getItem("kb_yorum_taslak");
      if (taslak) {
        setBody(taslak);
        sessionStorage.removeItem("kb_yorum_taslak");
      }
    } catch { /* depolama kapalı */ }
  }, []);

  useEffect(() => {
    void (async () => {
      const sb = supabaseBrowser();
      const { data } = await sb.auth.getUser();
      setAuthed(Boolean(data.user));
      setMeId(data.user?.id ?? null);

      /*
       * Yetki veritabanından (yama 315: `benim_yetkilerim`), JWT'den değil: JWT'deki rol
       * kullanıcının değiştirebileceği bir iddia. Düğmenin görünmesi zaten yetki vermiyor —
       * asıl kapı `delete_own_comment` içinde — ama yanlış düğme göstermemek için de doğru
       * kaynaktan okunuyor. Yorum yönetme izni TAM ise her yorumu, "kendi" ise kendi
       * haberindekileri siler (eskiden yalnız "admin" rolüne bakılıyordu: editör ve
       * moderatör düğmeyi görmüyordu).
       */
      if (data.user) {
        const { data: y } = await sb.rpc("benim_yetkilerim");
        const kapsam = (y as { izinler?: Record<string, unknown> } | null)?.izinler?.["yorum.yonet"];
        setYorumIzni(kapsam === "hepsi" ? "hepsi" : kapsam === "kendi" ? "kendi" : null);
      }
    })();
  }, []);

  /*
   * Bir yorumu silebilir miyim? Üç yoldan biri yeterli.
   * Veritabanı aynı kuralı `delete_own_comment` içinde
   * uyguluyor; burası yalnızca düğmeyi çiziyor.
   */
  const silebilirMi = (c: Comment) =>
    meId !== null && (
      c.user_id === meId
      || (!!articleAuthorId && articleAuthorId === meId && yorumIzni !== null)
      || yorumIzni === "hepsi"
    );

  if (!enabled) {
    return (
      <p className="muted" style={{ fontSize: 14 }}>
        {dict.comments.closed}
      </p>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();

    /*
     * ⚠ GİRİŞ KONTROLÜ BURADA.
     * Yazdığı metin `body` durumunda duruyor; giriş yapınca
     * sayfa yenilense bile kutu boş kalmıyor (taslak
     * `sessionStorage`'da).
     */
    if (authed === false) {
      try { sessionStorage.setItem("kb_yorum_taslak", body); } catch { /* yok say */ }
      girisIste();
      return;
    }
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);

    /*
     * ┌─ ÇAĞRI SUNUCU ROTASINDAN GEÇİYOR ⚠️ ──────────────────┐
     * │ Önce `post_comment` doğrudan buradan çağrılıyordu ve  │
     * │ `p_ip_hash` hiç gönderilmiyordu — IP yasağı yorumlarda│
     * │ çalışmıyordu. İzi tarayıcıda hesaplamak çözüm değil:  │
     * │ istemci kendi adresini bilmez, bilse de yalan         │
     * │ söyleyebilir. `/api/yorum` izi sunucuda çıkarıyor.    │
     * │                                                        │
     * │ ⚠ BURAYA `supabaseBrowser().rpc("post_comment")` GERİ │
     * │   YAZILMAMALI: kapıyı yeniden açar.                   │
     * └────────────────────────────────────────────────────────┘
     */
    const yanit = await fetch("/api/yorum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId, body, parentId: replyTo, website: tuzak }),
    });
    const sonuc = (await yanit.json().catch(() => ({}))) as
      { ok?: boolean; comment?: unknown; error?: string };
    if (yanit.status === 401) {
      /* oturum bu arada düşmüş: taslak kalır, giriş penceresi açılır */
      try { sessionStorage.setItem("kb_yorum_taslak", body); } catch { /* yok say */ }
      setBusy(false);
      girisIste();
      return;
    }
    const data = sonuc.comment ?? null;
    const error = yanit.ok ? null : { message: sonuc.error ?? "" };

    if (error && error.message === "kural_dogrulama") {
      setBusy(false);
      setDogrulama({ tur: "yorum" });
      return;
    }
    if (error) {
      const msg = error.message ?? "";
      /* Haber bu arada yoruma kapatıldıysa kutu da kapansın */
      if (/kapal/i.test(msg)) { setAcik(false); setReplyTo(null); }
      setNotice(
        /* 30i: yorum güvenliği kuralı (bekleme, günlük sınır, bağlantı…) */
        kuralIletisi(msg, dict.comments)
        ?? (msg === "ip_engelli" ? dict.comments.blocked
        : /kapal/i.test(msg) ? dict.comments.closed
        : /giriş|unauthorized/i.test(msg) ? dict.comments.loginRequired
        : /kısa/i.test(msg) ? dict.comments.tooShort
        : /sınır/i.test(msg) ? dict.comments.rateLimit
        : dict.common.error),
      );
    } else {
      setBody("");
      setReplyTo(null);
      /*
       * ┌─ DURUM ARTIK SUNUCUDAN GELİYOR ⚠️ ────────────────────┐
       * │ Önce `requireApproval` ayarına bakılıyordu. Ama artık │
       * │ yorumlar anında yayında; yalnızca SAKINCALI bulunanlar│
       * │ incelemeye düşüyor. Ayara bakmak yanlış mesaj         │
       * │ gösterirdi: takılan yoruma "yayınlandı" denirdi.      │
       * │                                                        │
       * │ `post_comment` eklenen satırı döndürüyor; gerçek      │
       * │ durum oradan okunuyor.                                 │
       * └────────────────────────────────────────────────────────┘
       */
      const eklenen = data as { status?: string } | null;
      const incelemede = eklenen?.status === "pending";
      setNotice(incelemede ? dict.comments.pending : dict.comments.published);

      /*
       * ⚠ ONAY BEKLESE BİLE LİSTEYE EKLENİYOR.
       *
       * Önce yalnızca onay gerekmiyorsa ekleniyordu. Okur
       * yorumunu gönderiyor, hiçbir şey olmuyor ve "gitti mi"
       * diye merak ediyordu.
       *
       * Yorum artık hemen görünüyor; onay bekliyorsa "Onay
       * bekliyor" etiketiyle. Bu yorumu YALNIZCA yazan görüyor —
       * liste sunucudan gelirken onaysızlar zaten süzülüyor,
       * bu satır sadece bu oturumda, bu ekranda duruyor.
       */
      if (data) {
        /* Liste güncellemesi hâlâ tarayıcıdan; yalnızca GÖNDERME sunucuya taşındı */
        const sb = supabaseBrowser();
        const { data: auth } = await sb.auth.getUser();
        const user = auth.user;
        if (!user) { setBusy(false); return; }
        const { data: me } = await sb
          .from("profiles").select("display_name, username, avatar_key, role")
          .eq("id", user.id).maybeSingle();
        const row = data as { id: string; body: string; created_at: string; parent_id: string | null };
        setList((l) => [...l, {
          id: row.id, article_id: articleId, parent_id: row.parent_id,
          body: row.body, created_at: row.created_at, user_id: user.id,
          author_name: me?.display_name ?? "", author_username: me?.username ?? null,
          author_avatar: me?.avatar_key ?? null, author_role: me?.role ?? "reader",
          /* Etiket için: gerçek duruma göre */
          bekliyor: incelemede,
        }]);
      }
    }
    setBusy(false);
  }

  /**
   * Kendi yorumunu silme.
   *
   * Yetki kontrolü `delete_own_comment` içinde, veritabanı
   * tarafında. Buradaki `meId` karşılaştırması yalnızca düğmeyi
   * göstermek için — istemciyi atlatan biri yine RPC'ye takılır.
   *
   * Cevabı olan bir yorum silinirse cevaplar öksüz kalmasın diye
   * listeden yalnızca o yorum çıkarılır; alt yorumlar kalır.
   */
  async function remove(id: string) {
    const sb = supabaseBrowser();
    const { error } = await sb.rpc("delete_own_comment", { p_comment_id: id });
    if (error) {
      /*
       * ⚠ SEBEP AYIRT EDİLİYOR.
       * Her hataya "bir şeyler ters gitti" demek, yetki sorunu
       * ile ağ sorununu aynı kefeye koyuyordu. 42501 artık
       * yalnızca gerçekten yetkisiz olunan durumda geliyor
       * (bkz. yama 194).
       */
      const kod = (error as { code?: string }).code;
      setNotice(kod === "42501"
        ? "Bu yorumu silme yetkin yok."
        : dict.common.error);
      return;
    }
    setList((prev) => prev.filter((c) => c.id !== id));
  }

  /* 30k: sabitlenmiş yorum en üstte; kalanların sırası değişmez (sıralama kararlı) */
  const roots = list.filter((c) => !c.parent_id)
    .sort((a, b) => Number(Boolean(b.sabit)) - Number(Boolean(a.sabit)));
  /*
   * 64: YANITIN YANITI GÖRÜNMÜYORDU. Yorumlar iki düzey çiziliyor (kök ve altında yanıtlar); bir yanıta yazılan
   *   yanıtın üstü kök değil, yanıt olduğu için hiçbir yerde listelenmiyordu. Artık kökün altında BÜTÜN yanıtlar
   *   (yanıtın yanıtı dahil) görünür; kök olmayan bir yanıta yazılmışsa kime yazıldığı (↳ ad) satırda.
   *   Veritabanındaki üst değişmiyor: bildirim yanıtlanan kişiye gitmeye devam ediyor.
   */
  const yorumHaritasi = new Map(list.map((c) => [c.id, c]));
  const kokOf = (c: Comment): Comment => {
    let k = c;
    const gorulen = new Set<string>([k.id]);
    while (k.parent_id && yorumHaritasi.has(k.parent_id) && !gorulen.has(k.parent_id)) {
      k = yorumHaritasi.get(k.parent_id)!;
      gorulen.add(k.id);
    }
    return k;
  };
  const childrenOf = (id: string) => list.filter((c) => c.id !== id && !!c.parent_id && kokOf(c).id === id);
  const kimeOf = (r: Comment, kokId: string): string | null =>
    r.parent_id && r.parent_id !== kokId ? (yorumHaritasi.get(r.parent_id)?.author_name ?? null) : null;

  return (
    <section id="yorumlar" style={{ marginTop: 34 }}>
      <div className="section-head">
        <h2>{dict.comments.title}</h2>
        <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>
          {t(dict.comments.count, { n: list.length })}
        </span>
      </div>

      {/*
        ⚠ KUTU HER ZAMAN GÖRÜNÜYOR.

        Girişsiz okura "giriş yap" düğmesi gösteriliyordu; yorum
        yazma isteği olan biri önce ne yazacağını görmek istiyor.
        Artık kutu duruyor, yazabiliyor — GÖNDERİRKEN giriş
        penceresi açılıyor ve yazdığı metin kaybolmuyor.
      */}
      {/* Yanıt yazılırken üstteki kutu gizli — iki kutu birden
          açık olsaydı hangisinin gönderileceği belirsizdi */}
      {!acik && (
        <p
          data-yorum-kapali
          style={{
            display: "flex", alignItems: "center", gap: 10,
            margin: "0 0 18px", padding: "12px 14px", borderRadius: 18,
            background: "var(--s2)", color: "var(--mu)",
            fontSize: 14, fontWeight: 600, lineHeight: 1.45,
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flexShrink: 0 }}>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          {dict.comments.closed}
        </p>
      )}
      {acik && (
      <form
        ref={formRef}
        onSubmit={submit}
        style={{ marginBottom: 22, display: replyTo ? "none" : undefined }}
      >
          {/*
            Yanıt göstergesi buradan kaldırıldı; yanıt kutusu
            artık ilgili yorumun altında açılıyor.
          */}
          <TuzakAlan deger={tuzak} degis={setTuzak} />
          <textarea
            className="field"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={dict.comments.placeholder}
            maxLength={maxLen}
            rows={3}
            style={{ resize: "vertical", minHeight: 84 }}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 9 }}>
            <button className="btn btn-primary" disabled={busy || body.trim().length < 2}>
              {busy ? dict.comments.sending : dict.comments.submit}
            </button>
            <span className="muted" style={{ fontSize: 12, marginInlineStart: "auto" }}>
              {body.length}/{maxLen}
            </span>
          </div>
          {/*
            ⚠ BİLDİRİM ARTIK TOAST.
            Form içinde bir kutu olarak duruyordu; okur onu
            görmüyor, yorumunun gidip gitmediğini anlamıyordu.
            Toast ekranın altında beliriyor.
          */}
          {false && notice && (
            <p role="status" style={{ fontSize: 13, marginTop: 10, color: "var(--ac2)" }}>
              {notice}
            </p>
          )}
      </form>
      )}

      {roots.length === 0 ? (
        acik ? <p className="muted" style={{ fontSize: 14 }}>{dict.comments.empty}</p> : null
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 14 }}>
          {roots.map((c) => (
            <li key={c.id}>
              <CommentItem c={c} locale={locale} dict={dict} onReply={acik && ayar.yanit ? setReplyTo : undefined} meId={meId} silebilir={silebilirMi} onDelete={setSilinecek} cdn={cdnBase} onPaylas={ayar.paylas ? paylas : undefined} begeni={begeniler[c.id]} onBegen={ayar.begeni ? begen : undefined} onSikayet={ayar.sikayet ? sikayetAc : undefined} />
              {/*
                ⚠ YANIT KUTUSU YORUMUN ALTINDA.
                Sayfanın en üstündeki kutuya odaklanıyordu;
                okur hangi yoruma yanıt yazdığını göremiyor,
                yukarı kaydırmak zorunda kalıyordu.
              */}
              {acik && replyTo === c.id && (
                <YanitKutusu
                  deger={body}
                  onDegis={setBody}
                  onVazgec={() => { setReplyTo(null); setBody(""); }}
                  onGonder={submit}
                  bekliyor={busy}
                  dict={dict}
                  kime={c.author_name}
                />
              )}
              {childrenOf(c.id).length > 0 && (
                <ul
                  style={{
                    listStyle: "none", margin: "10px 0 0", padding: 0,
                    marginInlineStart: 26, display: "grid", gap: 10,
                    borderInlineStart: "2px solid var(--bd)", paddingInlineStart: 14,
                  }}
                >
                  {childrenOf(c.id).map((r) => (
                    <li key={r.id}>
                      <CommentItem c={r} kime={kimeOf(r, c.id)} locale={locale} dict={dict} onReply={acik && ayar.yanit ? setReplyTo : undefined} meId={meId} silebilir={silebilirMi} onDelete={setSilinecek} cdn={cdnBase} onPaylas={ayar.paylas ? paylas : undefined} begeni={begeniler[r.id]} onBegen={ayar.begeni ? begen : undefined} onSikayet={ayar.sikayet ? sikayetAc : undefined} />
                      {acik && replyTo === r.id && (
                        <YanitKutusu
                          deger={body}
                          onDegis={setBody}
                          onVazgec={() => { setReplyTo(null); setBody(""); }}
                          onGonder={submit}
                          bekliyor={busy}
                          dict={dict}
                          kime={r.author_name}
                                />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {notice && (
        <div
          role="status"
          style={{
            position: "fixed", insetInline: 0, bottom: 28,
            display: "flex", justifyContent: "center",
            zIndex: 240, pointerEvents: "none",
          }}
        >
          <span
            style={{
              background: "var(--tx)", color: "var(--bg)",
              fontSize: 13.5, fontWeight: 600,
              padding: "11px 20px", borderRadius: 999,
              boxShadow: "0 6px 24px rgba(0,0,0,.28)",
              maxWidth: "86vw", textAlign: "center",
            }}
          >
            {notice}
          </span>
        </div>
      )}

      {/*
        Silme onayı — projenin kendi penceresi.
        Kapalıyken `inert` olduğu için odak içeride kalmıyor.
      */}
      <SikayetPenceresi
        acik={sikayetEdilen !== null}
        onKapat={() => setSikayetEdilen(null)}
        tur="yorum"
        hedefId={sikayetEdilen}
        dict={dict}
        onSonuc={(ileti) => setNotice(ileti)}
      />

      <DogrulamaPenceresi
        acik={dogrulama !== null}
        kapat={() => setDogrulama(null)}
        dict={dict}
        onDogrulandi={() => {
          const d = dogrulama;
          setDogrulama(null);
          if (d?.tur === "begeni") void begen(d.id);
          else if (d?.tur === "yorum") formRef.current?.requestSubmit();
        }}
      />

      <OnayPenceresi
        acik={silinecek !== null}
        baslik={dict.auth.deleteConfirm}
        onayYazi={dict.common.delete}
        onOnay={() => { const id = silinecek; setSilinecek(null); if (id) void remove(id); }}
        onIptal={() => setSilinecek(null)}
      />
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════
   TEK YORUM

   ┌─ KUTU DEĞİL, SATIR ⚠️ ────────────────────────────────────┐
   │ Yorumlar zeminli kutular hâlindeydi ve sayfa form gibi     │
   │ görünüyordu. Artık solda avatar, sağda içerik — okuma      │
   │ akışını bölmeyen bir düzen.                                 │
   └──────────────────────────────────────────────────────────────┘

   ┌─ PAYLAŞ BAĞLANTISI YORUMA GİDİYOR ⚠️ ─────────────────────┐
   │ Bağlantı `#yorum-{id}` taşıyor. Açan kişi haberin o        │
   │ yorumuna kadar iniyor ve yorum kısaca vurgulanıp sönüyor — │
   │ hangi yorumdan bahsedildiği belli oluyor.                   │
   └──────────────────────────────────────────────────────────────┘
   ══════════════════════════════════════════════════════════════ */
function CommentItem({
  c, kime, locale, dict, onReply, meId, silebilir, onDelete, cdn, onPaylas, begeni, onBegen, onSikayet,
}: {
  /** 64: kök olmayan bir yanıta yazılmışsa yanıtlanan kişinin adı */
  kime?: string | null;
  /** 30k: şikâyet (kendi yorumunda ve onay bekleyende yok) */
  onSikayet?: (id: string) => void;
  /** 30e: yorum beğenisi (sayı herkese, "ben" oturuma) */
  begeni?: { sayi: number; ben: boolean };
  onBegen?: (id: string) => void;
  c: Comment;
  locale: Locale;
  dict: Dictionary;
  /** Verilmezse "Yanıtla" düğmesi yok (haber yoruma kapalı) */
  onReply?: (id: string) => void;
  meId: string | null;
  silebilir: (c: Comment) => boolean;
  onDelete: (id: string) => void;
  cdn: string;
  onPaylas?: (id: string) => void;
}) {
  /*
   * ⚠ "KENDİ YORUMUM MU" HESABI KALDIRILDI.
   *   Silme hakkı artık `silebilir()` ile veriliyor (sahibi,
   *   haberin yazarı ya da yönetici); bu satırı okuyan kimse
   *   kalmamıştı.
   */
  /* Silme hakkı: sahibi, haberin yazarı ya da yönetici */
  const silinebilir = silebilir(c);
  const avatar = c.author_avatar
    ? `${cdn.replace(/\/+$/, "")}/${c.author_avatar}`
    : null;

  return (
    <article
      id={`yorum-${c.id}`}
      className="kb-yorum"
      style={{ display: "flex", gap: 12, paddingBlock: 4 }}
    >
      <span
        aria-hidden
        style={{
          width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
          background: "var(--s2)", display: "grid", placeItems: "center",
          overflow: "hidden",
          fontSize: 14, fontWeight: 800, color: "var(--mu)",
        }}
      >
        {avatar ? (
          <img src={avatar} alt=""
            style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (c.author_name || "?").slice(0, 1).toLocaleUpperCase("tr")}
      </span>

      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          marginBottom: 3, flexWrap: "wrap",
        }}>
          <strong style={{ fontSize: 14 }}>{c.author_name}</strong>
          {/* Şu ana bağlı: hidrasyonda saniye kayması olabiliyor */}
          <time
            className="muted"
            style={{ fontSize: 12.5 }}
            dateTime={c.created_at}
            suppressHydrationWarning
          >
            <GoreliZaman iso={c.created_at} locale={locale} />
          </time>
          {c.bekliyor && (
            <span
              style={{
                padding: "2px 8px", borderRadius: 999,
                background: "var(--s2)", color: "var(--mu)",
                fontSize: 11, fontWeight: 600,
              }}
            >
              {dict.comments.pending}
            </span>
          )}
          {c.sabit && (
            <span
              style={{
                padding: "2px 8px", borderRadius: 999,
                background: "var(--s2)", color: "var(--tx)",
                fontSize: 11, fontWeight: 700,
              }}
            >
              {dict.comments.pinned}
            </span>
          )}
          {["author", "admin", "editor"].includes(c.author_role) && (
            <span className="badge" style={{ background: "var(--ac)", color: "var(--ac-fg)" }}>
              {c.author_role === "admin" ? dict.profile.roleAdmin
                : c.author_role === "editor" ? dict.profile.roleTeam : dict.profile.roleAuthor}
            </span>
          )}
        </div>

        {kime ? (
          <span className="muted" style={{ display: "block", fontSize: 13, marginBottom: 2 }}>
            <span aria-hidden="true">↳ </span>{kime}
          </span>
        ) : null}
        <p style={{
          margin: 0, fontSize: 15, lineHeight: 1.6,
          overflowWrap: "anywhere",
        }}>
          {c.body}
        </p>

        <div style={{
          display: "flex", alignItems: "center", gap: 18, marginTop: 8,
        }}>
          {/*
            ⚠ ONAY BEKLEYEN YORUMDA YANIT YOK.
            Bu yorumu yalnızca yazan görüyor; kendi kendine
            yanıt yazmak anlamsız. Onaylandıktan sonra düğme
            geliyor.
          */}
          {/* 30e: beğeni — onay bekleyen yorumda yok */}
          {!c.bekliyor && onBegen && (
            <button
              type="button"
              onClick={() => onBegen(c.id)}
              aria-pressed={Boolean(begeni?.ben)}
              title={begeni?.ben ? dict.bildirim.begeniyiGeriAl : dict.bildirim.begen}
              style={{
                fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 5,
                color: begeni?.ben ? "var(--dn)" : "var(--mu)",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden
                fill={begeni?.ben ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9"
                strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />
              </svg>
              {(begeni?.sayi ?? 0) > 0 ? begeni!.sayi : dict.bildirim.begen}
            </button>
          )}

          {!c.bekliyor && onReply && (
            <button
              onClick={() => onReply(c.id)}
              style={{ fontSize: 13, fontWeight: 700, color: "var(--mu)" }}
            >
              {dict.comments.reply}
            </button>
          )}

          {/* Paylaş — bağlantı doğrudan bu yoruma gidiyor */}
          {onPaylas && (
          <button
            onClick={() => onPaylas(c.id)}
            title={dict.article.share}
            style={{
              fontSize: 13, fontWeight: 700, color: "var(--mu)",
              display: "flex", alignItems: "center", gap: 5,
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.9"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M10 13a5 5 0 0 0 7.5.6l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
              <path d="M14 11a5 5 0 0 0-7.5-.6l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
            </svg>
            {dict.article.share}
          </button>
          )}

          {!c.bekliyor && onSikayet && c.user_id !== meId && (
            <button
              type="button"
              onClick={() => onSikayet(c.id)}
              data-yorum-sikayet
              style={{ fontSize: 13, fontWeight: 700, color: "var(--mu)", display: "flex", alignItems: "center", gap: 5 }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 22V4M4 4h12l-2 4 2 4H4" />
              </svg>
              {dict.sikayet.yorumSikayet}
            </button>
          )}

          {silinebilir && (
            <button
              onClick={() => onDelete(c.id)}
              style={{ fontSize: 13, fontWeight: 700, color: "var(--dn)" }}
            >
              {dict.common.delete}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/* ══════════════════════════════════════════════════════════════
   YANIT KUTUSU

   Yanıtlanan yorumun hemen altında açılıyor. Kime yazıldığı
   yer tutucuda görünüyor — ayrı bir "şuna yanıt veriyorsun"
   satırına gerek kalmıyor.
   ══════════════════════════════════════════════════════════════ */
/* yama 312: formda insanın görmediği alan; bot doldurursa yorum düşer (bkz. /api/yorum) */
function TuzakAlan({ deger, degis }: { deger: string; degis: (v: string) => void }) {
  return (
    <input
      type="text"
      name="website"
      tabIndex={-1}
      autoComplete="off"
      aria-hidden="true"
      value={deger}
      onChange={(e) => degis(e.target.value)}
      style={{ position: "absolute", insetInlineStart: -10000, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
    />
  );
}

function YanitKutusu({
  deger, onDegis, onVazgec, onGonder, bekliyor, dict, kime,
}: {
  deger: string;
  onDegis: (v: string) => void;
  onVazgec: () => void;
  onGonder: (e: React.FormEvent) => void;
  bekliyor: boolean;
  dict: Dictionary;
  kime: string;
}) {
  return (
    <form
      onSubmit={onGonder}
      style={{
        display: "flex", flexDirection: "column", gap: 10,
        margin: "10px 0 6px", marginInlineStart: 48,
        padding: 14, borderRadius: 20, background: "var(--s2)",
      }}
    >
      <textarea
        value={deger}
        onChange={(e) => onDegis(e.target.value)}
        placeholder={`${dict.comments.reply}: ${kime}`}
        rows={3}
        autoFocus
        style={{
          width: "100%", resize: "vertical", minHeight: 68,
          border: "none", outline: "none", background: "transparent",
          fontSize: 14.5, lineHeight: 1.55, color: "var(--tx)",
          fontFamily: "inherit",
        }}
      />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={onVazgec}
          style={{
            padding: "9px 16px", borderRadius: 999,
            fontSize: 13.5, fontWeight: 600, color: "var(--mu)",
          }}
        >
          {dict.common.close}
        </button>
        <button
          type="submit"
          disabled={bekliyor || !deger.trim()}
          style={{
            padding: "9px 20px", borderRadius: 999, border: "none",
            fontSize: 13.5, fontWeight: 700,
            background: "var(--tx)", color: "var(--bg)",
            cursor: "pointer",
            opacity: bekliyor || !deger.trim() ? 0.45 : 1,
          }}
        >
          {bekliyor ? dict.comments.sending : dict.comments.submit}
        </button>
      </div>
    </form>
  );
}
