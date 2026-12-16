# Blog, PC Toplama Sihirbazı ve vitrin: tasarım

Tarih: 2026-12-16 · Onay: kullanıcı ("tamamtamam")

## Neden

Site satış ve SEO için daha çok içerik ve araç istiyor. İnsanlar "Kurozen Gear" ya da "ikinci el pc" arayınca gelmeli. Gelen kişi kendi sistemini kurmayı denemeli ve bunu bize talep olarak iletmeli. Başlıklardaki "Sistemini sat" yazımı sahibinin hoşuna gitmiyor.

## Kapsam ve sürümler

| Sürüm | İçerik |
|---|---|
| v0.21 | Başlık yazım kuralı; menü yenilemesi (masaüstü + mobil); ilan sayfası (galeride yakınlaştırma, mobilde altta sabit eylem çubuğu, kontrol raporu rozeti en üstte); ana sayfada hızlı filtre çipleri |
| v0.22 | Blog: liste, yazı sayfası, kategori, okuma süresi, kapak; paneldeki editör (taslak/yayın); giriş yapmış kullanıcı beğenisi ve yorumu (sahibinin onayıyla yayında); ilk rehber yazıları taslak olarak |
| v0.23 | PC Toplama Sihirbazı: parça kataloğu (gerçek modeller, teknik özellikler, fiyat yok), uyumluluk, sistem skoru, tahmini FPS, hesaba kaydetme, sistem toplama talebi olarak gönderme; panelde katalog yönetimi ve oyun görselleri |
| v0.24 | Bütçeye göre öneri (stoktan), ilan sayfasında "Görmeye Gel" (mevcut görme zamanı akışı), son satılanlar vitrini |

İlk öneri listesindeki 7. madde (PWA) kapsam dışı.

## Kurallar (sahibin kararıyla)

- **Başlık yazımı:** başlık, alt başlık ve menü öğelerinde her kelime büyük harfle başlar. "ve, ile, veya, ya, da, de, ki, için" küçük kalır (başlığın ilk kelimesiyse büyük). Türkçe İ/ı doğru işlenir. Kelimenin geri kalanına dokunulmaz (PC, RTX aynen kalır). Gövde metni ve buton cümleleri değişmez.
- **Menü:** masaüstünde İlanlar · PC Sihirbazı · Sistemini Sat · Blog · "Daha Fazla" (Takas, Son Satılanlar, Bütçeye Göre, Hakkımızda, İletişim). Mobilde hepsi alt alta. Her yeni sayfa menüde olur ve iki görünüm de ekran görüntüsüyle doğrulanır.
- **Parça kataloğu:** başka sitelerden kopyalanmaz. Üreticilerin yayımladığı teknik özelliklerden derlenir: soket, bellek türü, TDP, kart uzunluğu, form faktörü, güç. Fiyat yoktur. Sahip panelden ekler ve düzeltir. "Piyasadaki her parça" vaat edilmez.
- **Oyun görselleri:** oyun logoları gömülmez (marka hakkı). Oyunlar adla ve tasarımlı kartla gösterilir; sahip isterse panelden kendi görselini yükler.
- **FPS:** rakamlı, ama her yerde "tahmini, garanti değildir" etiketi olur. Bilinen performans sınıflarından hesaplanır; çözünürlük (1080p/1440p/4K) ve ayar (düşük/yüksek) seçilir. Test verisi uydurulmaz ve öyleymiş gibi sunulmaz.
- **Blog yorumları:** yalnızca giriş yapmış hesap yorum yazar ve beğeni verir. Yorum sahip onaylayınca yayına çıkar. Turnstile ve hız sınırı geçerlidir.
- Mevcut proje kuralları sürer: slogan yalnızca ana sayfa, giriş ve altbilgide; uydurma işletme bilgisi yok; gerçek kişisel veri yalnızca sunucu modunda; demo derlemesi için ek iş yok.

## Yaklaşımlar

- **Başlık:** (a) CSS `text-transform: capitalize`: istisnaları bilmez, kaynak metin ve Google başlığı değişmez. (b) Ortak başlık bileşenlerinde `titleCase()`, ham başlıklar kaynakta düzeltilir ve sayfa tarayan bir test kaçanı yakalar. **(b) seçildi.**
- **Katalog:** (a) dış veri kümesi: erişim yok, lisans belirsiz. (b) Elle derlenmiş, sürümlü TS veri dosyası, panelden eklemelerle birleşir. **(b) seçildi.**
- **FPS:** (a) oyun × kart tablosu: veri yok. (b) Kart ve işlemci performans endeksi × oyun ağırlığı × çözünürlük/ayar katsayısı; işlemci darboğazı için min() alınır. **(b) seçildi.**

## Uygulayana kalanlar

Bileşen adları, veri dosyası biçimi, editörün araç çubuğu ayrıntıları, skor ölçeği (0–100).
