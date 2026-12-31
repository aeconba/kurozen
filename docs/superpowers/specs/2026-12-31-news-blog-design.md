# Kurozen News&Blog: haber görselleri, birleşik sayfa, haber etkileşimi (v0.36)

## Amaç ve neden

Sahip, KurozenNews kapaklarını "çok sıradan" buldu ve haberin içeriğine uygun görsel istedi. Ayrıca blog ile
KurozenNews'in tek sayfada, "Kurozen News&Blog" başlığıyla birleşmesini ve giriş yapan üyelerin haberleri beğenip
beğenmeyebilmesini ve yorum yapabilmesini istedi. Amaç, içerik bölümünü tek bir canlı yer haline getirmek ve üyelerin
etkileşimini artırmak. Sayfa tasarımını ve kullanışlılığını sahip bize bıraktı.

## Hedefler

1. **Haber görseli:** bir haberin konusu olan ürünün **resmi üretici görseli** (markanın kendi sitesindeki basın
   odası ya da ürün sayfası) haberin kapağı olur, altında "Görsel: <marka>" yazar. Görsel yoksa bugünkü çizilmiş
   Kurozen kapağı kalır. Panelde görsel tek tıkla kaldırılır.
2. **Birleşik sayfa:** `/blog/` adresi "Kurozen News&Blog" olur: sekmeler **Tümü · Haberler · Blog**, seçili sekmenin
   konu filtreleri, "Tümü"de en yeni içerik büyük, ardından "Son Haberler" ve "Blog Yazıları" bölümleri.
3. **Haber etkileşimi:** giriş yapan üye haberi beğenir ya da beğenmez (ikisinden biri, geri alınabilir) ve yorum yazar.
   Yorumlar blogdaki gibi yönetici onayından sonra görünür; onaylanınca yazana e-posta gider.

## Hedef olmayanlar

- Haber sitelerinin (TechPowerUp, Wccftech vb.) fotoğrafları: telifli, kullanılmaz.
- Yorumlara yanıt, yorum beğenisi, yorum düzenleme.
- Panelde blog ve haber sayfalarının birleştirilmesi (panelde Blog ve KurozenNews ayrı sayfalar olarak kalır).
- Bülten (blog e-posta bülteni) haberleri göndermez; değişmez.

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- Paylaşılmış linklerin kırılması: `/blog/<adres>/` ve `/haberler/<adres>/` aynı kalır; `/haberler/` yeni sayfaya yönlenir.
- Sitede olumsuz sayaç: beğenmeme sayısı ziyaretçiye gösterilmez, yalnızca panelde görünür.
- Haber sitelerinden ya da marka dışı kaynaklardan görsel girmesi: sunucu görselin bildirilen kaynağının bir marka
  alan adı olduğunu kontrol eder.
- Ziyaretçi bilgisinin üçüncü taraflara gitmesi: görsel bizim sunucumuza indirilip küçültülerek saklanır; başka siteden
  yüklenmez (hotlink yok).
- Hesap silinince üyenin haber yorumları ve tepkilerinin kalması.
- "Rule the dark." sloganının haberlerde görünmesi (değişmez kural).

## Kısıtlar

- Stack ve kalıplar mevcut kodla aynı: Next.js statik export, PHP API (`server/api`), `records` tablosu, `photos` tablosu
  ve `normalize_image` (en uzun kenar 1600 px).
- Haber ve blog yalnızca sunucu sürümünde; GitHub Pages demosunda gizli kalır (bugünkü gibi).
- KVKK aydınlatma/onay düzeni değişmez; yeni kişisel veri toplanmaz (yorum ve tepki zaten blogda var).
- Masaüstü menü 1280 px genişlikte taşmamalı.

## Yaklaşımlar

**Görsel nasıl gelir**
- (A) Görev görselin URL'sini yollar, sunucu indirir: sunucunun dışarıya istek atması (SSRF riski, hosting kısıtları).
- (B) Görev görseli kendisi indirir ve ham baytlarla yeni bir uca yollar (`news/image`), sunucu mevcut fotoğraf
  hattından geçirir. **Seçilen: B.** Sunucu dışarıya istek atmaz; mevcut, canlıda çalışan yükleme kalıbını (ham gövde,
  8 MB sınır, yeniden kodlama) kullanır; bildirilen kaynak alan adı sunucuda kontrol edilir.
- (C) Görseli haber gönderimine base64 gömmek: istek boyutu büyür (hostingin POST sınırı belirsiz). Elendi.

**Etkileşim nasıl saklanır**
- Blogdaki kalıp genelleştirilir: haber için `news-reaction` ve `news-comment` kayıtları; blogdaki `post-like`
  kayıtlarına `value` eklenir (değeri olmayan eski kayıt = beğeni). Ortak mantık tek bir yardımcı dosyada
  (`engage.php`); blogun canlıdaki verisi taşınmadan çalışmaya devam eder.

**Birleşik sayfa düzeni** (sahip bize bıraktı)
- (A) Tek kronolojik akış, tür rozetiyle. (B) Dergi düzeni: bölümler + sekmeler. **Seçilen: B** — haberler günlük,
  blog yazıları kalıcı rehberler; ayrı bölümler ikisini de görünür tutar, sekmeler tek türü tam listeler.

## Kararlar (sahip onayladı)

- Görsel yalnızca üreticinin resmi görseli; yoksa mevcut kapak (sahip "1. yolu yapalım" dedi).
- Sayfa adresi `/blog/`, başlık "Kurozen News&Blog"; `/haberler/` → `/blog/?tur=haberler` kalıcı yönlendirme.
- Menüde "Blog" yerine "News&Blog"; "Daha Fazla"daki KurozenNews kalkar; footer'da tek bağlantı.
- Haberde 👍 Beğen / 👎 Beğenmedim; beğeni sayısı herkese açık, beğenmeme yalnızca panelde.
- Yorumlar onaylı; panelde blog yorumlarıyla aynı listede "Haber" etiketiyle.
- Blog yazılarına da "Beğenmedim" eklenir (tutarlılık).

## Tasarım ayrıntıları

### Haber görseli
- `POST news/image?slug=<adres>&credit=<marka>&source=<https adres>`, gövde ham JPG/PNG/WebP, `X-News-Key` ile.
- `credit`: 1–40 karakter, marka karakterleri. `source`: https, ≤500 karakter, ana makinesi izinli üretici alan
  adlarından biri ya da alt alanı (sunucuda sabit liste: nvidia.com, amd.com, intel.com, samsung.com, asus.com, msi.com,
  gigabyte.com, asrock.com, corsair.com, kingston.com, crucial.com, micron.com, westerndigital.com, sandisk.com,
  seagate.com, lg.com, dell.com, hp.com, lenovo.com, acer.com, razer.com, logitech.com, logitechg.com, steelseries.com,
  hyperx.com, nzxt.com, lian-li.com, bequiet.com, arctic.de, coolermaster.com, thermaltake.com, sapphiretech.com,
  xfxforce.com, zotac.com, pny.com, sony.com, playstation.com, xbox.com, microsoft.com, nintendo.com, apple.com,
  qualcomm.com, mediatek.com, benq.com, aoc.com, viewsonic.com).
- Görsel herkese açık fotoğraf olarak saklanır (`owner = news:<id>`); haber kaydında
  `image {id, credit, source, width, height}`. Yeni görsel eskisinin yerine geçer, eski fotoğraf silinir.
- Kapakta: fotoğraf çerçeveyi doldurur, üstte okunabilirlik için koyu geçişle "KurozenNews — KONU" etiketi kalır;
  haber sayfasında görselin altında "Görsel: <marka>".
- Paylaşım (og:image) haberin görseli varsa o olur.
- Panel: haber satırında "Görseli Kaldır" (onaylı), haber silinince fotoğrafı da silinir.

### Birleşik sayfa
- `/blog/`: PageHeader "Kurozen News&Blog", kısa giriş. Sekmeler adres çubuğunda: `?tur=haberler|blog`, konu
  `?etiket=` (haber) / `?kategori=` (blog). Sekme ya da konu değişince adres güncellenir (geri tuşu çalışır).
- Tümü: en yeni içerik (haber ya da yazı) büyük kartta tür rozetiyle; "Son Haberler" (en fazla 6, "Tüm haberler"),
  "Blog Yazıları" (en fazla 6, "Tüm yazılar").
- Kartlarda beğeni ve yorum sayısı (sıfırsa gizli).
- Haber sayfası ve blog yazısının geri bağlantısı "Kurozen News&Blog"a döner (haberde `?tur=haberler`).

### Etkileşim
- `POST blog/react {postId, value}` ve `POST news/react {newsId, value}`; `value` = `like` | `dislike` | `none`.
  Yanıt `{likes, mine}`; `mine` = `like` | `dislike` | `null`. Giriş şart (401), yalnızca yayındaki içerik (404).
- `POST news/comment {newsId, text}`: 3–1000 karakter, onay bekler; yöneticiye bildirim; onaylanınca yazana e-posta
  (habere bağlantıyla).
- `GET news/post` yanıtı `likes`, `mine`, `comments` (yayında olanlar + üyenin bekleyen kendi yorumları) taşır;
  `news/list` her haber için `likes`, `comments` sayısı taşır.
- Panel: Blog → Yorumlar listesi iki türü birlikte gösterir ("Haber" / "Blog" etiketi, başlık); onay/gizle aynı.
  KurozenNews listesinde ve blog yazı listesinde beğeni, beğenmeme ve yorum sayıları.
- Hesap silinince `news-comment` ve `news-reaction` kayıtları da silinir; haber silinince tepkileri ve yorumları da.

## Builder'a kalanlar

Bileşen bölümlemesi, kopya metinlerin ince ayarı, kapaktaki geçiş yoğunluğu, boş durumlar, mobilde sekmelerin
kaydırılması.
