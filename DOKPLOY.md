# Dokploy Kurulumu (30m · ortam değişkensiz)

## 1 · Uygulama tipi

```
Application Type : Compose
Compose Type     : docker-compose
Compose File     : ./docker-compose.yml
```

## 2 · Environment: BOŞ (30m)

**Web konteynerine hiçbir ortam değişkeni ve derleme değişkeni (Build
args) girilmez.** Site ayarlarını yönetim panelinden alıyor:

| Ayar | Panelde nerede |
|---|---|
| Supabase adresi ve herkese açık anahtar | Yönetim kurulumu (Sistem kurulumu) |
| CDN ve R2 (avatar/kapak yükleme) | Servisler › Altyapı › Depolama |
| Site ve panel adresi | Ayarlar › Genel |
| Olay anahtarı (canlı trafik, IP engeli, yorum kanıtı) | Engellemeler › ayarlar (kendiliğinden) |
| Önbellek tazeleme sırrı | kendiliğinden üretilir |
| Skor, nöbetçi eczane, piyasa anahtarları | Servisler › İçerik / Piyasa |
| Android parmak izi, App Store kimliği | Ayarlar › Altyapı, Mobil uygulama |
| Web Push açık anahtarı | Servisler › Altyapı › Web Push |

Site dakikada bir güncel ayarları **iç ağdan** (`http://kuzeybati-kimlik:8081`,
Yönetim konteynerinin takma adı) alır; son sağlam paketi `veri` biriminde
saklar, Yönetim kapalıyken de açılır. Panelde değişen bir ayar en geç bir
dakikada siteye geçer, yeniden dağıtım gerekmez.

### İlk açılış: bağlantı kodu

1. Panelde **Ayarlar › Altyapı › Bağlantı kodu oluştur** (tek kullanımlık, 30 dakika).
2. Sitenin adresini açın: bütün sayfalar **kurulum ekranını** gösterir
   (arama motorlarına kapalı; API uçları 503).
3. Kodu girin → **Bağla**. Site ayarları alır, önbelleğini tazeler ve açılır.

- Kod 80 bit, tahmin edilemez; 20 yanlış denemede yönetim kodu iptal eder.
- Site kendi sırrını kendisi üretir; yönetime yalnız özeti gider. Bağlantı
  `veri` biriminde (`/app/veri`, 0700, yalnız `node`).
- Yönetim adresi kurulum ekranından **değiştirilemez** (kurulumdaki bir site
  yabancı bir sunucuya bağlanamasın diye). Yönetim başka bir sunucudaysa tek
  istisna olarak `YONETIM_ADRESI=https://…` ortam değişkeni verilebilir.

### Bağlantıyı kesmek

Panelde Ayarlar › Altyapı › site satırı › **Bağlantıyı kes**. Site birkaç
dakika içinde (art arda reddedilince, en az 2 dakika) diskteki anahtarları
siler ve kurulum ekranına döner. Geçici hata (yönetim kapalı, veritabanı
yanıt vermiyor) bağlantıyı kesmez: site son sağlam ayarlarla çalışır.

### 30l'den yükseltme

Ortam değişkenlerini **silmeden** yeni sürümü dağıtın. Site eski
`MAIL_API_KEY` ile kodsuz bağlanır ve ortamdaki skor/eczane anahtarlarını,
Android parmak izini, site ve panel adresini panele (yalnız boş yerlere)
taşır. Panel › Ayarlar › Altyapı'da site "eski anahtarla bağlandı" görünce
Environment ve Build args'ı silip yeniden dağıtın.

## ⚠ VERİ BİRİMİ

`docker-compose.yml` `veri:/app/veri` birimini bağlıyor. Birim yoksa ya da
silinirse site kurulum ekranına döner (panelden yeni kod alınıp yeniden
bağlanır; içerik etkilenmez).

## 3 · Domain

```
Host : kuzeybatihaber.com.tr
Port : 3000
HTTPS: açık (Let's Encrypt)
```

## ⚠ PORT YAYINLANMIYOR

`ports: 3000:3000` kaldırıldı. Sunucunun 3000 portunu işgal
ediyordu; aynı VPS'te başka bir servis o portu tutuyorsa dağıtım
şu hatayla düşüyor:

```
Bind for 0.0.0.0:3000 failed: port is already allocated
```

Dokploy önünde Traefik var; konteynere kendi ağı üzerinden
ulaşıyor. `expose` yalnızca Docker ağı içinde görünür kılıyor,
internetten doğrudan erişilemiyor.

## ⚠ TRAEFIK ETİKETİ ELLE EKLENMİYOR

Dokploy, Domains sekmesinden alan adı tanımlandığında Traefik
etiketlerini **kendisi** ekliyor.

Elle etiket eklemek aynı alan adı için ikinci bir rota kuruyor.
Traefik eşit öncelikli iki rota görünce hangi servise gideceğini
çözemiyor:

```
404 page not found
```

Alan adı yönetimi tek yerden: **Dokploy → Domains**.

## ⚠ AMA `traefik.enable` ŞART

Traefik `exposedByDefault: false` ile çalışıyor — bu etiket
olmayan konteyneri hiç görmüyor. Dokploy rota etiketlerini
ekliyor ama bunu eklemiyor.

Etiketsizken belirti şu: Traefik günlüğü **boş**, her istek 404.
Hata mesajı çıkmadığı için sebebi anlaşılmıyor.

```yaml
labels:
  traefik.enable: "true"
```

Yalnızca bu satır. Rota etiketlerini elle eklersen Dokploy'un
eklediğiyle çakışır.

## ⚠ `dokploy-network` DIŞ AĞ

Servis bu ağa katılmazsa Traefik onu bulamıyor ve alan adı
tanımlı olsa bile **502** dönüyor. Ağı Dokploy kendisi kuruyor;
`external: true` bu yüzden.

## Rota kurulmuş mu

```bash
docker inspect <konteyner-adi> --format '{{json .Config.Labels}}' \
  | tr ',' '\n' | grep traefik.http.routers
```

Dokploy'un eklediği satırlar görünmeli. Aynı alan adı için
birden çok rota varsa çakışma vardır — elle eklenmiş etiketleri
kaldır.

## Sertifika alınmış mı

```bash
docker exec dokploy-traefik cat /etc/traefik/acme.json | grep -c kuzeybatihaber
```

`0` dönüyorsa Let's Encrypt doğrulaması başarısız. En yaygın iki
sebep: Cloudflare'de Proxied açık, ya da 80 portu kapalı.

## Port çakışması hâlâ sürerse

Hangi konteynerin tuttuğunu bul:

```bash
docker ps --format "{{.Names}}\t{{.Ports}}" | grep 3000
```

Eski bir dağıtım kalmışsa sil:

```bash
docker rm -f <konteyner-adi>
```

## 4 · Kaynak sınırları

```
cpus: 4      memory: 6G
```

Sunucunun tamamı bu projeye ayrıldığı için geniş bırakıldı.
Bot ve mail servisi aynı VPS'teyse düşür.

## Sağlık denetimi

`/api/saglik` kullanılıyor: her kipte (kurulum ekranındayken de) 200 döner,
içerik vermez. Ayar ya da anahtar isteyen bir uç seçilseydi kurulum kipinde
503 dönüp konteyner sürekli yeniden başlardı.
