# ############################################################
#  ⚠ DİSK KULLANIMI
#
#  Önce iki ayrı katmanda `node_modules` kopyalanıyordu:
#    deps katmanı  → ~500 MB
#    build katmanı → aynı 500 MB'ın KOPYASI
#  Dokploy sunucusunda disk dolunca şu hata alınıyordu:
#    failed to copy files: copy file range failed: no space left on device
#
#  Çözüm: `deps` katmanı kaldırıldı. Bağımlılıklar doğrudan
#  build katmanında kuruluyor — bir kopya yerine sıfır kopya.
#  Önbellek yine çalışıyor: `package*.json` değişmedikçe
#  `npm ci` adımı yeniden çalışmıyor.
# ############################################################

# ---- derleme ----
FROM node:26-alpine AS build
WORKDIR /app

# Önce yalnızca manifest: kaynak değişince npm ci tekrar çalışmasın
COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# `public` klasörü boşsa git onu taşımaz ve
# "COPY /app/public: not found" hatası alınır.
RUN mkdir -p public

# ┌─ 30m: DERLEMEDE DEĞER YOK ⚠️ ─────────────────────────────┐
# │ Eskiden NEXT_PUBLIC_* değerleri --build-arg ile tarayıcı  │
# │ paketine gömülüyordu. Artık site ayarlarını yönetim       │
# │ panelinden ÇALIŞMA ANINDA alıyor (bağlantı kodu); imaj    │
# │ her kurulumda aynı, derlemeye hiçbir değer verilmiyor.    │
# │ Derlemede sayfa da üretilmiyor (ayar yok): sayfalar ilk   │
# │ istekte gerçek ayarlarla üretilip önbelleğe alınıyor.     │
# └──────────────────────────────────────────────────────────────┘
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# Derleme bitti; standalone çıktı zaten kendi node_modules'ünü
# taşıyor. Kalanı sil — katman boyutu düşsün.
RUN rm -rf node_modules

# ---- çalıştırma ----
FROM node:26-alpine
WORKDIR /app
# ┌─ SAAT DİLİMİ SABİTLENİYOR ⚠️ ──────────────────────────────┐
# │ Konteyner UTC çalışıyordu, okuyucunun tarayıcısı UTC+3.     │
# │ `toLocaleDateString("tr-TR")` gece yarısı ile 03:00 arasında│
# │ sunucuda bir GÜN, tarayıcıda BAŞKA bir gün yazıyor; React   │
# │ bunu hidrasyon uyuşmazlığı sayıp ağacı kökten yeniden       │
# │ çiziyor ve `<html data-theme>` sunucudaki değere dönüyor.   │
# │                                                               │
# │ `tzdata` kurulmadan `TZ` ALPINE'DE İŞE YARAMAZ — paket yok  │
# │ sa Node sessizce UTC'de kalır.                                │
# │                                                               │
# │ ⚠ Ortamdan ezilebilir: Dokploy'da TZ verilirse o kazanır.   │
# └───────────────────────────────────────────────────────────────┘
RUN apk add --no-cache tzdata
ENV TZ=Europe/Istanbul
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0

COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# yama 312: tek sürüm kaynağı (/api/saglik "x-kb-surum" başlığı)
COPY --from=build /app/SURUM ./SURUM

# ┌─ ÖNBELLEK KLASÖRÜ YAZILABİLİR OLMALI ⚠️ ────────────────────┐
# │ Next.js sayfa önbelleğini `/app/.next/cache` altına yazıyor.│
# │ Klasör yoksa `node` kullanıcısı oluşturamıyor:              │
# │   EACCES: permission denied, mkdir '/app/.next/cache'       │
# │                                                              │
# │ Sayfa yine çiziliyor ama her istekte yeniden — gereksiz     │
# │ yük ve yavaşlık.                                              │
# └──────────────────────────────────────────────────────────────┘
RUN mkdir -p /app/.next/cache && chown -R node:node /app/.next

# ┌─ 30m: KALICI VERİ DİSKİ ⚠️ ─────────────────────────────────┐
# │ /app/veri: yönetime bağlantı (baglanti.json: site kimliği   │
# │ ve sırrı) ve son sağlam ayar paketi (paket.json). Compose   │
# │ bunu `veri` birimine bağlıyor; birim yoksa konteyner her    │
# │ yeniden oluşturulduğunda site kurulum ekranına döner.       │
# │ Yalnız `node` okuyabilir (0700; dosyalar 0600).             │
# └──────────────────────────────────────────────────────────────┘
RUN mkdir -p /app/veri && chown node:node /app/veri && chmod 700 /app/veri

USER node
EXPOSE 3000

# ┌─ SAĞLIK DENETİMİ ⚠️ ──────────────────────────────────────┐
# │ Bu olmadan Dokploy kilitlenmiş bir kapsayıcıyı "ayakta"  │
# │ sayıyor: süreç yaşıyor ama istek karşılamıyorsa kimse    │
# │ fark etmiyor ve kötü bir dağıtım öylece duruyordu.        │
# │                                                             │
# │ ⚠ `curl` YOK, `node` VAR. Bu imaj slim tabanlı ve curl   │
# │   kurulu değil; kurmak imaja gereksiz bir paket daha     │
# │   eklerdi. Node zaten çalışıyor.                           │
# └─────────────────────────────────────────────────────────────┘
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/saglik').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
