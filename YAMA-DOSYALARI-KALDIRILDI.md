# Yama SQL dosyaları buradan kaldırıldı

Bu klasörde `yama-19-site.sql` … `yama-38-yazar-paneli.sql` arası
**21 adet eski yama dosyası** duruyordu.

## ⚠ GERİ KOYMAYIN

İki sebep:

1. **Tek kaynak `kurulum.sql`.** Veritabanının tamamı o tek
   dosyada ve şu an **227. yamada**. Buradaki dosyalar 19–38
   aralığındaydı, yani iki yüz yamadan daha eski.

2. **Çalıştırılırsa zarar verir.** Dosyalar "Supabase → SQL
   Editor → yapıştır → RUN" diyor. Bugün çalıştırılan
   `yama-23-anasayfa.sql`, 227 yama sonra oluşmuş bir görünümü
   dört yıl önceki hâline döndürür ve site çalışmaz hâle gelir.
   Dosyanın kendisi "idempotent" diyor ama bu yalnızca *kendi
   içinde* doğru; sonraki yamalara göre değil.

Veritabanı değişikliği gerekiyorsa `kurulum.sql`'in sonuna yeni
bir yama yazılır ve **tüm dosya** baştan çalıştırılır.
