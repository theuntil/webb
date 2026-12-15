"use client";
import { useState } from "react";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Locale } from "@/i18n/config";
import Icon from "@/components/ui/Icon";
import PhotoSheet from "./PhotoSheet";
import { assetUrl } from "@/lib/media";
import { ayYil } from "@/lib/format";

/* ══════════════════════════════════════════════════════════════
   PROFİLİM BÖLÜMÜ

   Tasarımdaki sade kart: ortada büyük yuvarlak avatar, altında
   ad, künye, rol etiketi ve sayaç kutuları.

   ┌─ 3:1 KAPAK ŞERİDİ KALDIRILDI ⚠️ ───────────────────────────┐
   │ Eskiden kartın tepesinde kapak fotoğrafı için geniş bir    │
   │ şerit vardı ve avatar onun üstüne biniyordu. Tasarımda     │
   │ öyle bir şerit yok; kart bembeyaz başlıyor.                │
   │                                                              │
   │ ⚠ KAPAK ÖZELLİĞİ SİLİNMEDİ.                                │
   │   `cover_key` yazar sayfasında (/yazar/...) kullanılıyor;  │
   │   yüklemeyi kaldırmak orayı boş bırakırdı. Düğme kartın    │
   │   altında ikincil bir bağlantı olarak duruyor — aynı       │
   │   tabakayı açıyor, yalnızca yer kaplamıyor.                 │
   └──────────────────────────────────────────────────────────────┘

   ⚠ AVATAR BAŞ HARFLERİ İKİ HARF.
     Önce `name.slice(0,1)` ile tek harf basılıyordu; tasarımda
     iki harf var ("HÇ") ve tek harf kutuyu boş gösteriyordu.
   ══════════════════════════════════════════════════════════════ */

export default function ProfileSection({
  userId, avatarKey, avatarUrl, coverKey, name, username,
  cityName, role, verified, joinedAt, dict, locale, stats,
}: {
  userId: string;
  avatarKey: string | null;
  avatarUrl: string | null;
  coverKey: string | null;
  name: string;
  username: string;
  cityName: string | null;
  role: string;
  verified: boolean;
  joinedAt: string;
  dict: Dictionary;
  /*
   * ⚠ `locale` PROP OLARAK EKLENDİ.
   * "Ekim 2026 tarihinde katıldı" satırının ay adı `ayYil()`
   * ile üretiliyordu ve dil SABİT "tr" geçiliyordu: cümlenin
   * kendisi çevrilse bile ay adı Türkçe kalıyordu.
   */
  locale: Locale;
  stats: { saved: number; likes: number; comments: number };
}) {
  const pub = (k: string | null) => assetUrl(k);

  const [avatar, setAvatar] = useState<string | null>(avatarKey ? pub(avatarKey) : avatarUrl);
  const [cover, setCover] = useState<string | null>(pub(coverKey));
  const [sheet, setSheet] = useState<null | "avatar" | "cover">(null);

  const roleLabel =
    role === "admin" ? dict.profile.roleAdmin
    : role === "author" ? dict.profile.roleAuthor
    /* yama 315: editör sınıfı (Editör, Moderatör, Analist, panelde kurulan roller) */
    : role === "editor" ? dict.profile.roleTeam
    : role === "reklam" ? dict.profile.roleAdvertiser
    : dict.profile.roleReader;

  const basHarfler =
    (name || username || "?")
      .split(" ").filter(Boolean).slice(0, 2)
      .map((k) => k[0]!.toLocaleUpperCase("tr"))
      .join("") || "?";

  return (
    <>
      <section
        className="kb-acc-kart kb-acc-profil-kart"
        /*
          ⚠ İŞARET KARTIN ÜSTÜNDE, ÜST BLOĞUN DEĞİL.
          Kapak artık yalnızca kimlik bloğunun değil KARTIN
          TAMAMININ arka planı — sayaç kutuları da üstünde
          duruyor. Bu yüzden `data-kapak` buraya taşındı.
        */
        data-kapak={cover ? "1" : undefined}
      >
        {/*
          ┌─ KAPAK: KARTIN ARKA PLANI, AYRI DÜĞME ⚠️ ──────────────┐
          │ Kapak `position:absolute; inset:0` ile kartın TAMAMINI │
          │ kaplıyor ve z-index 0'da duruyor. Kimlik bloğu ve      │
          │ sayaçlar onun ÜSTÜNDE (z-index 2).                      │
          │                                                            │
          │ ⚠ BU YÜZDEN KAPAK DÜĞMESİ TIKLANAMIYORDU.              │
          │   Üstteki blok bütün alanı kapladığı için tıklama       │
          │   kapağa hiç ulaşmıyordu: sağ üstteki kamera rozetine  │
          │   basınca HİÇBİR ŞEY olmuyordu (ölçüldü).               │
          │                                                            │
          │   Rozet artık kapak düğmesinin İÇİNDE değil, AYRI bir  │
          │   düğme ve z-index 3'te — her durumda tıklanabilir.     │
          │                                                            │
          │ ⚠ YER TUTUCU YAZI ORTADA DEĞİL, SOL ÜSTTE.             │
          │   "KAPAK FOTOĞRAFI" yazısı kabın ortasındaydı ve        │
          │   avatarın tam arkasına denk gelip yarısı görünmez      │
          │   oluyordu (kullanıcının gönderdiği ekran görüntüsü).   │
          └──────────────────────────────────────────────────────────┘
        */}
        <button
          type="button"
          onClick={() => setSheet("cover")}
          aria-label={dict.profile.coverPhoto}
          className="kb-acc-kapak"
          data-dolu={cover ? "1" : undefined}
          /* ⚠ Üstteki blok tıklamayı yutuyor; asıl giriş rozet */
          tabIndex={-1}
        >
          {/*
            ⚠ KAPAK YOKKEN HİÇBİR ŞEY YAZILMIYOR.
            Burada "KAPAK FOTOĞRAFI" yer tutucusu vardı. Kaldırıldı:
            sağ üstteki kamera rozeti ne yapılacağını zaten
            anlatıyor, yazı yalnızca kartın sol üst köşesini
            kalabalıklaştırıyordu. Düğmenin `aria-label`ı duruyor,
            yani ekran okuyucu için bilgi kaybı YOK.
          */}
          {cover ? (
            <img src={cover} alt="" />
          ) : null}
        </button>

        {/*
          Kamera rozeti — kapak düğmesinin İÇİNDE DEĞİL.
          İçindeyken üstteki kimlik bloğu tıklamayı yutuyordu.
          Ayrı düğme ve z-index 3: her zaman basılabiliyor.
        */}
        <button
          type="button"
          onClick={() => setSheet("cover")}
          aria-label={dict.profile.coverPhoto}
          className="kb-acc-kapak-rozet"
        >
          <Icon name="camera" size={14} color="#fff" />
        </button>

        <div className="kb-acc-profil-ust">
        <div className="kb-acc-profil">
          <button
            type="button"
            onClick={() => setSheet("avatar")}
            aria-label={dict.profile.profilePhoto}
            className="kb-acc-profil-avatar"
          >
            {avatar ? (
               
              <img src={avatar} alt="" />
            ) : (
              basHarfler
            )}
            <span className="kb-acc-profil-rozet">
              <Icon name="camera" size={14} color="#fff" />
            </span>
          </button>

          <h2>{name || username}</h2>

          {/*
            ⚠ PARÇALAR ARASINA "·" KONUYOR.
            Yalnızca boşlukla ayrılınca "@haticecicek İstanbul
            Ekim 2026 tarihinde katıldı" tek cümle gibi okunuyordu.
            Ayraç yalnızca ARADA basılıyor, sonda kalmıyor.
          */}
          <div className="kb-acc-profil-kunye">
            {[
              username ? <>@{username}</> : null,
              cityName ? <><Icon name="pin" size={13} />{cityName}</> : null,
              /*
               * ⚠ SAAT DİLİMİ SABİT BİÇİMLENDİRİCİ.
               * Doğrudan `toLocaleDateString` çağrısı sunucuda
               * sunucunun, tarayıcıda okurun saat dilimini
               * kullanıyordu; ayın ilk/son gününde iki taraf
               * farklı ay yazıp hydration uyumsuzluğu (#418)
               * üretiyordu.
               */
              <>{dict.profile.joinedOn.replace("{date}", ayYil(joinedAt, locale))}</>,
              verified ? (
                <span style={{ color: "var(--h-yesil)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Icon name="verified" size={13} />{dict.profile.verified}
                </span>
              ) : null,
            ]
              .filter(Boolean)
              .map((p, i, hepsi) => (
                <span key={i}>
                  {p}
                  {i < hepsi.length - 1 && (
                    <span aria-hidden style={{ color: "var(--h-tx3)", marginInlineStart: 10 }}>·</span>
                  )}
                </span>
              ))}
          </div>

          <span className="kb-acc-rol">{roleLabel}</span>
        </div>
        </div>

        {/* Sayaçlar kapağın DIŞINDA — kart zemininde okunuyor */}
        <div className="kb-acc-profil-alt">
          <div className="kb-acc-sayaclar">
            {([
              [dict.auth.savedArticles, stats.saved],
              [dict.auth.likedArticles, stats.likes],
              [dict.auth.myComments, stats.comments],
            ] as [string, number][]).map(([label, n]) => (
              <div key={label} className="kb-acc-sayac">
                <b>{n}</b>
                <span title={label}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <PhotoSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        kind={sheet ?? "avatar"}
        userId={userId}
        current={sheet === "cover" ? cover : avatar}
        dict={dict}
        onSaved={(url) => (sheet === "cover" ? setCover(url) : setAvatar(url))}
      />
    </>
  );
}
