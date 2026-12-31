# KurozenNews: Claude'un her gün yazdığı donanım haberleri (tasarım)

## Amaç ve neden

Sahip, sitede **KurozenNews** adlı bir bölüm istiyor: dünyadaki bilgisayar parçası ve marka haberleri, Kurozen dilinde
ve tasarımında, kendiliğinden güncellenen. Siteyi bir kez yükleyip bırakacak; haberleri "Claude yazsın" dedi.

Claude oturum dışında kendi kendine çalışamaz. Bu yüzden "otomatik" kısmı, sahibin hesabında **her gün çalışan bir
zamanlanmış görev** yapar: her çalışmada yeni bir Claude oturumu açılır, günün donanım haberlerini araştırır, 3–5 haberi
kendi cümleleriyle Türkçe yazar ve siteye gizli bir anahtarla gönderir.

## Hedefler

- `/haberler/` sayfası (başlık **KurozenNews**) ve her haber için `/haberler/<adres>/` sayfası; Kurozen tasarımı.
- Haberler kendi cümlelerimizle Türkçe; her haberde kaynak bağlantısı; "Bu ne demek?" paragrafı.
- Siteye yalnızca gizli anahtarla haber eklenebilir. Anahtar panelde oluşturulur, veritabanında yalnızca özeti tutulur.
- Panelde **KurozenNews** sekmesi: gelen haberler, gizle / yayına al / sil, anahtar oluşturma, son gönderim zamanı.
- Aynı haber iki kez girmez (kaynak adresi ve adres tekrarı reddedilir).
- Arama motorları: site haritasında haberler, haber sayfasında başlık / açıklama / `NewsArticle` yapısal verisi.

## Hedef olmayanlar

- Haberlere yorum, beğeni, e-posta bülteni (blog bülteni haber için gitmez).
- Haber sitelerinin görselleri (telifli). Her habere yazılı, Kurozen tarzı kapak sayfanın kendisinde çizilir.
- Ana sayfada haber şeridi (sonra istenirse).
- Demo (GitHub Pages) sürümünde haber: blog gibi yalnızca canlı sitede çalışır.

## Kaçınılacaklar (bunlar olursa iş başarısız sayılır)

- Kaynakta olmayan bilgi, uydurma fiyat ya da tarih; söylentinin kesin bilgi gibi yazılması.
- Haber metninin kaynaktan kopyalanması.
- "Rule the dark." sloganının haberlerde geçmesi.
- Anahtarsız ya da sahte anahtarla siteye yazılabilmesi; anahtarın repoya, sohbete ya da koda girmesi.

## Kısıtlar

- Barındırma: Natro cPanel / LiteSpeed, önünde Cloudflare. Mevcut PHP API (`server/api`) ve `records` tablosu kullanılır.
- Haber gövdesi blogun Markdown alt kümesiyle yazılır ve aynı güvenli ayrıştırıcıyla çizilir (sayfaya HTML gitmez).
- Bağlantılar yalnızca `https://`.
- Zamanlanmış görev kendi oturumunda çalışır; anahtar ortamın ağ sırlarına kaydedilir ve vekil sunucu tarafından
  `kurozen.tr` isteklerine başlık olarak eklenir. Anahtar değeri Claude'a görünmez.

## Yaklaşımlar

1. **Claude yazar (seçildi).** Zamanlanmış görev her gün haber yazıp siteye gönderir. Metin bizim, sitede kalır, arama
   motorları için değerli. Bedeli: her çalışma Claude kullanım hakkından yer; görev kapanırsa akış durur.
2. **Kaynaklardan çeker.** Sunucu RSS akışlarından başlık ve kısa özet toplar. Ücretsiz ve kendi kendine çalışır, ama
   metin bizim değil ve okuyucu habere gitmek için siteden çıkar. Sahip istemedi.
3. **Sunucu Claude API'sini çağırır.** `config.php`'ye API anahtarı gerekir, ayrı ücretlendirme açılır. Sahibin
   istediği "Claude yazsın"ı karşılar ama kurulumu ağır; gerekmedi.

## Kararlar (sahibin onayladığı tasarım)

- Yer: `/haberler/`, menüde Daha Fazla altında ve footer'da; yalnızca canlı sitede.
- Her haber: başlık, kısa özet, gövde, "Bu ne demek?" paragrafı, kaynak bağlantıları, etiket (Ekran Kartı, İşlemci…).
- Görsel yok; yazılı Kurozen kapağı otomatik.
- Panelde gizle / yayına al / sil; aynı haber iki kez girmez.
- Günde 3–5 haber, doğrudan yayına.

## Yapanın kararları (sahip sormadı, uygulayıcı karar verdi)

- Saklama: `records` tablosunda `news` türü (blogdan ayrı, blog listesi ve bülteni etkilenmez).
- Uç noktalar: `news/ingest` (anahtarla, toplu), `news/ping` (anahtar denemesi, yazmaz), `news/list`, `news/post`,
  panel için `admin/news`, `admin/news-status`, `admin/news-delete`, `admin/news-key`.
- Günlük üst sınır: son 24 saatte en çok 12 haber (anahtar çalınsa bile site haberle doldurulamaz).
- Her haberin altında: "Kaynaklardaki bilgilerden yapay zekâ yardımıyla Türkçe özetlendi; ayrıntı için kaynağa bak."
  (yanlış bir ayrıntıda okuyucuyu kaynağa yönlendirir, dürüsttür).
- Zamanlanmış görev: her gün İstanbul saatiyle 10:47'de, her seferinde yeni oturum.
