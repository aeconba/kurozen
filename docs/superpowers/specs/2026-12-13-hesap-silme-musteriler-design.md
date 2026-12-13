# v0.14.0 Hesap silme ve Müşteriler sekmesi — tasarım

## Amaç

- Müşteri hesabını kendisi kalıcı olarak silebilsin.
- Yönetici kayıtlı, online, silinmiş ve yasaklı müşterileri tek yerde görsün, müşterinin sitedeki geçmişine baksın, kötüye
  kullanana karşı e-posta + telefon yasağı ve son çare IP engeli uygulayabilsin.

## Kararlar (işletme sahibi onayladı)

- **Gerçek silme (seçenek 1).** Silinen hesabın adı, e-postası, telefonu, oturumları, alarmları ve e-posta bağlantıları
  silinir. Panelde yalnızca "Silinmiş hesap #id · silinme tarihi" satırı kalır. Teklif, ilgi, talep ve sistem talepleri
  işlem geçmişi olarak kalır; içlerindeki ad ve telefon "Silinmiş müşteri" / boş yapılır, sahiplik (owner) kalkar.
  Serbest metinler (mesaj, not) olduğu gibi kalır.
- Silme akışı: Hesabım → Çıkış yap'ın altında "Hesabımı kalıcı olarak sil". Pencere neyin silineceğini yazar; "Kodu gönder"
  10 saniye geri sayar, kapalı kalır. Sonra e-postaya silme kodu gider, kod doğru girilince hesap silinir, çıkış yapılır,
  ana sayfaya dönülür.
- Müşteriler sekmesi: dört sayaç (Toplam, Online, Silinmiş, Yasaklı), arama, durum filtresi, tek liste (ad, e-posta,
  telefon, kayıt tarihi, son görülme, durum). Online = son 5 dakikada API isteği yapan girişli müşteri.
- Müşteri detayı: bilgiler, son giriş, tarihe göre bütün kayıtları (teklif, ilgi, parça talebi, sistem talebi, fiyat
  alarmı), yönetim işlemleri.
- **Yasakla:** e-posta ve telefonun özeti (hash) `customer_bans` tablosuna girer; hesap kapatılır, oturumları biter;
  aynı e-posta / telefonla kayıt ve giriş reddedilir. "Yasağı kaldır" vardır.
- **IP engeli:** müşterinin son IP özeti saklanır (IP'nin kendisi değil). Engel 1 gün / 7 gün / 30 gün / süresiz;
  pencerede "aynı IP'yi başka müşteriler de paylaşıyor olabilir" uyarısı. Engelli IP'den müşteri API istekleri 403 alır
  (yönetici istekleri etkilenmez, panel kilitlenmesin).
- Bütün yönetici işlemleri İşlem geçmişine yazılır.

## Sınırlar / anti-amaçlar

- IP adresi açık saklanmaz, panelde gösterilmez (KVKK metni ve README bunu söylüyor).
- Silinen müşterinin kişisel bilgisi gizlice tutulmaz.
- Hukuki uygunluk garantisi verilmez; KVKK metnine silme ve yasak bilgisi eklenir.
- Demo sürümde (sunucusuz) Müşteriler sekmesi ve silme yalnızca bu tarayıcının deneme hesapları üzerinde çalışır ya da
  "sunucu sürümünde" notu gösterir. Geliştiricinin kararı (onaylanmadı, düzeltilebilir): demo'da silme yerel deneme hesabını siler; Müşteriler sekmesi
  demo'da açıklama gösterir.

## Yaklaşımlar

1. **Seçilen:** mevcut `customers` tablosuna `deleted_at`, `banned_at`, `last_seen_at`, `last_ip_hash` sütunları; yeni
   `customer_bans` (değer özeti) ve `ip_blocks` (ip özeti, bitiş) tabloları; silme kodu mevcut `email_codes` akışıyla
   (purpose 'delete').
2. Ayrı "silinmiş hesaplar" tablosuna taşıma: gereksiz kopya, reddedildi.
3. IP engelini .htaccess'e yazma: PHP'den dosya yazmak riskli ve Cloudflare arkasında gerçek IP'yi görmez, reddedildi.
