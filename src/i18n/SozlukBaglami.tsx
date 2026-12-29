"use client";

import { createContext, useContext } from "react";
import type { Dictionary } from "./get-dictionary";
import { dilleriAyarla, type DilBilgisi } from "./config";

/* ══════════════════════════════════════════════════════════════
   SÖZLÜK BAĞLAMI — İSTEMCİ BİLEŞENLERİ İÇİN

   ┌─ NEDEN GEREKLİ ⚠️ ─────────────────────────────────────────┐
   │ Sözlük sunucuda yükleniyor (`getDictionary`) ve bileşen    │
   │ ağacından `dict` PROP'u olarak aşağı geçiyor. Bu, sunucu   │
   │ bileşenlerinde sorunsuz çalışıyor.                          │
   │                                                              │
   │ Ama 179 `.tsx` dosyasının 90'ı sözlüğü HİÇ almıyordu ve    │
   │ içlerinde 134 sabit Türkçe metin vardı (ölçüldü): 404 ve   │
   │ hata sayfaları, deprem/piyasa/puan panelleri, reels,        │
   │ arama, çocuk modu kilidi, politikalar, yazarlar.            │
   │ Rusça ya da Arapça okuyan ziyaretçi bu metinleri Türkçe    │
   │ görüyordu.                                                    │
   │                                                              │
   │ Prop'u 90 dosyaya tek tek geçirmek, aradaki her bileşene   │
   │ kullanmadığı bir parametre eklemek demekti — hem kalabalık │
   │ hem de bir halka atlandığında sessizce eski hâle dönen bir │
   │ yapı. Bağlam, derinliği ne olursa olsun tek satırda        │
   │ erişim veriyor.                                              │
   └──────────────────────────────────────────────────────────────┘

   ┌─ SUNUCU BİLEŞENLERİ YİNE PROP KULLANIYOR ⚠️ ───────────────┐
   │ `useContext` yalnızca istemcide çalışıyor. Sunucu          │
   │ bileşenleri `dict` prop'unu ya da doğrudan                 │
   │ `getDictionary(locale)` çağrısını kullanmaya devam ediyor; │
   │ ikisi aynı sözlük nesnesi.                                  │
   └──────────────────────────────────────────────────────────────┘

   ⚠ `import type` İLE ALINIYOR.
     `get-dictionary.ts` dosyası `server-only` işaretli; tipini
     `import type` ile almak derlemede tamamen siliniyor, yani
     istemci paketine sunucu kodu girmiyor.
   ══════════════════════════════════════════════════════════════ */

const Baglam = createContext<Dictionary | null>(null);

/*
 * yama 314 · SİTENİN DİLLERİ TARAYICIDA
 * Diller veritabanında; bağlantı üreten istemci bileşenleri (href, dil seçici,
 * yön) kaydı okuyor. Kök yerleşim sunucuda yüklediği listeyi buraya veriyor;
 * çocuklar çizilmeden ÖNCE kaydedilir (ebeveyn önce çizilir) — sunucu çizimi
 * ile tarayıcı aynı listeyle çalışır, hidrasyon uyuşur.
 */
/*
 * Genel hata ekranı (app/global-error.tsx) kök yerleşimin YERİNE çiziliyor; sözlüğe
 * erişemiyor. Okurun dilindeki dört cümle tarayıcıda burada saklanıyor — çökme anında
 * ekran onları okuyor (yoksa Türkçe). Yalnız tarayıcıda: sunucuda süreç geneli bir
 * değişken istekler arasında dil karıştırırdı.
 */
export interface HataMetni {
  dil: string; yon: "ltr" | "rtl"; baslik: string; govde: string; tekrar: string; anasayfa: string; hataKodu: string;
}
function hataMetniniKaydet(dict: Dictionary): void {
  if (typeof window === "undefined") return;
  const dil = document.documentElement.lang || "tr";
  (window as unknown as { __KB_HATA_METNI?: HataMetni }).__KB_HATA_METNI = {
    dil,
    yon: document.documentElement.dir === "rtl" ? "rtl" : "ltr",
    baslik: dict.common.errorTitle,
    govde: dict.common.errorBodyFatal,
    tekrar: dict.common.retry,
    anasayfa: dict.common.home,
    hataKodu: dict.common.errorCode,
  };
}

export function SozlukSaglayici({
  dict, diller, children,
}: { dict: Dictionary; diller: readonly DilBilgisi[]; children: React.ReactNode }) {
  dilleriAyarla(diller);
  hataMetniniKaydet(dict);
  return <Baglam.Provider value={dict}>{children}</Baglam.Provider>;
}

/**
 * İstemci bileşenlerinde sözlük.
 *
 * ⚠ SAĞLAYICI YOKSA HATA VERİYOR, TÜRKÇEYE DÜŞMÜYOR.
 *   Sessizce Türkçe döndürmek, tam da kapatmak istediğimiz
 *   hatayı geri getirirdi: ziyaretçi yanlış dilde metin görür ve
 *   kimse fark etmez. Açık hata, geliştirmede ilk çizimde
 *   görülüyor.
 */
export function useSozluk(): Dictionary {
  const d = useContext(Baglam);
  if (!d) {
    throw new Error(
      "useSozluk: <SozlukSaglayici> ağaçta yok. "
      + "app/[locale]/layout.tsx içinde sarılması gerekiyor.",
    );
  }
  return d;
}
