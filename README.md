# Kurozen Gear: demo web sitesi

Kurozen Gear için hazırlanmış, tıklanabilir ve çalışan bir **demo** site. Antalya içinde ikinci el bilgisayar sistemi ve
parça alım satımı için: ilanlar, "Sistemini sat" teklif akışı, telefonla giriş, teklif takibi ve yönetim paneli.

> **Bu bir demodur.** Veriler yalnızca ziyaretçinin tarayıcısında tutulur, e-posta ya da SMS gönderilmez, yönetim paneli korumasızdır.
> Canlıya almadan önce aşağıdaki "Canlıya geçmeden önce" bölümüne bakın.

## Çalıştırma

Node.js 20.9 veya üstü gerekir.

```bash
npm install
npm run dev          # http://localhost:3000
```

Diğer komutlar:

| Komut | Ne yapar |
| --- | --- |
| `npm run build` | Statik siteyi `out/` klasörüne üretir (sunucusuz demo; GitHub Pages bunu kullanır). |
| `npm run build:cpanel` | kurozen.tr için: siteyi PHP API'ye bağlı derler ve `server/api` klasörünü `out/api` içine kopyalar (`config.php` hariç). |
| `npm run test:api` | `DB_PASS` ortam değişkeniyle, PHP API'yi boş bir test veritabanına karşı uçtan uca dener. **Canlı siteye karşı çalıştırmayın**: kurulum yapar, hesap açar. |
| `npm run test:api:account` | `DB_PASS` ile, e-posta ayarlı test sunucusunda müşteri hesabını (kayıt, giriş, kod sınırları, kayıtların hesaba bağlanması) ve **her müşteri bildirim senaryosunun** e-postasını sahte SMTP'ye karşı dener. Yalnızca test veritabanında. |
| `npm run test:api:customers` | `DB_PASS` ile, e-posta ayarlı test sunucusunda hesap silmeyi, panelin Müşteriler listesini, yasaklamayı ve IP engelini dener. Yalnızca test veritabanında. |
| `npm run test:api:trust` | `DB_PASS` ile kontrol raporu doğrulamasını, gizli cihaz kaydını (seri no, aynı cihaz uyarısı) cihaz pasaportunu, satış kaydını, garanti taleplerini, satış sonrası e-postasını ve alıcı yorumlarını dener; seri numarasının herkese açık veriye sızmadığını kontrol eder. Yalnızca test veritabanında. |
| `npm run preview` | `out/` klasörünü http://localhost:4173 adresinde sunar. |
| `npm test` | Birim testleri (doğrulama, teklif/ilan iş kuralları, demo doğrulama kodu, örnek veri). |
| `npm run typecheck` | TypeScript kontrolü. |
| `npm run e2e` | Tarayıcıda uçtan uca test. Önce `npm run build` ve `npm run preview` çalışıyor olmalı; Playwright gerekir (`npm i -D playwright && npx playwright install chromium`). |

### Yayınlama (cPanel / paylaşımlı hosting)

`npm run build:cpanel` sonrası `out/` klasörünün **içeriğini** `public_html` içine yükleyin. `.htaccess` dosyası 404 sayfasını
ve önbellek başlıklarını ayarlar (gizli dosya olduğu için FTP istemcinizde görünür olduğundan emin olun). Site tamamen
statik olduğu için Vercel, Netlify veya Cloudflare Pages'e de olduğu gibi yüklenebilir.

### Sunucu kurulumu (yönetici hesapları, mesajlar, sayaçlar)

`api/` klasörü PHP 8 ve MySQL/MariaDB ile çalışır. Yönetici girişi, yöneticiler arası mesajlaşma, kullanıcı yönetimi
ilanların gerçek görüntülenme/favori sayıları, ilanlar, teklifler, ilgi bildirimleri ve parça talepleri buradan gelir. İlk kurulum bir kez yapılır:

1. cPanel → **MySQL Databases**: yeni bir veritabanı ve kullanıcı oluşturun, kullanıcıyı veritabanına
   **ALL PRIVILEGES** ile ekleyin. Güçlü bir şifre kullanın.
2. `public_html/api/config.sample.php` dosyasını aynı klasörde `config.php` adıyla kopyalayın (cPanel → File Manager →
   Copy) ve veritabanı adı, kullanıcı adı ve şifreyi yazın. Bu dosya depoya ve pakete hiç girmez; sonraki
   yüklemelerde üzerine yazılmaz.
3. Site HTTPS ile açılmalı (`secure_cookies` true kalmalı). SSL yoksa giriş çerezi tarayıcıda tutulmaz.
   **Cloudflare ile:** SSL/TLS modunu hostingde sertifika (cPanel AutoSSL) varsa **Full**, yoksa **Flexible** yapın;
   https yönlendirmesi için Cloudflare'de **Always Use HTTPS** açın, `.htaccess` içindeki satırları kapalı bırakın
   (Flexible + `.htaccess` yönlendirmesi sonsuz döngü yapar). API, ziyaretçi adresini Cloudflare'in
   `CF-Connecting-IP` başlığından alır (yalnızca Cloudflare adreslerinden gelirse).
4. `https://kurozen.tr/api/setup.php` adresini açın. Formda `config.php`'deki veritabanı şifresini doğrulama için
   girin, iki yönetici hesabının kullanıcı adını ve **geçici** şifresini belirleyin. Tablolar otomatik oluşur.
5. Kurulum bitince `api/setup.php` dosyasını silebilirsiniz (hesap varken zaten çalışmaz).
6. Her yönetici `/yonetim/` adresinden geçici şifresiyle girer ve panel açılmadan önce kendi şifresini belirler.
   Yeni yöneticileri panelde **Kullanıcılar** sayfasından mevcut yöneticiler ekler; şifre sıfırlama da oradan yapılır.

Güvenlik: oturum `HttpOnly`, `SameSite=Strict` çerezle tutulur (12 saat, 2 saat hareketsizlikte biter). Şifreler
`password_hash` ile saklanır. Aynı kullanıcı adına 15 dakikada 5 hatalı denemede giriş kilitlenir. Tüm değiştiren
istekler aynı kaynaktan gelmek ve özel bir başlık taşımak zorundadır. Sayaçlar için IP adresi saklanmaz, gizli
anahtarla özetlenir.

**Sunucuda tutulanlar (cPanel derlemesi):** ilanlar, teklifler, ilgi bildirimleri, parça talepleri ve fotoğraflar
MySQL'de durur; iki yönetici de aynı verileri görür, panelden yayınlanan ilan herkese görünür. Yönetici değişiklikleri
anında gönderilir; başlıkta "Kaydediliyor…" / "Kaydedilemedi" görünür. İki yönetici aynı kaydı aynı anda değiştirirse
sonra gelen reddedilir ve sayfa güncel hâliyle yenilenir. Fotoğraflar sunucuda yeniden kodlanır (WebP, uzun kenar en
fazla 1600 px, konum gibi üst veriler silinir); teklif fotoğrafları herkese açık değildir.

**Müşteri hesapları (v0.13.0):** müşteri hesabı e-postayla çalışır; şifre yoktur. Siteyi gezmek için hesap gerekmez; teklif, ilgi, talep, favori gibi işlemler için gerekir (v0.34).
- **Kayıt ol** (`/kayit/`): ad soyad, e-posta ve cep telefonu, zorunlu kullanım koşulları onayı (önceden işaretli
  değil). Telefonun altında "numarana kod, reklam ya da kampanya mesajı gönderilmez, yalnızca ilanlar ve teklifler
  için seninle iletişime geçmek için kullanılır" notu yazar. Adrese 6 haneli kod gider; kod doğrulanınca hesap açılır.
- **Giriş yap** (`/giris/`): yalnızca e-posta; adrese giriş kodu gider. Kayıtlı olmayan adrese kod yerine "hesap
  bulunamadı, kayıt ol" e-postası gider (yanıt aynıdır, böylece hangi adresin kayıtlı olduğu anlaşılmaz).
- Başlıkta giriş yapmamış ziyaretçiye ayrı **Giriş yap** ve **Kayıt ol** düğmeleri, giriş yapmışa **Hesabım** görünür.
- Kurallar: kod 10 dakika geçerli, 5 yanlış denemede geçersiz olur, yeni kod 60 saniyede bir istenir; adres başına saatte
  5, IP başına saatte 20 kod. Veritabanında kodun kendisi değil özeti tutulur. Oturum `kz_customer` çereziyle 30 gün
  sürer (HttpOnly). Hesap, `config.php`'de `mail` bölümü varsa açıktır; yoksa giriş / kayıt sayfaları "şu an kapalı" der.
- **Üyelik zorunlu (v0.34):** sitede bir şeyle ilgilenmek, ilana tepki vermek ya da sistem satmak için üye olmak gerekir:
  teklif (Sistemini sat), ilgi bildirimi (İlgileniyorum, Görmeye Gel, Birlikte al), parça talebi, sistem talebi
  (Sistem topla, PC Sihirbazı, Sistemini Yükselt), favoriye ekleme, fiyat alarmı, ilana soru, blog beğeni ve yorumu.
  Giriş yapmamış ziyaretçi formun yerinde kısa bir "giriş yap" notu ve **Giriş yap** / **Kayıt ol** düğmeleri görür;
  girişten sonra aynı sayfaya döner. Sunucu da giriş yapmamış isteği 401 ile reddeder. Hesap sistemi kapalıysa
  (`config.php`'de `mail` bölümü yoksa) bu işlemler sitede yapılamaz; giriş sayfası e-posta ayarının gerektiğini ve
  iletişim bilgilerinden ulaşılabileceğini söyler. Ad ve telefon hesaptan gelir, formda değiştirilebilir;
  gelişmeler hesabın e-postasına gider. Daha önce eklenmiş bir favoriyi kaldırmak için giriş gerekmez.
- Hesap açılınca, bu adresle daha önce doğrulanmış hesapsız kayıtlar hesaba bağlanır.
- **Hesabım → profil:** ad, e-posta, telefon; ad ve telefon düzenlenebilir. E-posta bildirimleri tek kutuyla kapatılıp
  açılır (giriş kodları her zaman gelir). Ayrı bir e-posta doğrulama bölümü yoktur, çünkü adres kayıtta doğrulanır.
- **Hesabı silme (v0.14.0):** Hesabım'da Çıkış yap'ın altında **Hesabımı kalıcı olarak sil**. Pencere neyin silineceğini
  anlatır; **Silme kodunu gönder** düğmesi 10 saniye geri sayar, sonra adrese silme kodu gider; kod girilince hesap
  silinir. Ad, e-posta, telefon, oturumlar, fiyat alarmları ve iletişim tercihleri silinir; teklif ve talepler işlem
  geçmişi için "Silinmiş müşteri" adıyla, telefonsuz kalır. Aynı adresle yeniden kayıt olunabilir. Yalnızca canlı
  sitede vardır (önizleme derlemesinde düğme görünmez).
- v0.12 ve öncesinin telefonla açılmış oturumları geçersizdir; müşteriler bir kez e-postayla kayıt olur.
- v0.34'ten önce hesapsız bırakılmış kayıtların **takip bağlantıları** (`/hesabim/teklif/?id=…&k=…`,
  `/hesabim/sistem/?id=…&k=…`) çalışmaya devam eder; yeni kayıtlar hesaba bağlanır ve Hesabım'dan açılır. Satıcı yönetici
  dahili notlarını görmez. Formlar IP başına günlük sınırlıdır.

**Müşteriler sekmesi (v0.14.0, yalnızca canlı site):** panelde Müşteriler grubunun altında (kısayol `G C`). Dört sayaç
(kayıtlı, şu an online, hesabını silen, yasaklı), ad / e-posta / telefonla arama, durum filtresi ve bütün müşterilerin
kayıt bilgileriyle listesi. "Online" son 5 dakikada sitede görülen demektir. Müşteriye tıklayınca kayıt, son giriş, son
görülme ve siteyle bütün etkileşimleri (teklif, ilgi, parça ve sistem talebi, fiyat alarmı) ilgili sayfaya bağlantıyla
görünür. Hesabını silenler listede adsız ve adressiz "Silinmiş hesap" olarak kalır.
- **Yasakla:** açık oturumları kapatır; o e-posta ve telefon numarası (yalnızca özetleri tutulur) bir daha kayıt ve
  giriş yapamaz. **Yasağı kaldır** ile geri alınır.
- **IP'yi engelle** (son çare): müşterinin son bağlantısından siteye erişim 1, 7, 30 gün ya da süresiz engellenir.
  Aynı IP'yi mobil hat, ev ya da iş yeri ağı yüzünden başka müşteriler de paylaşıyor olabilir; panel bunu uyarır.
  Yönetim paneli ve giriş yapmış yöneticiler engelden etkilenmez. IP'nin kendisi değil özeti tutulur.
- Yasak, yasak kaldırma, IP engeli ve hesap silme işlem geçmişine yazılır.

**SMS (yalnızca yöneticiler):** v0.13.0'dan beri müşterilere SMS gönderilmez; müşteri telefonu yalnızca iletişim içindir.
NetGSM bilgileri `config.php`'de varsa ve **SMS** anahtarı açıksa yalnızca yönetici bildirimleri (yeni teklif, yeni ilgi
vb.) SMS ile gidebilir. Anahtar varsayılan kapalıdır; kim, ne zaman değiştirdi panelde görünür.

### Bildirimler (SMS ve e-posta)

Bildirimler isteğe bağlıdır; `config.php` içine ilgili bölüm eklenene kadar hiçbir mesaj gönderilmez.
Örnek bölümler `config.sample.php` dosyasında yorum satırı olarak durur. Gizli bilgiler (NetGSM şifresi, SMTP şifresi)
yalnızca `config.php`'ye yazılır; panelde görünmez, kimseyle paylaşılmamalıdır.

**Ayarlar sayfası (`/yonetim/ayarlar/`, kısayol G A):** gizli olmayan her şey buradan yönetilir:
- **İletişim:** WhatsApp numarası (905xxxxxxxxx) ve Google değerlendirme bağlantısı (yalnızca `g.page`,
  `search.google.com`, `maps.app.goo.gl` gibi Google adresleri kabul edilir). Boş bırakılan bilgi sitede hiç görünmez:
  WhatsApp düğmeleri ilan sayfasında ve İletişim'de, "Google'da değerlendir" footer'da ve form başarı ekranlarında çıkar.
- **SMS:** durum, aç/kapat anahtarı, günlük üst sınır.
- **E-posta:** durum (ayarlı mı, hangi yolla), gönderen adres, "Müşterilere e-posta gönder" anahtarı (varsayılan kapalı),
  saatlik üst sınır ve **Test e-postası gönder** düğmesi (kendi bildirim adresinize gider).
- **Bildirimler:** aşağıdaki her olay için SMS ve e-posta ayrı ayrı açılıp kapatılır.
- **Son gönderimler:** son 50 gönderim (olay, kanal, sonuç; ileti metni ve alıcı adresi tutulmaz).

| Olay | Kime | SMS | E-posta |
| --- | --- | --- | --- |
| Teklif alındı | Satıcı | kapalı | açık |
| Teklif: bilgi istendi / fiyat teklifi hazır / kabul edildi / olumlu sonuçlanmadı | Satıcı | açık | açık |
| İlgi bildirimi alındı | Ziyaretçi | kapalı | açık |
| Parça talebi alındı | Talep sahibi | kapalı | açık |
| Aranan parça bulundu | Talep sahibi | açık | açık |
| Fiyat alarmı: fiyat düştü | Alarmı kuran | açık | açık |
| Fiyat alarmı: ilan satıldı | Alarmı kuran | kapalı | açık |
| Görme zamanı önerildi / onaylandı | İlgi bildiren | açık | açık |
| Rezerve ilan yeniden satışta | İlan rezerveyken ilgi bildiren | açık | açık |
| Sistem topla: talep alındı | Talep sahibi | kapalı | açık |
| Sistem topla: öneri hazır | Talep sahibi | açık | açık |
| Yeni teklif / yeni ilgi / yeni parça talebi / yeni sistem talebi | Yöneticiler | kapalı | açık |
| Satıcı bilgi isteğini yanıtladı / fiyat teklifine karar verdi | Yöneticiler | kapalı | açık |

Tablodaki müşteri satırlarının SMS sütunu v0.13.0'dan beri etkisizdir: müşterilere yalnızca e-posta gider (hesabın
adresine ya da doğrulanmış adrese). Kayıt ve giriş kodu e-postaları bu tablonun dışındadır; e-posta ayarlıysa her
zaman gider, "Müşterilere e-posta gönder" anahtarından ve saatlik üst sınırdan etkilenmez. "Aranan parça bulundu" kendiliğinden gitmez:
yönetici **Parça talepleri** sayfasında eşleşen ilanın yanındaki **Haber ver**'e basar (aynı talep–ilan için bir kez;
e-postayla). Yönetici SMS'leri, **Kullanıcılar** sayfasında cep telefonunu yazan ve
"Yeni kayıtlar için bana bildirim gönder" kutusunu işaretleyen yöneticilere gider.

"Fiyat alarmı: fiyat düştü", yönetici yayındaki ya da rezerve bir ilanın fiyatını düşürüp kaydedince gider: alarmın
kurulduğu fiyatın altına inen her alarma bir kez (hesabın e-posta adresine ya da doğrulanmış e-posta
adresine). Satılan, gizlenen ya da taslaktaki ilan için gönderilmez. Alarmlar `price_alerts` tablosunda durur; numara
ve e-posta kişisel veridir, yalnızca bu bildirim için kullanılır ve alarm kaldırılınca silinir.
İlan satılınca, gizlenince ya da silinince o ilanın alarmları kapanır; satıldıysa alarm sahibine (doğrulanmış e-posta
adresi varsa) "ilan satıldı" iletisi gider.

"Görme zamanı önerildi / onaylandı", yönetici **İlgi bildirimleri** sayfasında bir zamanı onaylayınca ya da başka bir
zaman önerince gider (hesabın ya da doğrulanmış adresin e-postasına; buluşma yeri **Ayarlar →
Buluşma**'da yazılıysa iletide yer alır). "Rezerve ilan yeniden satışta", rezerve bir ilan yeniden yayına alınınca,
ilan rezerveyken ilgi bildirmiş olanlara bir kez gider. "Sistem topla: öneri hazır", yönetici **Sistem
talepleri** sayfasında öneriyi gönderince (ya da değiştirip yeniden gönderince) gider.

**NetGSM:** NetGSM'de bir hesap açıp gönderici adı (başlık) onaylatın, API kullanıcısı / şifresi oluşturun. Sonra
`config.php` içine şunu ekleyin (değerleri kendiniz yazın, kimseyle paylaşmayın):

```php
'sms' => [
    'provider' => 'netgsm',
    'usercode' => '…',      // NetGSM kullanıcı kodu
    'password' => '…',      // API şifresi
    'header' => '…',        // onaylı başlık, NetGSM'de göründüğü gibi
    'daily_limit' => 300,   // günlük üst sınır
    'otp_package' => false, // OTP paketi varsa true
],
```

SMS'ler yalnızca yöneticilere gider. Mesaj metni veritabanına yazılmaz; **Genel bakış** yalnızca gönderim sonucunu
gösterir. NetGSM API'si canlı hesapla denenmeden yazıldı: ayarı yaptıktan sonra **Kullanıcılar**'da kendi numaranızı
yazıp bir yönetici olayını açarak deneyin; gelmezse panelde "SMS gönderilemedi" ve hata kodu görünür.

**E-posta:** iki yol var; gönderen adres sitenin alan adında olmalı.

```php
// 1) Barındırmanın kendi postası (en kolay):
'mail' => ['transport' => 'mail', 'from' => 'bildirim@kurozen.tr'],

// 2) SMTP (cPanel → E-posta Hesapları'nda bir kutu açın; teslim oranı daha iyi):
'mail' => [
    'transport' => 'smtp',
    'host' => 'mail.kurozen.tr',   // cPanel → Connect Devices sayfasındaki giden sunucu
    'port' => 465,                 // 465 = ssl, 587 = tls
    'secure' => 'ssl',             // 'ssl' ya da 'tls'
    'user' => 'bildirim@kurozen.tr',
    'password' => '…',             // posta kutusunun şifresi: yalnızca buraya yazın
    'from' => 'bildirim@kurozen.tr',
],
```

cPanel → **Email Deliverability** sayfasında SPF ve DKIM kayıtlarının "Valid" olduğundan emin olun (Cloudflare
kullanıyorsanız önerilen kayıtları Cloudflare DNS'e ekleyin), yoksa e-postalar spam'e düşer. Ayarı yaptıktan sonra
**Ayarlar → Test e-postası gönder** ile deneyin; hata olursa **Son gönderimler**'de görünür. SMTP sunucusuna
ulaşılamasa bile kayıtlar kaydedilir, yalnızca gönderim "başarısız" diye yazılır. Her yönetici bildirim adresini
**Kullanıcılar** sayfasındaki "Bildirim e-postan" kutusundan kendisi girer. E-postalarda kişisel bilgi yoktur: kayıt
numarası ya da ilan başlığı, ilanın herkese açık fotoğrafı, fiyatı ve bağlantı. Saatlik üst sınır varsayılan 60'tır
(Ayarlar'dan düşürülebilir).

**Yönetici bildirimleri (v0.33):** Müşterinin sitede yaptığı her işlem yöneticilere e-postayla bildirilir: yeni
teklif, satıcının yanıtı ve fiyat kararı, ilgi ve birlikte alım isteği, parça talebi ve talebin geri çekilmesi, sistem
talebi, garanti talebi, ilana soru, blog yorumu, **yeni üye kaydı**, **fiyat alarmı kurulması**, **alıcının satışı
onaylaması**, **yeni ürün yorumu** ve **müşterinin hesabını silmesi**. Yönetici e-postalarında müşterinin adı, adresi ya
da numarası yazmaz; kim olduğu panelde görünür. Her biri **Ayarlar → Bildirimler**'den ayrı ayrı kapatılabilir.
Gelmiyorsa: Kullanıcılar sayfasında "Bildirim e-postan" dolu ve "Yeni kayıtlar için bana bildirim gönder" işaretli mi, Ayarlar'daki **Test
e-postası gönder** geliyor mu ve **Son gönderimler** listesinde gönderim "gönderildi" mi diye bakın; geldiyse spam
klasörünü kontrol edin.

**E-posta tasarımı (v0.33):** Bütün e-postalar aynı şablonu kullanır (`server/api/lib/messages.php`): gri zeminde
üstte logo ve KUROZEN GEAR yazısı, altında yuvarlak köşeli beyaz kart (gerekirse küçük üst başlık, başlık, metin, bilgi
satırları ve tek bir siyah düğme; altında "Düğme açılmazsa" bağlantısı), kartın altında ortalı altbilgi. Logo kendi koyu
karosuyla tek bir görseldir (`public/brand/mail-logo.png`): Gmail'in karanlık modu e-postanın renklerini ters çevirir
ama görselleri çevirmez, eski koyu şeritteki beyaz logo bu yüzden kayboluyordu; karo hem açık hem karanlık modda
görünür (eski `mail-mark.png` önceden gönderilmiş e-postalar için yerinde kalır).

**Bildirimdeki önizleme:** Her e-postanın kısa bir önizleme satırı vardır, arkasından görünmez boşluk gelir; telefon
bildiriminde ve gelen kutusunda konu altında yalnızca bu satır görünür, logo yazısı ve başlık tekrar etmez. Giriş,
kayıt ve hesap silme kodu konu satırında yazar: "Giriş kodun: 123456", önizlemede "10 dakika geçerli. Kodu kimseyle
paylaşma." İlanla ilgili e-postalarda (ilgi, görme zamanı, fiyat düştü, satıldı,
yeniden satışta, parça bulundu) ilanın kartı görünür: ilk herkese açık fotoğrafı, başlığı, fiyatı (düştüyse eski fiyat
çizili) ve Satıldı / Rezerve rozeti. Sistem önerisi e-postasında önerilen ilanlar küçük fotoğraflı satırlar olarak
listelenir. Fotoğraflar `/api/?r=photos/card&id=…` adresinden 640x480 JPEG olarak kırpılıp önbelleğe alınır
(GD yoksa özgün fotoğraf gönderilir); bu adres yalnızca herkese açık ilan fotoğraflarını verir, satıcı fotoğrafları
404 döner. Her e-postanın düz metin sürümü de gönderilir.

**Müşteri e-postası:** **Ayarlar → Müşterilere e-posta gönder** açılınca hesabıyla giriş yapmış müşterilere
tekliflerinin, taleplerinin, ilgilendiği ilanların ve fiyat alarmlarının gelişmeleri e-postayla gider (adres kayıtta
kodla doğrulandığı için ayrıca doğrulama bağlantısı gerekmez). Formlarda ayrı bir e-posta kutusu yoktur: girişliyse
"Gelişmeleri … adresine e-postayla bildireceğiz" yazar, değilse giriş / kayıt bağlantıları çıkar. Her müşteri
e-postasında bildirimleri durdurma bağlantısı vardır; **Hesabım → E-posta bildirimleri**'nden de kapatılabilir.
v0.12'den kalan `/e-posta/?t=…` doğrulama bağlantıları çalışmaya devam eder.

Başkasının adresini yazan biri o adrese bildirim gönderemez: adres sahibi bağlantıya basmadıkça hiçbir şey gitmez.

**Fiyat teklifi ve rezerve:** teklif incelemesinde **Fiyat teklifi ver** seçilip tutar yazılınca satıcı teklif
sayfasında tutarı görür ve **Teklifi kabul et** ya da **Reddet** der (reddederken not bırakabilir); karar yöneticilere
e-postayla bildirilir ve teklif geçmişinde görünür. Tutarın cihaz görülüp test edildikten sonra kesinleşeceği satıcıya
yazılır. Fiyatta telefonda anlaşıldıysa **Kabul et** ile doğrudan kapatılabilir. İlanlar **Rezerve** durumuna alınabilir:
ilan sitede kalır, "Rezerve" etiketi ve fiyatı görünür, ziyaretçi "Sıraya gir" ile ilgisini bırakır. Yayındaki bir
ilanın düzenleme sayfasında, ona uyan açık parça talepleri "Bu ilanı arayanlar" kutusunda listelenir.

**Eski tarayıcı ilanları:** sunucu öncesinde panelden bu tarayıcıya eklenmiş ilanlar varsa, yönetim **Genel bakış**
sayfasının üstünde "Bu tarayıcıdaki ilanlar" kutusu çıkar ("Sunucuya aktar"); ilanlar **taslak** olarak aktarılır, kontrol
edip yayına alırsınız. Örnek ilanlar ve demo teklifleri aktarılmaz.

**Paylaşım önizlemesi ve Google:** bir ilan bağlantısı (WhatsApp, Instagram, Telegram, X) paylaşıldığında ilanın
başlığı, fiyatı ve 1200×630 bir banner görünür: solda logo, kategori, başlık, fiyat (satıldıysa "SATILDI"), sağda ilanın
ilk fotoğrafı (okunamazsa logolu sade bir kart). `.htaccess`, `/ilan/?id=…` ve `/sitemap.xml` isteklerini `api/share.php`'ye
yönlendirir; site haritasında yayındaki ilanlar da yer alır. Yalnızca yayındaki ve satılan ilanlar anlatılır; taslaklar,
teklifler ve talepler asla. Banner'lar web kökü dışındaki `kurozen-cache` klasöründe saklanır, ilan değişince yenilenir.
Yazı tipleri (Montserrat, Inter) SIL Open Font License ile `api/lib/assets` içindedir. WhatsApp önizlemeleri kendi
önbelleğinde tutar; daha önce paylaşılmış bir bağlantının görseli bir süre eski kalabilir.

### Güvenlik sayfası (iki adımlı giriş, yedek, işlem geçmişi)

Yönetimde **Ekip → Güvenlik** sayfası (kısayol `G V`):

- **İki adımlı giriş.** Her yönetici kendi hesabı için açar: Google Authenticator, Microsoft Authenticator gibi bir
  uygulamayla QR kod okutulur, uygulamanın 6 haneli koduyla onaylanır. Açılınca 8 **yedek kod** bir kez gösterilir
  (kopyala / indir); her biri bir kez çalışır. Sonraki girişlerde şifreden sonra kod istenir. Kod 30 saniyede bir değişir,
  aynı kod iki kez kabul edilmez. Yanlış kodlar hatalı giriş sayılır: 15 dakikada 5 hatada hesap kilitlenir (şifreyi
  yeniden girmek hakları sıfırlamaz). Telefonunu kaybeden yöneticinin iki adımlı girişini başka bir yönetici
  **Kullanıcılar** sayfasından sıfırlar (kendi hesabınızı oradan sıfırlayamazsınız). Kapatmak için şifre istenir.
  Panelde müşteri bilgileri olduğu için iki yöneticinin de açması önerilir.
- **Veri yedeği.** İlanlar, teklifler, parça talepleri ve ilgi bildirimleri tek JSON dosyası olarak iner; şifre yeniden
  sorulur, saatte en fazla 10 kez. Fotoğraflar dahil değildir, tam yedek için cPanel yedeklemesi açık kalmalı. Dosyada
  müşteri telefonları vardır: güvenli yerde saklayın, paylaşmayın.
- **İşlem geçmişi.** Yönetici girişleri, ilan / teklif / talep ekleme-değiştirme-silme (durum ve fiyat değişiklikleri
  özetiyle), kullanıcı işlemleri, şifre ve iki adımlı giriş sıfırlamaları, SMS anahtarı, "parça bulundu" SMS'leri ve
  yedek indirmeleri kim, ne zaman yaptı diye listelenir. IP adresi açık yazılmaz (özetlenir); kayıtlar 365 gün tutulur.

**Bot koruması (Cloudflare Turnstile, isteğe bağlı):** Cloudflare panelinde **Turnstile → Add widget** ile `kurozen.tr`
için site anahtarı ve gizli anahtar alın, `config.php`'ye `'turnstile' => ['site_key' => '…', 'secret' => '…']` yazın.
Teklif, ilgi bildirimi, parça talebi, kayıt ve giriş formları doğrulama ister; Cloudflare çoğu ziyaretçiye hiçbir şey
göstermez, şüphelendiğinde tek tıklık kutu çıkar. Anahtar yokken formlar yalnızca IP sınırlarıyla korunur. Cloudflare'in
doğrulama sunucusuyla canlı olarak denenmedi: anahtarları girdikten sonra bir parça talebi gönderip deneyin.

**Güncelleme:** yeni paketi yüklerken `api/config.php` dosyasının üzerine yazmayın (pakette zaten yok). Tablolar ilk
istekte kendiliğinden güncellenir.

**Testler:** `DB_PASS=… npm run test:api` (API), `DB_PASS=… npm run test:api:account` (hesap ve bütün müşteri
bildirimleri; `config.php`'de sahte SMTP'ye bakan `mail` bölümü), `DB_PASS=… npm run test:api:customers` (hesap silme,
Müşteriler listesi, yasak ve IP engeli; aynı `mail` bölümü, 60 sn beklemeler yüzünden birkaç dakika sürer), `DB_PASS=… SMS_LOG=… npm run test:api:sms` (SMS açık
sunucu; `config.php`'de `'sms' => ['provider' => 'log', 'file' => SMS_LOG]`, yalnızca PHP'nin yerel test sunucusunda çalışır) ve `DB_PASS=… npm run e2e:server` (tarayıcıda baştan sona; önce
`npm run build:cpanel`, test `config.php`'sini `out/api/` içine kopyalayıp `php -S 127.0.0.1:8090 -t out`). İkisi de
**yalnızca boş bir test veritabanında** çalıştırılır.

### Demo önizleme (GitHub Pages)

`.github/workflows/pages.yml`, her push'ta siteyi test edip https://aeconba.github.io/kurozen/ adresinde yayınlar.
İlk seferde GitHub'da **Settings → Pages → Build and deployment → Source: GitHub Actions** seçilmelidir. Site bir alt
klasörde çalıştığı için bu derleme `NEXT_PUBLIC_BASE_PATH=/kurozen` ile yapılır; kurozen.tr için gerekmez.

## Demoyu denemek

- **Kayıt / giriş:** `/kayit/` sayfasında herhangi bir adla, e-postayla ve 05xx numarasıyla deneme hesabı açılır
  (yalnızca bu tarayıcıda tutulur). `/giris/` sayfasında örnek tekliflerin olduğu demo hesabı **demo@example.com**
  kullanılabilir. Kod ekranda "Demo modu: e-posta gönderilmedi" kutusunda gösterilir. Telefonda ülke kodu varsayılan
  +90 Türkiye'dir, listeden değiştirilebilir.
- **Yönetim paneli:** `/yonetim/` → "Demo yönetici olarak devam et" (yalnızca sunucusuz demo derlemesinde; cPanel
  derlemesinde gerçek kullanıcı adı ve şifre istenir).
- **Sıfırlama:** Yönetim paneli genel bakış sayfasındaki "Demo verilerini sıfırla" ya da `/yasal/cerez/` sayfasındaki
  "Bu tarayıcıdaki site verilerini sil".

## Neler var

- **Marka:** slogan "Rule the dark." (`site-config.ts` → `slogan`) ana sayfada, giriş ekranında ve footer'da.
  İlk açılışta, sayfa yenilemede ve giriş / çıkışta yalnızca kelimesiz logo (koyu temada beyaz, açık temada siyah) kısa
  bir kalp atışı ritmiyle görünür ve sayfa hazır olunca kaybolur. "Hareketi azalt" ayarında logo sabit durur; ekran
  okuyucuya "Sayfa yükleniyor" / "Giriş yapılıyor" / "Çıkış yapılıyor" bildirilir. Kod: `src/components/splash.tsx`,
  `src/lib/splash.ts`.
- **Hesabım:** tek ekranda teklif kartları (gönderim tarihi, sistem özeti, kapak fotoğrafı, dört durum ayrı ikon ve
  renkle), duruma göre süzme, parça talepleri, profil (ad, e-posta, telefon; ad ve telefon
  düzenlenebilir), e-posta bildirimleri anahtarı (sunucu sürümünde, açıksa) ve çıkış. Teklif detayında bileşenler ve büyütülebilir fotoğraflar.
- **Sürüm:** footer'da "Sürüm v0.13.0". Tek kaynak `package.json` içindeki `version` alanıdır
  (`src/lib/version.ts`). Yalnızca hangi demo derlemesinin yayında olduğunu gösterir.
- **Yazı az, düzen sade (v0.30):** sayfa başlıklarının altında açıklama paragrafı yok (yalnızca yasal metinler, garanti,
  demo ve kategori tanıtım sayfaları açıklamalı); bölüm başlıklarının üstünde küçük etiket yok; form yardım yazıları
  kısa örnekler ("Örn. RTX 3060 12 GB"). KVKK onayları, aydınlatma bağlantıları ve kayıt sayfasındaki veri açıklaması
  olduğu gibi duruyor.
- **Şeffaf ilan fotoğrafları (v0.31):** arka planı şeffaf (dekupe) bir fotoğraf yüklendiğinde ilan kartında, ilan
  sayfasının galerisinde ve karşılaştırma / birlikte al ekranlarında koyu fotoğraf zemini kalkar; ürünün arkasında o
  an hangi tema açıksa sayfanın kendi rengi görünür. Fotoğraf yüklenince tarayıcıda küçük bir örnekle kontrol edilir
  (`src/lib/photo-alpha.ts`), şeffaf görsel kırpılmadan bütün gösterilir ve kenarlardan biraz boşluk bırakılır. Normal
  fotoğraflar eskisi gibi. Şeffaflık yüklemede korunur: WebP yazamayan tarayıcılarda (Safari) şeffaf görsel JPEG yerine
  PNG'ye çevrilir; sunucu 8 bit (paletli) PNG'leri de şeffaflığı koruyarak WebP'ye çevirir (önceden bu dosyalar boş
  kaydediliyordu).
- **İlan sayfası bölümleri (v0.32):** fotoğrafların altında bölümler alt alta açılır-kapanır başlıklar halinde:
  Açıklama (açık başlar), Teknik özellikler, Kontrol raporu, Cihaz geçmişi, Soru-Cevap, Nasıl satın alınır? (kapalı
  başlar). Üstteki bölüm sekmeleri ve dört öne çıkan bilgi kutusu yok. Kondisyon ve marka sağdaki kutuda yazdığı için
  özellik tablosunda tekrar edilmez. `#sorular` gibi bir bağlantıyla gelinince o bölüm açılır
  (`src/components/listings/detail-fold.tsx`).
- **Ana sayfa:** hero (bölge yazısı, arama altında örnek aramalar ve bilgi satırı yok), öne çıkan ilanlar (altında beş grup düğmesi: ikon, ad, kategori sayısı; onların altında popüler kategori kısayolları, telefonda yana kaydırılır), "Ne alacağını bilmiyor musun?" kutusu, tek satırlık 3 adımlı süreç, alıcı yorumları (varsa), SSS, footer. SSS `src/content/faq.ts` içinde; sunucu sürümünde demo sorusu yerine "bilgilerim nerede saklanıyor" cevabı çıkar.
- **Kategoriler:** altı grup altında 46 kategori (`src/lib/labels.ts` → `categoryGroups`):
  - Bilgisayarlar: hazır sistem, dizüstü, mini PC, All-in-One, iş istasyonu ve sunucu, monitör
  - Bilgisayar parçaları: ekran kartı, işlemci, anakart, RAM, depolama, güç kaynağı, kasa, soğutma, kasa fanı, ses kartı,
    ağ ve Wi-Fi kartı, yayın (capture) kartı, kablo ve adaptör, termal macun ve ped
  - Aksesuar ve çevre birimleri: klavye, mouse, kulaklık, mikrofon, hoparlör, web kamerası, mousepad, oyuncu koltuğu,
    oyuncu masası, monitör kolu ve stand, harici disk ve USB bellek, USB hub ve dock, yayın ekipmanı, UPS, yazıcı ve
    tarayıcı, grafik tablet, modem ve ağ, diğer aksesuar
  - Telefon ve tablet: telefon, tablet, akıllı saat
  - Konsol ve oyun: oyun konsolu, oyun kolu, VR gözlük, direksiyon seti
  - Diğer

  Her kategorinin özellik alanları `server/api/lib/attributes.json`, kontrol listesi `src/lib/inspection.ts`, ikonu
  `src/components/listings/category-tiles.tsx`, Instagram etiketleri `src/lib/instagram.ts` içinde.

  Sunucudaki karşılığı `server/api/lib/data.php` → `LISTING_CATEGORIES` (parça talebi bu listeye göre kabul edilir).
  Kategori kartlarında artık 3B çizim yok; fotoğrafı olmayan ilanda kategori ikonu görünür.
- **İlanlar:**
  - Arama: her kelime aranır, marka da dahil. Türkçe İ / ı farkı sorun çıkarmaz ("intel", "INTEL" ve "İntel" aynı sonucu verir).
  - Filtreler: grup ve kategori ağacı (birden çok seçilebilir), kondisyon, marka (çoksa aramalı liste), ürün bilgisi
    (kutulu / faturalı / garantili), fiyat aralığı, "yalnızca hemen alınabilenler" (rezerveleri gizler), satılanları gösterme.
  - Her seçeneğin yanında, diğer filtrelere göre kaç ilan kaldığı yazar.
  - Üstte grup kısayolları, sonuç sayısı, etkin filtre çipleri ("Tümünü temizle"), sıralama, ızgara / liste görünümü.
  - Filtreler adres çubuğuna yazılır, paylaşılabilir: `q`, `grup`, `kategori`, `durum`, `marka`, `ozellik`, `min`, `max`,
    `stok=hemen`, `satilanlar=1`, `sirala`. Örnek: `/ilanlar/?grup=aksesuar&marka=logitech&ozellik=kutulu`.
  - Detay sayfasında galeri, marka, kutu / fatura / garanti rozetleri, özellikler, "İlgileniyorum" formu, Instagram DM,
    bağlantı kopyalama.
  - **Ayrıntılı filtreler:** her kategorinin kendi alanları var (telefonda depolama, RAM, batarya sağlığı, IMEI kaydı;
    ekran kartında yonga, bellek, güç bağlantısı; dizüstünde işlemci, RAM, ekran, dokunmatik… toplam 25 kategori).
    Kategori seçilince filtre panelinde o kategorilerin ortak alanları çıkar: seçim listeleri, en az / en çok aralığı ve
    hazır çipler (ör. 16 GB, %90+), evet / hayır anahtarları. Adres çubuğunda `a.<alan>=` olarak durur, ör.
    `/ilanlar/?kategori=dizustu&a.ramGb=16-&a.touchscreen=1`. Bilgisi girilmemiş ilanlar o filtrede gösterilmez ve
    kaç tane olduğu yazar. Alanlar yönetimde ilan düzenleyicinin "Ayrıntılar" bölümünde girilir (hepsi isteğe bağlı) ve
    ilan sayfasının özellik tablosunda görünür.
  - **Fiyat geçmişi:** yönetici fiyatı düşürünce kartta ve ilan sayfasında 14 gün boyunca "Fiyatı düştü" rozeti ve
    üstü çizili önceki fiyat görünür. Önceki fiyatı sunucu kendisi hesaplar; fiyat artınca rozet kalkar.
  - **Favorilerde düşüş:** favoriye eklendiğinden beri fiyatı düşen ilanda "Eklediğinden beri ₺… düştü" yazar.
  - **Son baktıkların:** son 8 ilan ilanlar sayfasında, ana sayfada ve ilan sayfasının altında şerit olarak görünür.
  - **Karşılaştırma:** kartta ve ilan sayfasında "Karşılaştır" ile en fazla 3 ilan seçilir; altta çıkan çubuktan
    `/karsilastir/` sayfasına gidilir. Tabloda fiyat, kondisyon, marka, kategori ve ayrıntı alanları yan yana; farklı
    satırlar vurgulu.
  - **Fiyat alarmı (sunucu sürümü):** ilan sayfasında fiyatın altında "Fiyat düşerse haber ver". Müşteri e-postası
    açıksa ve giriş yapılmışsa tek dokunuşla kurulur, bildirim hesabın e-postasına gider; giriş yapılmamışsa "Fiyat
    alarmı için giriş yap" bağlantısı çıkar. Müşteri e-postası kapalıysa ve demo sürümde görünmez. Alarmlar Hesabım'da "Fiyat
    alarmlarım" altında listelenir ve kaldırılabilir. Son baktıkların, karşılaştırma ve favori fiyatları yalnızca
    tarayıcıda tutulur.
- **Görmeye gelme (v0.11.0):** **Ayarlar → Buluşma**'da günler ve saat aralıkları (Sabah / Öğle / Akşam) seçilirse
  ilan sayfasındaki ilgi formunda işaretsiz bir "Görmeye gelmek istiyorum" kutusu çıkar; ziyaretçi önümüzdeki günlerden
  en fazla üç seçenek işaretler. Yönetici **İlgi bildirimleri**'nde bir seçeneği onaylar ya da başka zaman önerir.
  Ziyaretçi durumu Hesabım → "İlgilendiğim ilanlar"da görür. Günler İstanbul saatine göre hesaplanır; hiçbir gün
  seçilmezse kutu görünmez. Saat ya da buluşma yeri uydurulmaz: yer metni boşsa hiç gösterilmez.
- **Takaslı teklif:** "Sistemini sat" formunda işaretsiz "Bir ilanla takas etmek istiyorum" kutusu; seçilince yayındaki
  ilanlardan biri seçilir. Fark (ilan fiyatı − fiyat teklifimiz) yalnızca fiyat teklifimiz hazır olunca, satıcı ve
  yönetici ekranında görünür; ilan satılır ya da kalkarsa ikisi de uyarı görür, fark gösterilmez.
- **Fotoğraf rehberi:** teklif formunun fotoğraf bölümünde hangi açılardan fotoğraf çekileceğini anlatan kısa liste.
- **Bana sistem topla:** `/sistem-topla/` formu (bütçe, kullanım amacı, oyunlar / programlar, monitör ve çevre
  birimleri işaretsiz, not). Yönetim → **Sistem talepleri** (kısayol G Y)'nde yönetici kısa bir öneri metni yazar ve en
  fazla altı ilan bağlar. Müşteri öneriyi Hesabım → "Sistem taleplerim"de (`/hesabim/sistem/`) görür. Sonradan satılan ilan "Satıldı" etiketiyle kalır, kaldırılan ilan görünmez.
  Forma ana sayfadaki "Ne alacağını bilmiyor musun?" kutusundan, ilanlar listesinin altındaki kutudan, mobil menüden
  ve footer'dan (Satış → Bana Sistem Topla) gidilir.
- **Mobil:**
  - Sayfa büyütme / küçültme kapalı (işletme sahibinin tercihi; `src/app/layout.tsx` → `viewport`, iOS için
    `src/lib/theme.ts`). Fotoğraflar tam ekran görüntüleyicide iki parmakla ya da çift dokunuşla yine büyütülebilir.
  - Telefonda yazı alanları 16 px, böylece iOS odaklanınca sayfayı büyütmez.
  - Filtreler ve diyaloglar alttan açılan panel olarak gelir; ilanlar telefonda iki sütun.
  - Galeride kaydırarak geçiş yapılır.
  - İlan sayfasındaki "İlgileniyorum" ve sihirbazdaki skor çubuğu altta sabit; sayfanın sonuna boşluk eklenir, footer'ın
    son satırı çubuğun altında kalmaz (`data-bottom-bar`, `src/app/globals.css`).
  - Sayfa başlıklarının arkasında kartal logosu yok.
  - Menü düğmesi logonun solunda; menü soldan kayarak açılır ve sayfanın tamamını kaplar (tablette 24 rem genişlik).
    En üstte belirgin "Giriş yap" / "Kayıt ol" kutusu (girişliyken "Hesabım"), altında yalnızca ana sayfalar; "Daha
    Fazla" bölümü yok, o sayfalar footer'da. Escape ya da arka plana dokunmak kapatır, açıkken sayfa kaymaz, odak menüde
    kalır. Telefonda üst çubukta ayrıca küçük bir "Giriş" düğmesi var.
  - Yönetim panelinde altta sekme çubuğu var: Genel bakış, Teklifler, İlanlar, Yeni ilan, Menü.
- **Sistemini sat:** e-postayla giriş (hesap yoksa kayıt) → teklif formu (tüm bileşen alanları, kullanım/arıza, kutu-fatura, beklenen fiyat,
  1-10 fotoğraf, JPG/PNG/WebP, dosya başına 10 MB) → özet → onay. Form taslağı otomatik kaydedilir.
- **Teklif takibi:** İnceleniyor / Bilgi bekleniyor / Fiyat teklifi verildi / Kabul edildi / Reddedildi; zaman çizelgesi,
  ek bilgi isteğine yanıt ve ek fotoğraf.
  - Sayfanın üstünde dört adımlı ilerleme çubuğu: Gönderildi → İnceleme → Fiyat teklifi → Sonuç. Şu anki adım
    işaretlidir; bilgi beklenirken sarı yanar, sıra satıcıdaysa "Sıra sende" yazar. Altta "Sırada ne var?" satırı bir
    sonraki adımı anlatır.
  - İnceleme sırasında reddedilen ya da tutar yazılmadan kabul edilen teklifte "Fiyat teklifi" adımı kesik çizgiyle atlanmış görünür.
  - "E-postayla da haber veririz" cümlesi yalnızca hesapla giriş yapılmışken çıkar.
  - Hesabım'daki teklif kartlarında aynı ilerleme dört ince çizgiyle görünür.
  - Kod: `src/lib/offer-progress.ts` (adımlar), `src/components/offers/offer-progress.tsx` (görünüm).
- **Yönetim paneli (demo):**
  - Genel bakış: sıradaki işler (en eski en üstte, bekleme süresiyle), teklif hattı, stok özeti, son hareketler.
  - Teklifler: durum sekmeleri, arama, tarih filtresi, sıralama; detayda önceki / sonraki teklif (J / K), Ara /
    WhatsApp / Kopyala, kabul / ret / bilgi isteme, hazır mesaj şablonları, beklenen tutara göre fark, satıcının
    görmediği dahili notlar.
  - İlanlar: durum sekmeleri, kategori ve sıralama, satırdan durum değiştirme, önizleme, kopyalama (taslak olarak),
    silme. Düzenleyicide marka (daha önce yazılanlar önerilir), "Kutusu var / Faturası var / Garantisi devam ediyor"
    kutuları; bunlar ilanlardaki marka ve ürün bilgisi filtrelerini besler. Ayrıca canlı kart önizlemesi, "Yayına hazır
    mı?" listesi, kaydedilmemiş değişiklik çubuğu, ⌘/Ctrl+S.
  - İlgi bildirimleri ve parça talepleri: bekleyen / dönüş yapılan sekmeleri, arama, hızlı iletişim.
  - Her yerden arama (⌘/Ctrl+K ya da /) ve klavye kısayolları (? ile liste; g + o/t/i/s/b/p ile sayfalar, n ile yeni ilan).
- **Görüntülenme ve favori sayısı:** her ilan için sekme oturumu başına bir görüntülenme ve favori sayısı tutulur. Favori
  sayısı 0'dan büyükse ilan sayfasında ve kartta herkese görünür; görüntülenmeyi yalnızca yönetici görür (ilan sayfası,
  yönetimdeki ilan tablosu, düzenleyici). Demo sürümde sayılar yalnızca o tarayıcıdaki olaylardan gelir; tüm
  ziyaretçileri saymak için sunucu gerekir. Örnek sayı uydurulmaz.
- **Favoriler:** ilan kartındaki ve detaydaki kalp ile kaydedilir, başlıkta sayısı görünür, `/favoriler/` sayfasında
  listelenir. Eklemek için giriş gerekir (v0.34); liste tarayıcıda tutulur, kaldırmak için giriş gerekmez.
- **Paylaş:** ilan detayında (ve yönetimde ilan düzenlerken) WhatsApp'ta paylaşma, bağlantı kopyalama, telefonun paylaşım
  menüsü ve Instagram için 1080×1350 gönderi görseli (fotoğraf, fiyat, öne çıkan özellikler, logo) indirme.
- **Instagram Stüdyosu (panel):** ilan düzenlerken üstteki görsel düğmesiyle açılır (kaydedilmiş ilan). **Tek görsel**:
  Hikâye 1080×1920, Gönderi 1080×1350 ya da Kare 1080×1080; **Vitrin** (büyük fotoğraf, başlık, fiyat, yan yana üç ana
  bilgi), **Teknik** (başlık, fiyat, küçük fotoğraf, ayrıntı tablosu), **Fiyat düştü** (son 14 günde fiyatı düşen,
  satılmamış ilanda: eski fiyat çizili, indirim oranı) ve **Satıldı** (v0.34; yalnızca satılan ilanda: soluk ürün
  fotoğrafı, büyük SATILDI yazısı, başlık ve "Benzerini arıyorsan DM at, bulunca haber verelim."; fiyat yazmaz, çünkü
  ilan fiyatı her zaman satış fiyatı değildir). Stüdyo uygun şablonla açılır: satılan ilan Satıldı, fiyatı yeni düşen
  ilan Fiyat düştü, diğerleri Vitrin; kaydırmalı gönderinin kapağı da buna göre seçilir. Kapak fotoğrafı
  seçilir; hikâyede üç fotoğraflı kolaj yapılabilir ve üst/alt kenar Instagram'ın düğmeleri için boş bırakılır.
  **Kaydırmalı gönderi**: kapak, teknik özellikler, kontrol raporu (varsa), fotoğraflar (kapak dışında fotoğraf varsa) ve
  iletişim slaytı.
  - **Her şey bir kez (v0.32):** başlık ve fiyat yalnızca kapakta (ve tek Teknik görselde). Sonraki slaytlarda ilan başlığı
    yerine yalnızca slaytın kendi başlığı var ("Teknik Özellikler", "Kontrol Raporu"); fotoğraflar slaytı kapak
    fotoğrafını tekrar etmez; iletişim slaytında soru, tek satır ve DM düğmesi var, logo ve adres yalnızca alt bilgide.
    Alt bilgide logo ve site adresi (gönderi zaten mağaza hesabında olduğu için Instagram adı tekrar yazılmaz).
  - **Özellikler tekrarsız:** ilan sayfası ve stüdyo aynı listeyi kullanır (`src/lib/listing-specs.ts`). Elle eklenen satır
    aynı parçayı anlatıyorsa (RAM yerine "Bellek", Depolama yerine "SSD" / "HDD", Güç yerine "Güç kaynağı") şablon alanının
    yerine geçer; "Kasa" satırı kasa formunu içine alır ("MAG FORGE 120A · Full Tower"); model yazılıysa "İşlemci markası"
    gösterilmez; şablon alanının değerini birebir tekrar eden elle eklenmiş satır düşer.
  - **Fotoğraflar:** şeffaf (dekupe) ürün fotoğrafı kırpılmadan, arkasında yumuşak ışık ve altında gölgeyle sahnede durur;
    normal fotoğraf çerçeveyi doldurur. Kapak fotoğrafı zemine yumuşakça erir.
  - **Görselde yalnızca ürün (v0.32.1):** kondisyon, garanti, kontrol raporu, kutulu / faturalı satırı ve etiketleri
    görsellerde yok; bunlar açıklama metninde ve ilan sayfasında kalır. Kontrol raporu slaytı kaydırmalı gönderide
    istenirse listeden çıkarılabilir.
  - **Pürüzsüz ışık:** zemin ışığı, dekupe fotoğrafın arkasındaki ışık ve fiyatın parıltısı piksel piksel hesaplanıp
    hafifçe titreştirilir (`src/lib/dither.ts`). Koyu, yavaş geçişler 8 bitte halka halka görünmez; Instagram
    sıkıştırmasından sonra da yumuşak kalır.
  - Zemin üstten hafif ışıklı siyah, kenarlarda karartma; arkada filigran yok. Görsellerde durum rozeti ve sayfa sayacı
    yok. Yalnızca demodaki örnek ilanlarda ÖRNEK İLAN, kampanya görselinde FİYAT DÜŞTÜ etiketi çıkar. Fotoğrafsız ilanda
    yazı ağırlıklı düzen çıkar; tablo satırları boş alanı dolduracak kadar büyür.
  - Altta düzenlenebilir **açıklama metni** (başlık, fiyat, ana bilgiler, garanti, rapor, "Antalya · elden teslim",
    ilan bağlantısı) ve kategoriye, markaya, modele göre en fazla 15 **etiket** hazırlanır; "Metni Kopyala" ile alınır
    (Instagram paylaşırken metni almaz). Telefonda görseller doğrudan paylaşım menüsüyle gönderilir. Görsellerde yalnızca
    ilanın kendi bilgileri, değiştirilmemiş logo ve site adresi bulunur; slogan kullanılmaz.
- **Bu parçayı arıyorum:** `/parca-talebi/` formu; ilanlarda sonuç çıkmayınca arama metniyle açılır. Talepler
  Hesabım'da görünür ve geri çekilebilir; yönetimde "Parça talepleri" sayfasında eşleşen yayındaki ilanlarla listelenir.
- **WhatsApp:** `site-config.ts` içindeki `whatsapp` alanına numara (`905xxxxxxxxx`) yazılınca ilan detayında ve iletişim
  sayfasında "WhatsApp'tan yaz" butonları kendiliğinden çıkar. Numara girilmediği için şu an gizli.
- **Kurozen kontrol raporu:** yönetici ilan düzenleyicide kategoriye göre önerilen test başlıklarını seçer (ya da
  kendi maddesini yazar), ölçülen değeri, sonucu (Sorunsuz / Not var / Sorunlu) ve isteğe bağlı test ekranı
  fotoğraflarını girer. Şablonlar yalnızca başlıktır; değer girilmeden hiçbir sonuç gösterilmez. Raporlu ilanlar kartta
  "Kontrol raporlu" rozetiyle çıkar, ilanlarda "Kontrol raporu var" filtresi vardır; ilan sayfasında rapor bölümü ve
  `/ilan/rapor/?id=` adresinde ilana QR kodla bağlanan yazdırılabilir (PDF kaydedilebilir) rapor sayfası bulunur.
- **Kurozen garantisi:** ilan düzenleyicide "1 ay garanti" (varsayılan) ya da "Garantisiz (olduğu gibi)". İlan
  sayfasında garanti satırı `/garanti/` sayfasına bağlanır: süre teslim gününden başlar; ayıplı veya kusurlu üründe
  onarım, değişim ya da geri alım; fikir değişikliği iadesi yok; yasal haklar saklıdır.
- **Cihaz pasaportu (yalnızca canlı sunucu):** düzenleyicideki "Cihaz bilgisi (gizli)" bölümünde seri numarası, alış
  tarihi, hangi tekliften alındığı ve not tutulur; bunlar ilan verisine girmez. Aynı seri numarası daha önce kayıtlıysa
  "Bu cihaz daha önce de bizdeydi" uyarısı çıkar. İlan sayfasındaki "Cihaz geçmişi" yalnızca seri numarasının son 4
  hanesini ve tarihleri (alındı, kontrol edildi, ilana çıktı, satıldı, geri döndü) gösterir; kimsenin kişisel bilgisi yer
  almaz. İlan silinse de cihaz kaydı geçmiş için saklanır.
- **Satış kaydı ve teslim tutanağı (yalnızca canlı sunucu):** ilan "Satıldı" olarak kaydedilince düzenleyicide
  "Satış kaydı" bölümü açılır: alıcının adı, telefonu, e-postası, satış fiyatı, teslim tarihi, garanti (1 ay ya da
  garantisiz), teslimde birlikte yapılanlar (çalışırken gösterildi, rapor incelendi, garanti anlatıldı), aksesuarlar ve
  panelde kalan not. Her satışa `KZ-S-2026-0001` biçiminde numara verilir. "Teslim tutanağını yazdır" iki imza alanlı,
  PDF kaydedilebilir bir tutanak açar (seri numarası panelde tam görünür). Satış kaydı sitede hiçbir yerde görünmez.
- **Satın aldıklarım (Hesabım):** satış kaydındaki e-posta bir hesaba aitse (ya da alıcı o adresle sonradan kayıt
  olursa) ürün Hesabım'da görünür: kalan garanti günü, "Teslim aldım, bilgiler doğru" onayı, kontrol raporu bağlantısı,
  "Sorun bildir" (açıklama + en fazla 4 fotoğraf, yalnızca garanti süresinde ve aynı anda tek açık talep) ve
  "Yorum yaz" (1–5 yıldız + metin, satış başına bir kez).
- **Garanti talepleri (panel):** `/yonetim/garanti/` sayfasında açık talepler önce gelir; durum (Alındı, İnceleniyor,
  Onarımda, Değişim yapılacak, Geri alım yapılacak, Garanti kapsamı dışında, Çözüldü) ve alıcıya not seçilip
  kaydedilince alıcıya e-posta gider ve Hesabım'da görünür. Yeni talep, Ayarlar'daki yönetici bildirimlerine düşer.
- **Teşekkür ve yorum e-postası:** satış kaydına e-posta yazılınca (teslim son 30 gün içindeyse) alıcıya bir kez
  "Bizi tercih ettiğin için teşekkürler" e-postası gider: satış numarası, ürün, garanti son günü ve "Ürünü yorumla"
  düğmesi. Düğme Hesabım'da o ürünün yorum formunu doğrudan açar. Alıcının o adresle hesabı yoksa e-posta aynı adresle
  hesap açmasını ister ("Hesap aç ve yorumla"); kayıt olunca satış hesabına kendiliğinden eklenir. Adres değişirse yeni
  adrese de bir kez gider; e-postalardan çıkmış adrese gitmez. Ayarlar'daki bildirimlerden kapatılabilir. Panelde
  gönderildiği an görünür.
- **Yorumlar ilan sayfasında:** yayımlanan alıcı yorumları ana sayfa ve Hakkımızda'nın yanında her ilanın altında da
  görünür (en fazla 3); o ilanı alan kişinin yorumu varsa en başta "Bu ürünü alanın yorumu" etiketiyle gelir.
- **Panel ve Hesabım aynı tarayıcıda:** yönetim paneline girişliyken sitede (Hesabım dahil) her zaman müşterinin kendi
  verisi görünür; panel verisi yalnızca `/yonetim/` sayfalarında yüklenir.
- **Hesap önerisi:** satış hiçbir hesaba bağlanmadıysa ve alıcının telefonu kayıtlı tek bir hesabın numarasıysa panel o
  hesabı (ad ve e-posta) önerir; "Bu hesaba bağla" adresi doldurup kaydeder. Telefon numaraları doğrulanmadığı için
  satış kendiliğinden bağlanmaz.
- **Satış sonrası e-postası:** teslimden 7 gün sonra hesabı olan alıcıya bir kez "Ürünün nasıl gidiyor?" e-postası
  gider (Ayarlar'daki bildirimlerden kapatılabilir). Zamanlanmış görev gerekmez: site trafiği olduğu sürece sunucu en
  fazla 10 dakikada bir bekleyen işleri yanıttan sonra çalıştırır.
- **Alıcı yorumları:** yalnızca satış kaydı olan alıcı yorum yazabilir. Yorumlar `/yonetim/yorumlar/` sayfasında
  onaylanınca ana sayfada ve Hakkımızda'da "Doğrulanmış alım" etiketiyle, adın kısaltılmış hâliyle (örn. "Ayşe K.")
  görünür. Yönetici yorumu yayımlar ya da gizler ama metnini ve puanını değiştiremez. Ortalama puan ancak 3 yorumdan
  sonra gösterilir; hiç yorum yoksa bölüm hiç görünmez. Hesap silinince yorumu da silinir.
- **Fiyat verisi ve ön değerleme:** ekran kartı ve işlemci modelleri bir "model anahtarıyla" eşlenir (RTX 3060 ile
  RTX 3060 Ti, i5-12400 ile i5-12400F, masaüstü RTX 3060 ile dizüstü RTX 3060 ayrı sayılır). Panelde teklif
  incelerken ve ilan düzenlerken "Fiyat verisi" bölümü (yalnızca canlı sitede) son 12 ayda aynı model için Kurozen'in
  ödediği fiyatları (kabul edilen teklifler), sattığı fiyatları ve kaç günde sattığını (satış kayıtları), şu an satışta
  olanları gösterir. Canlı sitede teklif formunda, aynı ekran kartlı en az 5 kabul edilmiş alış varsa "Ön değerleme"
  aralığı (ortadaki yarı, 500 ₺'ye yuvarlı) çıkar. Kaç alışa dayandığı, tekil fiyat, tarih ya da teklif bilgisi
  gösterilmez ve işlemciye göre daraltılmaz; böylece bir satıcıya ödenen fiyat, sonuçlar karşılaştırılarak
  çıkarılamaz. "Kesin teklif değildir" yazar. Veri yoksa hiçbir şey gösterilmez; dışarıdan fiyat alınmaz.
- **Uyumluluk (Sistem topla):** yönetici öneriye ilan seçerken ve müşteri öneriyi açtığında "Uyumluluk" bölümü
  parçaları ilan bilgilerinden kontrol eder: işlemci–anakart soketi, RAM–anakart bellek tipi, ekran kartı–güç kaynağı
  (yalnızca tablodaki kartlar için üreticinin önerdiği en az güç; `src/lib/compatibility.ts`), anakart–kasa boyutu,
  soğutucu–soket. İlanda bilgi yoksa ya da "Diğer" seçiliyse tahmin edilmez, "Kontrol edilemedi" yazar. Karşılaştırılacak
  iki parça yoksa bölüm hiç görünmez. Doğru sonuç için parça ilanlarında soket, bellek tipi, güç, form faktörü gibi
  ayrıntıları doldur.
- **Takasla yükselt:** yayındaki her ilanda "Takasla yükselt" bağlantısı teklif formunu o ilan takas için seçili
  açar (`/teklif-olustur/?takas=<ilan>`); satılmış ya da bilinmeyen ilan yok sayılır. Sistem önerisi sayfasında da
  "Eski sistemini teklif et" bağlantısı var.
- **Maliyet ve Raporlar (yalnızca canlı site, yalnızca yönetici):** ilan düzenlerken "Maliyet (gizli)" bölümüne alış
  maliyeti, ek masraf (tamir, parça, temizlik) ve not girilir. Bunlar ayrı bir tabloda (`listing_costs`) durur, ilan
  kaydına yazılmaz; sitede, cihaz pasaportunda, paylaşım sayfasında ve e-postalarda hiç görünmez. Cihaz bilgisinde
  kaynak teklif seçiliyse o teklifte ödenen tutar öneri olarak çıkar. Takastan gelen cihaz için 0 yazılabilir; boş
  bırakılan maliyet "bilinmiyor" sayılır. Yönetim → Raporlar (kısayol G F): bu ayın satışı, cirosu, brüt kârı, alımı
  ve ortanca satış süresi; son 12 ayın ciro grafiği ve aylık özet tablosu; stokta bekleyen ilanlar (en uzun bekleyen
  üstte, 60 gün ve üstü işaretli) ve kategoriye göre satış hızı. Brüt kâr = satış fiyatı − alış maliyeti − ek masraf,
  yalnızca alış maliyeti girilmiş satışlardan; kira, vergi gibi giderler dahil değildir. Maliyetler yedek dosyasında da
  var.
- **Yasal sayfalar (taslak):** KVKK aydınlatma, gizlilik, çerez (tercih / silme kontrolüyle), kullanım koşulları, ön
  bilgilendirme ve mesafeli satış, iptal-iade-teslimat-garanti, ticari elektronik ileti izni. Her sayfa bu iş modelinde
  gerekli olup olmadığını belirtir.
- Açık / koyu tema (ilk ziyarette cihaz ayarı, sonra tercih hatırlanır), klavye ile tam kullanım, ekran okuyucu
  etiketleri, mobil uyum, sayfa başlıkları / açıklamaları, `sitemap.xml`, `robots.txt`, Open Graph görseli.

### Blog

Panelde **Blog** sekmesinden yazı yazılır, taslak olarak saklanır ya da yayımlanır. Editörde bölüm başlığı, kalın/eğik, liste, alıntı, bağlantı ve görsel düğmeleri ile önizleme var; kapak görseli ve kısa özet eklenebilir. İlk açılışta 10 hazır rehber **taslak** olarak gelir: okuyup düzenledikten sonra sen yayımlarsın, kendiliğinden hiçbiri yayına çıkmaz. v0.34 ile 6 rehber daha eklendi
(Reels serisinden: RAM'in XMP / EXPO ayarı, tek RAM mi çift RAM mi, FPS ve Hz farkı, güç kaynağı seçimi, HDD / SSD / NVMe
farkı, laptopta TGP); güncellemeden sonra panelin Blog sekmesi ilk açıldığında yalnızca bu yeni 6'sı taslak olarak gelir.
Her hazır rehber bir kez eklenir: sildiğin taslak geri gelmez, aynı adreste kendi yazın varsa onun yerine eklenmez.

- Yayımlanan yazılar `kurozen.tr/blog/<adres>/` altında açılır, site haritasına girer ve Google için başlık, açıklama ve `BlogPosting` yapısal verisi taşır. Taslak ya da kaldırılan yazının adresi 404 verir.
- Hesabıyla giriş yapan müşteri yazıya **Beğen** ya da **Beğenmedim** der ve yorum yazar (ayrıntı: Kurozen News&Blog). Yorumlar **onayından sonra** görünür (Blog → Yorumlar). Bildirim merkezinde "Blog: onay bekleyen yorum" açıksa yeni yorumda (haber yorumları dahil) e-posta gelir.
- Yorum ilk kez yayımlandığında yazan müşteriye **"Yorumun yayımlandı"** e-postası gider (bir kez; gizleyip yeniden yayımlamak ikinci e-posta göndermez). Müşteri e-postaları kapalıysa ya da kişi tüm bildirimleri durdurduysa gitmez.
- **Blog bülteni (isteğe bağlı):** üye, Hesabım'da ya da yazıların altındaki kutuyu **kendisi işaretlerse** yeni yazı yayımlandığında e-posta alır. Kutu işaretsiz gelir, onay tarihi kaydedilir. Yazı yalnızca **ilk yayımlandığında** bir kez duyurulur; düzenlemek ya da taslağa alıp yeniden yayımlamak tekrar göndermez. Her e-postada `/bulten/` durdurma bağlantısı ve e-posta uygulamalarının "abonelikten çık" düğmesi için tek tıkla iptal başlığı (`List-Unsubscribe-Post`) var. E-postalar saatlik e-posta sınırına tabidir; abone sayısı sınırı aşarsa fazlası o saat gönderilmez (bildirim geçmişinde "atlandı" görünür). E-postalarda slogan kullanılmaz.
- Hesap silinince o müşterinin yorumları, beğenileri ve bülten onayı da silinir.
- Blog yalnızca sunucu sürümünde çalışır; GitHub Pages demosunda gizlidir.

### Kurozen News&Blog (v0.36)

`kurozen.tr/blog/` haberleri ve blog yazılarını tek sayfada toplar: sayfa başlığı **Kurozen News&Blog**, menüde ve footer'da
**News&Blog**. Üç sekme var: **Tümü** (en yeni haber ya da yazı büyük kartta, altında Son Haberler ve Blog Yazıları),
**Haberler** (konu seçimiyle) ve **Blog** (kategori seçimiyle). Seçilen sekme ve konu adreste durur
(`/blog/?tur=haberler&etiket=ekran-karti`), geri tuşu çalışır. Eski `kurozen.tr/haberler/` adresi 301 ile
`/blog/?tur=haberler`'e yönlenir (konu korunur); tek tek haber (`/haberler/<adres>/`) ve yazı (`/blog/<adres>/`) adresleri
değişmedi.

- **Beğen / Beğenmedim ve yorum:** haberlerde ve yazılarda hesabıyla giriş yapan üye **Beğen** ya da **Beğenmedim**'e basar;
  ikisinden biri seçilir, aynısına yeniden basınca geri alınır. Sayfada yalnızca beğeni sayısı görünür, beğenmeme sayısını
  yalnızca panel gösterir. Yorumlar onaydan sonra görünür; haber yorumları da **Blog → Yorumlar**'da "Haber" etiketiyle
  onaylanır. Yorum ilk yayımlandığında yazana bir kez "Yorumun yayımlandı" e-postası gider (haberde "Habere Git" düğmesiyle).
  Giriş yapmamış ziyaretçi sayıları ve yorumları görür, tepki ya da yorum için giriş bağlantısı çıkar. Hesap silinince
  tepkileri ve yorumları da silinir.
- **Haber görseli:** zamanlanmış görev, haberin konusu olan ürün için **yalnızca üreticinin kendi sitesindeki** resmi görseli
  ekleyebilir (`POST news/image?slug=&credit=&source=`, gövdede görsel, gönderim anahtarıyla). Sunucu kaynağı şu üretici alan
  adları ve alt alan adlarıyla sınırlar: nvidia.com, amd.com, intel.com, samsung.com, asus.com, msi.com, gigabyte.com,
  asrock.com, corsair.com, kingston.com, crucial.com, micron.com, westerndigital.com, sandisk.com, seagate.com, lg.com,
  dell.com, hp.com, lenovo.com, acer.com, razer.com, logitech.com, logitechg.com, steelseries.com, hyperx.com, nzxt.com,
  lian-li.com, bequiet.com, arctic.de, coolermaster.com, thermaltake.com, sapphiretech.com, xfxforce.com, zotac.com, pny.com,
  sony.com, playstation.com, xbox.com, microsoft.com, nintendo.com, apple.com, qualcomm.com, mediatek.com, benq.com, aoc.com,
  viewsonic.com. Kaynak `https://` olmalı; görsel JPEG, PNG ya da WebP, en az 600 px genişlikte olmalı ve sitenin fotoğraf
  boyutlandırmasından geçer. Haber sitelerinin görselleri kabul edilmez. Görsel kartta ve haber sayfasında "Görsel: Marka"
  notuyla, paylaşım önizlemesinde de kullanılır; görsel yoksa kapak eskisi gibi çizilir. Yeni görsel eskisinin yerine geçer.
- **Panel:** KurozenNews listesinde her haberin beğeni, beğenmeme ve yorum sayısı, görselin markası ve kaynak bağlantısı.
  **Görseli Kaldır** (onay ister) görseli sunucudan siler; haber çizilmiş kapakla kalır. Haber silinince görseli, tepkileri
  ve yorumları da silinir.
- Veritabanı değişikliği gerektirmez (mevcut kayıt ve fotoğraf tablolarını kullanır). Sunucu sürümünde çalışır; GitHub
  Pages demosunda menüde görünmez.

### KurozenNews (v0.35)

Haberler News&Blog sayfasının **Haberler** sekmesinde (panelde Müşteriler grubunda, kısayol `G H`): bilgisayar parçası ve donanım
markalarından günün haberleri. Haberleri her gün çalışan bir **zamanlanmış Claude görevi** yazar: o günün haberlerini
araştırır, 3–5 tanesini kendi cümleleriyle Türkçe yazar ve **gönderim anahtarıyla** siteye yollar (`news/ingest`).

- **Anahtar:** panelde **KurozenNews → Anahtar Oluştur**. Anahtar yalnızca o an bir kez gösterilir; veritabanında sadece
  özeti tutulur. Anahtarı sohbete ya da koda yapıştırma: Claude'un açtığı güvenli forma (ortamın ağ sırları) yaz. "Yeni
  Anahtar Oluştur" eskisini hemen geçersiz yapar; yenisini forma tekrar kaydetmek gerekir.
- **Kurallar (sunucu uygular):** 24 saatte en çok 12 haber, bir seferde en çok 8. Aynı kaynak bağlantısı ya da aynı başlık
  ikinci kez girmez. Başlık, özet, metin ve "Bu ne demek?" uzunluk sınırları var; etiket 12 konudan biri olmalı
  (Ekran Kartı, İşlemci, Anakart, RAM, Depolama, Güç Kaynağı, Monitör, Dizüstü, Çevre Birimi, Konsol, Yazılım, Genel);
  en az bir `https://` kaynak gerekir; metinde görsel olmaz, bağlantılar `https://` olur; slogan haberlerde kullanılamaz.
  Kurala uymayan haber nedeniyle atlanır, diğerleri eklenir. Panelde son gönderimin zamanı ve sayıları görünür.
- **Haber sayfası:** özet, metin, "Bu Ne Demek?" (Kurozen yorumu), kaynak bağlantıları ve "Kaynaklardaki bilgilerden yapay
  zekâ yardımıyla Türkçe özetlendi; ayrıntı için kaynağa bak." notu. Haber sitelerinin görselleri telifli olduğu için
  kullanılmaz; kapak ya üreticinin resmi görselidir (yukarıda) ya da sayfada çizilir (siyah zemin, soluk kartal, konu ve marka).
- `kurozen.tr/haberler/<adres>/` başlık, açıklama ve `NewsArticle` yapısal verisiyle açılır, yayındaki haberler site
  haritasına girer. Panelden **Gizle** ya da **Sil**: gizlenen haberin adresi 404 verir.
- Haberler için e-posta bülteni yok; blog bülteni haber için gitmez.
- Zamanlanmış görev Claude hesabında çalışır ve hesabın kullanım hakkından yer. Görev durdurulursa yeni haber gelmez,
  eskiler sitede kalır. Sitede yalnızca sunucu sürümünde çalışır; GitHub Pages demosunda gizlidir.

### PC Toplama Sihirbazı

`kurozen.tr/pc-toplama/` adresinde ziyaretçi işlemciden kasaya parça seçer; site uyumsuzlukları (soket, BIOS, bellek türü, görüntü çıkışı, soğutucu, kasa boyutu, güç), 100 üzerinden **sistem skorunu** ve 16 popüler oyunda **tahmini FPS**'i anında gösterir. Seçim adres çubuğunda durur, bağlantı paylaşılabilir.

- Hazır katalogda 590'ı aşkın gerçek model var (`src/lib/pc-catalog.ts`), **fiyatsız**. Panelde **PC Sihirbazı** sekmesinden kendi parçanı eklersin; işlemci ve ekran kartında "performansça benzer model" seçilir, skor ve FPS o modelden hesaplanır. Eklediğin parça sihirbazda "Mağazadan" etiketiyle görünür.
- FPS değerleri performans endekslerinden hesaplanan **tahminlerdir**, ölçüm değildir; sayfada da öyle yazar.
- Sihirbaz boşken üç **hazır başlangıç sistemi** (1080p Oyun, 1440p Oyun, 4K ve Yayın) çıkar; tek tıkla uyumlu parçalarla dolar, sonra parça parça değiştirilir. Listeleri `src/lib/pc-presets.ts` içindedir ve bir test her birinin uyumluluk kontrolünden sorunsuz geçtiğini doğrular.
- Parça seçicide parçalar serilerine ayrılır (ör. GeForce RTX 40 Serisi, Ryzen 7000 Serisi, AM5 · B650, DDR5 · 32 GB); üstteki seri çipleriyle tek seriye inilir. İşlemci ve ekran kartlarında tahmini göreceli performans çubuğu görünür. Gruplama `src/lib/part-groups.ts` içindedir.
- 14 oyunun kartında hazır kapak (616×353) gelir: Steam'de satılan 12 oyunda yayıncının Steam mağaza kapağı, Valorant ve League of Legends'ta Riot'un kendi sitelerindeki görsel. Dosyalar `public/games/` içinde durur, sayfa başka bir siteden görsel çekmez. Fortnite ve Minecraft'ın hazır kapağı yok (Epic'in mağaza sayfası otomatik indirmeye kapalı), kısaltmalarıyla sade bir kartta çıkarlar. Panelde **PC Sihirbazı → Oyunlar**'dan istediğin oyuna yatay bir **kapak görseli** yükleyebilirsin (önerilen oran 616×353); yüklediğin görsel hazır kapağın yerine geçer, kaldırınca hazır kapak geri gelir. Kapaklar yayıncıların tanıtım görselleridir; oyun adları ve görseller sahiplerinin ticari markalarıdır.
- **Sistem gereksinimleri:** oyun kartına tıklayınca en düşük ve önerilen gereksinimler (işletim sistemi, işlemci, ekran kartı, bellek, depolama), ziyaretçinin seçtiği parçaların yanında görünür; altında resmi kaynak bağlantısı ve "son kontrol" tarihi var. Hazır liste yayıncıların resmi sayfalarından alındı (`src/lib/game-requirements.ts`); doğrulanamayan alanlar uydurulmadı, "Resmi sayfada" yazar (LoL, Warzone, PUBG, Minecraft yalnızca bağlantıyla gelir). Yayıncı listeyi değiştirince panelde **Oyunlar → Gereksinimler** ile düzenlersin; kaydedince son kontrol tarihi o ay olur, "Hazır Listeye Dön" ile geri alınır.
- **Katalogdan hızlı ilan:** panelde ilan düzenlerken **Katalogdan Doldur** düğmesi, katalogdaki bir parçayla ya da bütün bir sistemle ilanı doldurur. Tek parçada tür ve model seçilir; hazır sistemde parçalar tek tek seçilir, sihirbazın paylaş bağlantısı yapıştırılır ya da sihirbazdan gelen bir sistem talebi kullanılır. Pencere doldurulacak her alanı (kategori, başlık, kısa özet, kategori ayrıntıları, teknik özellik satırları, sistemde tahmini FPS paragrafı) tek tek gösterir; boş alanlar işaretli gelir, ilanda dolu olan alanlar **işaretsiz** gelir ve sen işaretlemezsen değişmez. Ekran kartında katalog yalnızca yonga üreticisini bildiği için Marka işaretsiz gelir. Katalogda olmayan, ürüne göre değişen bilgiler (kutu, kart uzunluğu, disk sağlığı, madencilik gibi) "Elle girmen gerekenler" olarak listelenir; bunlar uydurulmaz. Sistemde uyumluluk kontrolü de gösterilir. Yeni ilanda başlığa "RTX 3060 Ti" gibi bir model yazınca "Katalogda bulundu" önerisi çıkar. 1 TB, 2 TB diskler filtredeki 1024, 2048 GB adımlarıyla kaydedilir.
- Hesabıyla giren müşteri sistemi **Hesabım → Kayıtlı Sistemlerim**'e kaydeder (en fazla 20). "Bu Sistemi Talep Et" seçilen parçalarla birlikte **Sistem Talepleri**'ne düşer; panelde "Sihirbazda Seçilen Parçalar" ve "Sihirbazda aç" bağlantısı görünür.
- Hesap silinince kayıtlı sistemler de silinir. Hesaba kaydetme ve panel kısmı yalnızca sunucu sürümünde çalışır; demoda sihirbazın kendisi açıktır.

### Sistemini Yükselt

- **`/sistemini-yukselt/`** (menüde Daha Fazla altında, sihirbazın yanında "Bu Sistemi Yükselt" bağlantısı): ziyaretçi elindeki parçaları, çözünürlüğü, grafik ayarını ve en fazla 6 oyunu seçer. Sayfa şu anki tahmini FPS'i, hangi parçanın sınırladığını ve **tek parça değişimlerini** kazanca göre sıralı gösterir: ekran kartı ve işlemcide üç basamak (Ekonomik, Dengeli, diğer parçanın sınırı), gerekirse **yeni platform** (AM5 işlemci + B650 anakart + DDR5), 16 GB altı bellekte bellek kiti, HDD'de NVMe SSD (FPS değil açılış hızı).
- Her basamakta farkı yaratan **en zayıf** parça seçilir; birbirine çok yakınsa az güç çekeni. Sürücü desteği biten nesiller (GTX 9xx/10xx, RX 400/500, Vega) ve 8 GB altı kartlar önerilmez; işlemcinin frenleyeceği kart da önerilmez (sihirbazın denge kuralı). Güç kaynağı yetmiyorsa ve B450'de Ryzen 5000 gibi BIOS gerekiyorsa kartta uyarı çıkar. Hesap `src/lib/upgrade.ts`, testleri `upgrade.test.ts`.
- Önerilen parça yayındaki bir **parça ilanında** (başlıkta ya da model alanında) geçiyorsa kartta "Stokta var" ile fiyatı görünür; hazır sistem ve dizüstü ilanları sayılmaz. Kartta **Bu Yükseltmeyi Talep Et** (Sistem Talebi formu, parçalar ve not dolu gelir), **Sihirbazda Aç** ve **Takasla Yükselt** (stok varsa o ilana takaslı teklif, yoksa takas sayfası) düğmeleri var. Bağlantı her seçimi taşır, paylaşılabilir.

### İlan Soru-Cevap

- İlan sayfasında **Sorular** bölümü var. Soru yalnızca hesabıyla giriş yapan üye sorabilir; giriş yapmamış ziyaretçi yanıtlanmış soruları okur, sormak için Giriş Yap / Hesap Oluştur bağlantısı görür. Soruda bağlantı, e-posta adresi ve telefon numarası kabul edilmez (10–500 karakter).
- Sınırlar: bir hesap günde en fazla 10 soru sorar, bir ilanda yanıt bekleyen en fazla 3 sorusu olur; IP başına saatte 15 deneme. Yalnızca yayındaki ya da rezerve ilana soru sorulur.
- Soru önce yalnızca soranın kendisine "Yanıt bekleyen soruların" olarak görünür. Panelde **İlan Soruları** sekmesinden (kısayol `G Q`, menüde yanıt bekleyen sayısı) yanıtlayınca soru ilanda **soranın adı olmadan** yayımlanır ve üyeye **bir kez** "Sorun yanıtlandı" e-postası gider (yanıtı güncellemek ikinci e-posta göndermez; müşteri e-postaları kapalıysa ya da kişi bildirimleri durdurduysa gitmez). Bildirim merkezinde "İlana yeni soru" açıksa yeni soruda sana e-posta gelir; e-postada sorunun metni ve soranın adı yazmaz.
- Panelde soru **gizlenir** (ilandan kalkar, soran yine görür), **silinir** ya da **Sık Soru Ekle** ile senin yazdığın soru-yanıt ilana "Sık sorulan" etiketiyle en üste eklenir. Panel soranın adını gösterir, e-posta adresini göstermez. Yanıtlar herkese açıktır: fiyat pazarlığı ya da kişisel bilgi yazma.
- Üye kendi sorularını **Hesabım → Sorularım**'da yanıtlarıyla görür.
- Hesap silinince yanıtlanmamış soruları silinir; yanıtlanmış olanlar ilanda adsız kalır.
- Soru-Cevap yalnızca sunucu sürümünde çalışır; GitHub Pages demosunda gizlidir. Veritabanı değişikliği gerektirmez (mevcut kayıt tablosunu kullanır).

### Birlikte Al

- İlan kartında ve ilan sayfasında **Birlikte al** düğmesi var (yalnızca yayındaki ilanlarda). Ziyaretçi 2–5 ilanı listesine ekler; liste bu tarayıcıda saklanır (`kurozen:birlikte-al`). Ekranın altında "Birlikte al · N ilan" çubuğu çıkar, **`/birlikte-al/`** sayfasında liste, ayrı ayrı toplam ve **Birlikte Almak İstiyorum** düğmesi var.
- Bu bir sepet ya da sipariş değildir, sitede ödeme alınmaz. Form tek bir ilgi bildirimi gönderir: panelde **İlgi Bildirimleri**'nde "Birlikte alım · N ilan" olarak görünür, ilanların güncel durumu ve fiyatıyla. Sunucu her ilanın hâlâ yayında olduğunu kontrol eder; satılmış ya da kalkmış ilan varsa isteği kabul etmez.
- Panelde **Paket fiyatı** (₺, rakamla) ve isteğe bağlı not yazılır. Fiyat kaydedilince müşteriye bir kez "Paket fiyatımız" e-postası gider (`bundle-quote` olayı, bildirim merkezinden kapatılabilir); fiyatı değiştirirsen yeni fiyat yine gönderilir, yalnızca notu değiştirmek e-posta göndermez. Paket fiyatı bir öneridir, ilanları ayırmaz.
- Üye isteğini ve paket fiyatını **Hesabım → İlgilendiğim ilanlar**'da görür. Veritabanı değişikliği gerektirmez.

### Bütçeye Göre, Görmeye Gel, Son Satılanlar

- **Bütçeye Göre** (`/butceye-gore/`): ziyaretçi bütçesini ve türü (masaüstü / dizüstü) seçer; yayındaki hazır sistem ve dizüstü ilanlarından bütçeye uyanlar, en fazla %15 üstündekiler ayrıca listelenir. "Oyun için" seçilirse ilandaki ekran kartı alanı sihirbaz kataloğuyla eşleştirilip güçlü olan öne alınır; işlemci de eşleşirse "Tahmini FPS'i gör" bağlantısı çıkar. Uygun ilan yoksa "Bu Bütçeyle Sistem Toplayalım" bütçe dolu olarak Sistem Topla formunu açar.
- **Görmeye Gel**: Ayarlar → Buluşma'da gün ve saat seçiliyse ilan sayfasında görünür; ilgi formunu zaman seçimi açık hâlde açar. Talep panelde İlgi Bildirimleri'ne düşer, onay akışı aynıdır.
- **Son Satılanlar** (`/son-satilanlar/`): satıldı olarak işaretlenen gerçek ilanlar, satış günüyle, en yeni önce (en fazla 24). Örnek ilanlar burada gösterilmez.

## Arama motorları (SEO) ve Google Haritalar

- **Tek adres:** `.htaccess`, `www.kurozen.tr` ve `http://` isteklerini tek 301 ile `https://kurozen.tr`'ye taşır
  (Cloudflare arkasında ziyaretçinin şeması `X-Forwarded-Proto` ile okunur). Cloudflare'de "Always Use HTTPS"
  açıksa o da aynı işi yapar; ikisi birlikte döngü yapmaz.
- **Demo sayfası canlıda yok:** cPanel paketinden `/demo-hakkinda/` çıkarılır (404) ve canlı site haritasında yer almaz.
- **Kategori sayfaları:** `/ikinci-el/<kategori>/` (hazır sistem, dizüstü, monitör, ekran kartı, işlemci, anakart,
  RAM, SSD, güç kaynağı, kasa, soğutma, telefon, konsol). Her birinin kendi başlığı ("İkinci el ekran kartı,
  Antalya"), açıklaması, kısa metni ve o kategorinin yayındaki ilanları vardır. Metinler `src/lib/seo-pages.ts`
  içindedir; yalnızca sitenin gerçekten yaptığını söyler.
- **Takas sayfası:** `/takas/` bilgisayar ve parça takasının adımlarını anlatır.
- **Yapısal veri:** ana sayfada kurum (ad, logo, Instagram, hizmet bölgesi) ve site bilgisi; kategori ve takas
  sayfalarında içerik yolu (breadcrumb); ilan sayfalarında ürün bilgisi (sunucu ekler). Adres ve telefon
  `src/lib/site-config.ts` içinde doldurulunca kurum verisine kendiliğinden girer.
- **Site haritası:** `/sitemap.xml` sabit sayfaları, kategori sayfalarını ve yayındaki her ilanı içerir.

Kurulumdan sonra yapılacaklar (site sahibinin hesabıyla; kod bunları yapamaz):

1. **Google Search Console:** search.google.com/search-console → "Alan adı" mülkü → `kurozen.tr`. Verilen TXT
   kaydını Cloudflare DNS'e ekle, doğrula. Sonra Site haritaları → `https://kurozen.tr/sitemap.xml` gönder ve URL
   denetimi ile ana sayfa için "Dizine eklenmesini iste".
2. **Google İşletme Profili (Haritalar):** business.google.com → işletme adı "Kurozen Gear", kategori olarak örneğin
   "Bilgisayar mağazası" / "Kullanılmış bilgisayar mağazası". Müşteri gelen bir adres yoksa "hizmet bölgesi
   işletmesi" seçip adresi gizle, hizmet bölgesi Antalya. Web sitesi `https://kurozen.tr`, Instagram bağlantısı.
   Google doğrulaması (video ya da kod) zorunludur. Profil açılınca yorum bağlantısını panelde Ayarlar → Google
   alanına gir.
3. **Bing Webmaster Tools:** Search Console'dan içe aktararak ekle.

## Düzenlenecek yerler

| Ne | Nerede |
| --- | --- |
| İşletme unvanı, adres, telefon, e-posta, vergi / MERSİS / KEP, çalışma saatleri, WhatsApp | `src/lib/site-config.ts`: `null` olan her alan sitede `[...]` yer tutucusu olarak görünür. |
| SSS | `src/content/faq.ts` |
| Yasal metinler | `src/content/legal.tsx`, sayfa listesi ve "gerekli mi" notları `src/content/legal-index.ts` |
| Örnek ilanlar ve teklifler | `src/lib/seed.ts` |
| İlan ayrıntı alanları (kategori başına alanlar, seçenekler, birimler, çipler) | `server/api/lib/attributes.json`: site ve sunucu aynı dosyayı kullanır. |
| Renkler, yazı tipleri | `src/app/globals.css` |
| Hakkımızda metni ("Hikâyemiz" yer tutucusu) | `src/app/(site)/hakkimizda/page.tsx` |

**Logo:** sitede kartal ikonu (`public/brand/mark-*.webp`, orijinal dosyanın yalnızca boş kenarı kırpılmış kopyası) ve
yanında Montserrat ile yazılmış "KUROZEN GEAR" kullanılır: KUROZEN kalın (800), GEAR ince (300), geniş harf aralığıyla
(`src/components/brand.tsx` → `Logo`). Açık temada siyah, koyu temada beyaz gösterilir. Orijinal logo dosyaları `brand/`
klasöründe durur.
Marka rengi olarak siyah/beyaz kullanıldı; logoda ya da verilen bilgilerde başka bir vurgu rengi olmadığı için eklenmedi.

## Demo sınırları

- Tüm veriler (`localStorage` ve fotoğraflar için `IndexedDB`) **yalnızca o tarayıcıda** durur. Satıcının gönderdiği
  teklifi yönetici başka bir cihazdan göremez.
- Doğrulama kodu tarayıcıda üretilir ve ekranda gösterilir; numara sahipliği doğrulanmaz.
- **Oturum yönetimi gerçek bir sunucu güvenliği sağlamaz.** "Giriş yapıldı" bilgisi yalnızca tarayıcının
  `localStorage` alanında (`kurozen:session`) tutulur; herkes bunu tarayıcı araçlarıyla değiştirebilir. Çıkış yap; bu
  kaydı, bekleyen doğrulama kodunu ve gönderilmemiş teklif taslağını (fotoğraflarıyla) bu tarayıcıdan siler, ama iptal
  edilecek bir sunucu oturumu yoktur. Canlıda oturum sunucuda tutulmalı, `HttpOnly` + `Secure` çerezle taşınmalı ve
  çıkışta sunucuda geçersiz kılınmalıdır.
- Yönetim paneline herkes girebilir. Tarayıcıdaki "demo yönetici" işareti bir güvenlik önlemi **değildir**.
- İlan detayları istemci tarafında `?id=` ile yüklendiği için ilanlar arama motorlarında tek tek indekslenmez.
- Örnek ilanlarda fotoğraf yoktur; kartta ve galeride kategori ikonu görünür. Demo tekliflerindeki fotoğraflar temsili
  çizimlerdir (`public/kategoriler/`).

## Canlıya geçmeden önce

1. **İletişim.** **Ayarlar**'dan WhatsApp numarası ve (Google işletme profili açılınca) Google değerlendirme bağlantısı
   kaydedilmeli.
2. **E-posta.** Gönderici adresi ve SPF / DKIM kayıtları; e-posta bilgileri `config.php`'ye girilmeli; **Ayarlar → Test
   e-postası gönder** denenmeli; sonra **Müşterilere e-posta gönder** açılmalı. Her yönetici kendi bildirim adresini girmeli.
3. **Hesaplar.** E-posta ayarlıysa kendi adresinizle `/kayit/`'tan bir müşteri hesabı açıp kodun geldiğini deneyin
   (spam klasörüne de bakın). SMS isteğe bağlıdır ve yalnızca yöneticiler içindir (bkz. Bildirimler).
4. **Cloudflare.** Hostinge Cloudflare Origin sertifikası kurulup SSL/TLS modu **Full (strict)** yapılmalı,
   **Always Use HTTPS** açılmalı.
5. **Yedek.** cPanel yedeklemesi (veritabanı dahil) açık olmalı; panelden ara ara **Güvenlik → Yedeği indir**.
6. **İki adımlı giriş.** Her yönetici **Güvenlik** sayfasından açmalı, yedek kodları saklamalı.
7. **Turnstile.** Anahtarlar `config.php`'ye girilip bir form denenmeli (isteğe bağlı ama önerilir).
8. **Ticari ileti izni.** Kampanya SMS'i gönderilecekse izinlerin İleti Yönetim Sistemi'ne (İYS) kaydı. Sitedeki
   bilgilendirme SMS'leri kampanya içermez.
9. **Buluşma.** Görmeye gelme seçeneği isteniyorsa **Ayarlar → Buluşma**'da günler, saat aralıkları ve (isterseniz)
   buluşma yeri girilmeli. Boş bırakılırsa ilgi formunda zaman seçimi görünmez.
10. **Analiz aracı** eklenecekse çerez onayı (şu an yalnızca zorunlu depolama kullanıldığı için onay istenmiyor).

## Hukukçu ve mali müşavir kontrolü gerekenler

Bu bölüm hukuki danışmanlık değildir; yalnızca kontrol listesi olarak hazırlanmıştır.

- **Tüm yasal metinler taslaktır.** Özellikle: KVKK aydınlatma metnindeki hukuki sebepler ve saklama süreleri;
  VERBİS kayıt yükümlülüğü olup olmadığı; yurt dışında barındırma / SMS sağlayıcısı kullanılırsa aktarım (KVKK m. 9).
- **Mesafeli satış.** Satışın Instagram yazışmasıyla kesinleşip ürünün sonradan teslim edildiği durumlarda Mesafeli
  Sözleşmeler Yönetmeliği uygulanıp uygulanmadığı; cayma hakkı ve ön bilgilendirme gereklilikleri.
- **İkinci el satış ve garanti.** İkinci el ürünlerde ayıplı mal sorumluluğu. `/garanti/` sayfasındaki 1 ay
  Kurozen garantisi metni, özellikle "Kapsam dışı" listesi (kullanım hatası, düşme/kırılma, sıvı teması, yetkisiz
  müdahale, raporda belirtilmiş kusurlar, yazılım, pil yıpranması) ve "fikir değişikliği iadesi yok" ifadesi bir
  öneridir; mesafeli satışta cayma hakkıyla birlikte kontrol edilmeli. Garanti sayfası onarım / değişim / geri alımı
  Kurozen garantisinin kendi süreci olarak anlatır ve 6502 sayılı Kanun'daki seçimlik hakları (bedel indirimi dahil)
  saklı tutar; bu ifadenin de bir hukukçuya gösterilmesi önerilir. İkinci el ürünler için "yenilenmiş" ifadesi
  kullanılmaz (yönetmelik yetkili yenileme merkezi ister).
- **Satış kayıtları ve yorumlar.** Satış kaydında alıcının adı ve telefonu tutulur; hesap silinince bu bilgiler
  kayıttan çıkarılır. Satış kayıtlarının (fatura ve vergi mevzuatı açısından) ne kadar süre ve hangi bilgilerle
  saklanması gerektiği; alıcı yorumlarının yayımlanması için aydınlatma metnindeki ifadenin yeterli olup olmadığı
  (yorum isteğe bağlıdır, ad kısaltılır) kontrol edilmeli.
- **Blog bülteni ve ticari elektronik ileti.** Blog bülteni açık rızayla (işaretsiz kutu, onay tarihi kaydı,
  her e-postada çıkış) gönderilir. Bültenin "ticari elektronik ileti" sayılıp sayılmadığı ve İleti Yönetim
  Sistemi'ne (İYS) kayıt gerekip gerekmediği bir hukukçuya ya da mali müşavire sorulmalıdır.
- **Bireylerden alım.** Kişilerden cihaz alırken mülkiyet / çalıntı kontrolü için hangi belgelerin isteneceği ve
  alım sözleşmesi.
- **Sitedeki işletme ifadeleri.** Şu ifadelerin işletmenin gerçek uygulamasıyla uyumlu olduğunu onaylayın:
  "Teklif formu bir satış sözleşmesi değildir", "Sitede ödeme alınmaz", "Ödeme ve teslim ayrıntıları birlikte
  belirlenir", "Satış ve teslim yalnızca Antalya içinde".
- **Vergi.** Şirket kurulmadan düzenli ve kazanç amaçlı alım satım yapmak ticari faaliyet sayılabilir; vergi kaydı,
  fatura ve ikinci el satışa ilişkin yükümlülükler için bir mali müşavire danışın. Şirket kurulunca `site-config.ts`
  içindeki unvan, vergi ve MERSİS bilgileri doldurulmalıdır.

## Teknik yapı

- Next.js 16 (App Router, statik dışa aktarım), React 19, TypeScript, Tailwind CSS 4.
- Yazı tipleri yerel olarak paketlenir (Montserrat başlıklar, Inter metin); üçüncü taraf bir sunucuya istek atılmaz.
- `src/lib/`: türler, doğrulama, iş kuralları (`domain.ts`), demo depo, fotoğraf işleme, tema, SEO.
- `src/components/`: arayüz bileşenleri (`ui/`), ilanlar, hesap, teklifler, yönetim, yasal.
- `src/app/(site)/`: herkese açık sayfalar; `src/app/yonetim/`: yönetim paneli (`noindex`).
- Hız ve erişilebilirlik: oyun kapaklarının ve logonun yarım boy kopyaları var (`public/games/sm/`, `public/brand/mark-*-200.webp`); tarayıcı ekrana göre küçüğünü seçer. Herkese açık sayfalar ve panel axe-core taramasından hatasız geçer (tek istisna aşağıda). Sayfa yakınlaştırması kapalı (`src/app/layout.tsx`, `userScalable: false`): bu senin tercihin, ama erişilebilirlik taramaları bunu hata sayar; açmak istersen o iki satırı silmen yeter.
- Testler: `src/lib/*.test.ts` (Vitest), `scripts/e2e.mjs` (demo, Playwright), `scripts/api-test.mjs` ve `scripts/server-e2e.mjs` (sunucu).
