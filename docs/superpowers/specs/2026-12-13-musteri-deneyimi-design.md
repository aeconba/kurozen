# Müşteri deneyimi paketi: tasarım

Tarih: 13 Aralık 2026 · Durum: onaylandı (sahip, v0.10.0'a ayrıntılı filtre eki ile)

## Amaç

İşletme sahibi, önerilen müşteri deneyimi fikirlerinin hepsini istedi. Ayarı sonra yapılacak altyapıların da şimdiden
hazır olmasını istedi: WhatsApp numarası, Google değerlendirme bağlantısı, müşteriye e-posta ve NetGSM gibi diğer
bildirim kanalları. Hedef, SMS ve e-postanın "neredeyse her şey için" gidebilmesi. Numara, anahtar ve şifre girilip
anahtarlar açılınca sistem çalışmalı; kod değişikliği gerekmemeli.

İş modeli değişmiyor: Antalya'da elden satış, online ödeme yok, müşteriler çoğunlukla Instagram'dan geliyor.

## Hedefler

1. Kategoriye özel ilan bilgileri ve bunlara göre filtreler. Sahibin eki: "her bir ürün en ince detayına kadar
   filtrelenebilsin". Yani her kategori şablonundaki her alan filtre olur; seçmeli alanlar seçenek listesi, sayısal
   alanlar aralık, evet / hayır alanları anahtar olarak.
2. Görmeye gelme tercihi: ilgi formunda gün ve saat aralığı seçilir, yönetici zaman önerir ya da onaylar.
3. İlan karşılaştırma: en fazla 3 ilan yan yana.
4. Gerçek fiyat değişikliğinden gelen "Fiyatı düştü" rozeti, "son baktıkların" listesi ve fiyat alarmı.
5. "Bana sistem topla" talebi: bütçe ve kullanım amacı → yönetici öneri gönderir.
6. Takaslı teklif: "Sistemimi verip şu ilanı almak istiyorum."
7. Teklif formunda fotoğraf rehberi.
8. Müşteriye e-posta bildirimi, isteğe bağlı ve adres doğrulamalı.
9. Yönetimde **Ayarlar** sayfası:
   - WhatsApp numarası ve Google değerlendirme bağlantısı
   - SMS ve e-posta anahtarları, test gönderimi
   - Olay × kanal bildirim tablosu ve son gönderimler

## Kapsam dışı

- Online ödeme, kargo, kampanya ya da toplu duyuru gönderimi. Toplu ticari ileti İYS kaydı ister, burada yapılmaz.
- Uydurma yorum, puan, müşteri sayısı ya da tahmini fiyat. Takasta gösterilen fark yalnızca iki gerçek rakamdan hesaplanır.
- Yeni bir ödeme ya da SMS sağlayıcısı. NetGSM kalır; e-posta için PHP `mail()` ya da SMTP kullanılır.

## İstenmeyen sonuçlar

Bunlardan biri olursa özellik çalışsa bile başarısız sayılır:

- Bir müşterinin bilgisinin başka birine gitmesi. Örnek: birinin başkasının numarasına e-posta bağlayıp onun
  tekliflerini okuyabilmesi.
- Kapalı ya da ayarsız bir kanalın, demoda gerçek gönderim yapıyormuş gibi görünmesi.
- Bir hatanın ya da saldırının SMS faturasını şişirmesi.
- İzin kutularının önceden işaretli gelmesi.

## Kısıtlar

- Statik Next.js export, PHP 8.1 + MySQL ve cPanel. Composer bağımlılığı eklenmez.
- Gizli bilgiler (SMTP şifresi, NetGSM anahtarı) yalnızca `config.php`'de durur. Panelde yalnızca "ayarlı mı?" ve
  açma / kapama görünür.
- Demo derlemesi (localStorage) çalışmaya devam eder. Bildirimler demoda "gönderilmedi" diye açıkça işaretlenir.
- Her parça ayrı sürüm olur ve her sürümle config.php'siz bir cPanel paketi çıkar.

## Yaklaşımlar

**Ayarlar nerede tutulsun?**
- (A) `site-config.ts`: her değişiklikte yeniden derleme gerekir.
- (B) Sunucudaki `settings` tablosu, panelden düzenlenir: sahip "en son kaydederiz" dedi.
- **Seçilen B.** Demo derlemesi `site-config.ts`'deki değerleri yedek olarak kullanır.

**E-posta nasıl gitsin?**
- (A) Yalnız PHP `mail()`.
- (B) Yalnız SMTP.
- (C) İkisi de, `config.php` seçer.
- **Seçilen C.** Yerleşik küçük bir SMTP istemcisi yazılır (SSL ya da STARTTLS, AUTH LOGIN), varsayılan `mail()` olur.
  Gerekçe: cPanel posta kutusuyla SMTP daha güvenilir teslim edilir, ama ilk kurulumda `mail()` de yeter.

**Müşteri e-postası kime bağlansın?**
- (A) Telefon numarasına: SMS kapalıyken numara doğrulanmadığı için başkasının kayıtlarına e-posta bağlanabilir.
- (B) Kayda: teklif, talep, ilgi ya da alarm gönderilirken isteğe bağlı e-posta yazılır, doğrulama bağlantısı gider.
  Bildirimler yalnızca doğrulanmış adrese gider. Kaydı oluşturan kişi kaydın sahibidir.
- **Seçilen B**, bir ekle: SMS girişiyle numarası doğrulanmış müşteri, Hesabım'da tek bir e-posta kaydedip tüm
  kayıtları için kullanabilir. Aynı tarayıcıda doğrulanmış adres yeniden doğrulama istemez.

**Bildirim maliyeti**

Her olay için SMS ve e-posta panelden ayrı ayrı açılıp kapanır. Varsayılanda SMS yalnızca zamanı önemli olaylarda,
e-posta her olayda açıktır. Günlük SMS sınırı (300) ve saatlik e-posta sınırı kalır, panelden değiştirilebilir.

## Bildirim olayları (varsayılan)

Müşteriye giden olaylar:

| Olay | SMS | E-posta |
| --- | --- | --- |
| Teklif alındı | kapalı | açık |
| Teklif: bilgi istendi / fiyat teklifi hazır / kabul / ret | açık | açık |
| Takaslı teklif: aynı olaylar | açık | açık |
| İlgi bildirimi alındı | kapalı | açık |
| Görme zamanı önerildi / onaylandı | açık | açık |
| Rezerve ilan yeniden satışta (sırada bekleyenlere) | açık | açık |
| Parça talebi alındı | kapalı | açık |
| Aranan parça bulundu | açık | açık |
| Sistem topla: talep alındı | kapalı | açık |
| Sistem topla: öneri hazır | açık | açık |
| Fiyat alarmı: fiyat düştü | kapalı | açık |
| Fiyat alarmı: ilan satıldı | kapalı | açık |

Yöneticiye giden olaylar:

| Olay | SMS | E-posta |
| --- | --- | --- |
| Yeni teklif, ilgi, talep, sistem talebi | kapalı | açık |
| Satıcı fiyat teklifine karar verdi / bilgi isteğini yanıtladı | kapalı | açık |

Yönetici SMS'i için kullanıcı profiline isteğe bağlı bir telefon alanı eklenir.

Gönderim kuralları:
- SMS yalnızca kodla doğrulanmış bir numaraya, e-posta yalnızca doğrulanmış bir adrese gider.
- İletilerde kişisel veri yok: yalnızca kayıt numarası ve takip bağlantısı.
- Alarm e-postalarında tek tıkla iptal bağlantısı ve `List-Unsubscribe` başlığı bulunur.
- Her gönderim `notifications` tablosuna yazılır.

## Sürümler ve parçalar

### v0.9.0: Altyapı

- **Ayarlar** sayfası (`/yonetim/ayarlar/`):
  - İletişim:
    - WhatsApp numarası, `905xxxxxxxxx` biçiminde doğrulanır.
    - Google değerlendirme bağlantısı, yalnızca `https` ve Google alan adları (google.com, g.page, maps.app.goo.gl) kabul edilir.
  - SMS anahtarı buraya taşınır, Genel bakış durumu göstermeye devam eder.
  - E-posta: "ayarlı mı?", müşteri e-postaları anahtarı, "Kendime test e-postası gönder" düğmesi.
  - Bildirim tablosu: olay × kanal, ayarsız kanal gri görünür.
  - Son gönderimler: ne zaman, olay, kanal, sonuç. Hedef maskelenir.
  - Ayar değişiklikleri işlem geçmişine (audit log) yazılır.
- Herkese açık yapılandırma uç noktası (`auth/config`) `whatsapp` ve `googleReview` döner. Site bunları
  `site-config.ts`'nin yerine kullanır. Google bağlantısı varsa footer'da ve "teşekkürler" ekranlarında
  "Google'da değerlendir" görünür.
- E-posta katmanı:
  - `config.php` → `mail` bölümü: `transport` (`mail` ya da `smtp`), `host`, `port`, `secure`, `user`, `password`, `from`.
  - Düz metin + basit HTML çok parçalı ileti, markalı alt bilgi.
- Müşteri e-postası:
  - Tablolar: `contacts` (e-posta, doğrulama zamanı, iptal belirteci) ve kayıt ↔ kişi bağlantısı.
  - Doğrulama bağlantısı 24 saat geçerli, tek kullanımlık.
  - Formlara isteğe bağlı "E-postayla da haber ver" alanı eklenir, işaretsiz gelir.
- Bildirim merkezi `notify_event($event, $recordRef, $context)`: ayar tablosunu, kanal durumunu ve doğrulamayı kontrol
  eder, iletiyi kuyruğa koyar. Mevcut teklif ve parça SMS'leri bunun üzerine taşınır.
- Demo: bildirimler "Demo modu: SMS / e-posta gönderilmedi" notuyla gösterilir.

### v0.10.0: İlanlar

- **Kategori şablonları** (`src/lib/attributes.ts`, PHP tarafında doğrulama için JSON kopyası). 25 kategorinin her biri
  için ayrıntılı alanlar. Alan türleri:
  - `select`: tek seçim, sabit seçenekler. Filtrede sayılı seçenek listesi olur, birden çok seçilebilir.
  - `number`: birimli sayı (GB, inç, Hz, W, %, mAh, mm). Filtrede en az / en çok aralığı olur, sık değerler hazır çip
    olarak gelir (ör. 8 / 16 / 32 GB).
  - `boolean`: evet / hayır. Filtrede anahtar olur.
  - `text`: serbest yazı (model, seri gibi). Filtrelenmez ama aramaya girer.

  Örnek alanlar (tam liste planda):
  - Telefon: model serisi, depolama, RAM, renk, batarya sağlığı %, IMEI kayıt durumu (BTK kayıtlı / kayıtsız /
    bilinmiyor), değişen parça var mı, ekran durumu, Face ID / parmak izi çalışıyor mu, çift SIM, 5G
  - Tablet: depolama, ekran boyutu, hücresel (SIM), kalem desteği, batarya sağlığı, renk
  - Akıllı saat: kasa boyutu, hücresel, kordon, batarya sağlığı
  - Dizüstü: işlemci markası ve serisi, RAM, depolama, ekran kartı, ekran boyutu, çözünürlük, yenileme hızı, batarya
    sağlığı, dokunmatik, klavye düzeni (Q / F), işletim sistemi
  - Hazır sistem: işlemci, ekran kartı, RAM, depolama, güç kaynağı, kasa formu, monitör dahil mi
  - Ekran kartı: yonga (NVIDIA / AMD / Intel), seri, bellek, bellek tipi, güç bağlantısı, uzunluk, madencilikte
    kullanıldı mı (sahip bildirir)
  - İşlemci: soket, çekirdek, iş parçacığı, nesil, kutulu / tray, dahili grafik
  - Anakart: soket, yonga seti, form faktörü, bellek tipi, Wi-Fi
  - RAM: kapasite, modül sayısı, tip, hız, CL, RGB
  - Depolama: tip (NVMe / SATA SSD / HDD), kapasite, sağlık %, çalışma saati
  - Güç kaynağı: güç, sertifika, modüler
  - Kasa: form faktörü, yan panel, fan sayısı
  - Soğutma: tip (hava / sıvı), radyatör boyutu, soket uyumu
  - Monitör: boyut, çözünürlük, yenileme hızı, panel, kavisli, ölü piksel var mı
  - Klavye: tip, switch, düzen (Q / F), boyut, kablosuz
  - Mouse: kablosuz, DPI, ağırlık
  - Kulaklık: tip (kulak üstü / kulak içi), bağlantı, mikrofon, gürültü engelleme
  - Mikrofon / hoparlör / web kamerası / ağ cihazı / konsol / oyun kolu: kendi alanları (bağlantı, çözünürlük,
    depolama, model, kol sayısı gibi)

  Filtre davranışı:
  - Bir kategori seçiliyken o kategorinin bütün alanları görünür.
  - Bir grup seçiliyken gruptaki kategorilerin ortak alanları görünür (ör. telefon ve tablette depolama, batarya, renk).
  - Hiçbir şey seçili değilken alan filtreleri görünmez, "Önce kategori seç" ipucu çıkar.
  - Sayılar mevcut filtrelerdeki gibi diğer filtrelere göre hesaplanır.
  - Adres çubuğunda `a.<alan>=değer1,değer2` (seçmeli), `a.<alan>=min-max` (sayı), `a.<alan>=1` (evet / hayır) olarak saklanır.
  - Alanı boş bırakılmış ilanlar o alanın filtresi seçilince listeden çıkar. "Bilgisi girilmemiş N ilan" notu görünür.
  - Yönetici düzenleyicisinde şablon alanları kategoriye göre form olarak çıkar. Hepsi isteğe bağlıdır, doldurulan
    alanlar ilan detayındaki özellik tablosunda görünür.
  - Serbest "özellikler" listesi kalır.
- **Fiyat geçmişi:** yönetici fiyatı düşürünce önceki fiyat ilanla saklanır. Kartta ve detayda 14 gün boyunca
  "Fiyatı düştü", eski fiyat üstü çizili gösterilir.
- **Favoriler:** "Eklediğinden beri ₺X düştü" yazısı. Favoriye eklendiği andaki fiyat tarayıcıda saklanır.
- **Son baktıkların:** son 8 ilan tarayıcıda tutulur, ilanlar sayfasının ve ana sayfanın altında görünür.
- **Karşılaştırma:** karttan ve detaydan "Karşılaştır" (en fazla 3), alt çubuk, `/karsilastir/` sayfası. Tabloda
  fiyat, kondisyon, marka, kategori alanları ve ekstralar bulunur; farklı değerler vurgulanır. Telefonda kaydırılabilir
  sütunlar kullanılır.
- **Fiyat alarmı:** ilan detayında "Fiyat düşerse haber ver". Telefon doğrulanmışsa telefon, yoksa doğrulanmış
  e-posta kullanılır. Hesabım'da alarmlar listelenir ve kaldırılabilir.

### v0.11.0: Süreçler

- **Görmeye gelme:**
  - Ayarlar → Buluşma: hangi günler ve hangi saat aralıkları (sabah / öğle / akşam) sunulur. Buluşma yeri metni
    isteğe bağlıdır ve sahip yazar.
  - İlgi formunda önümüzdeki 7 günden seçim yapılır.
  - Yönetici zamanı onaylar ya da başka bir zaman önerir.
  - Hesabım'a "İlgilendiğim ilanlar" eklenir: durum ve onaylanan zaman.
- **Takaslı teklif:**
  - Teklif formunda "Bir ilanla takas etmek istiyorum" seçilip yayındaki bir ilan seçilir.
  - Teklif sayfasında ve yönetimde ilan, ilan fiyatı ve "fark = ilan fiyatı − fiyat teklifimiz" gösterilir.
  - Fiyat teklifi gelmeden fark gösterilmez, beklenen fiyattan tahmin yapılmaz.
  - İlan satılırsa teklifte uyarı çıkar.
- **Bana sistem topla:**
  - `/sistem-topla/` formu: bütçe, kullanım, oynanan oyunlar / programlar, monitör ve çevre birimi dahil mi, not.
  - Kayıt türü `build-request`.
  - Yönetimde sayfa: öneri metni ve yayındaki ilanlardan bağlantılar.
  - Müşteri öneriyi Hesabım'da ve takip bağlantısıyla görür.
- **Fotoğraf rehberi:** teklif formunun fotoğraf adımında yazılı bir kontrol listesi:
  - kasa önden ve yan kapak açık
  - ekran kartının arka yüzü ve etiketi
  - güç kaynağı etiketi
  - sistem bilgisi ekranı
  - seri numarası

  Örnek görsel uydurulmaz, yalnızca metin ve ikon kullanılır.

## Test

Her sürümde:
- Birim testleri: şablon doğrulama, fiyat geçmişi, bildirim kural matrisi, karşılaştırma.
- API testleri:
  - Ayar uçları yalnız yöneticiye açık.
  - E-posta doğrulama: tek kullanımlık, süreli, başka kaydın adresine erişim yok.
  - Alarm iptal belirteci.
- SMS / e-posta test sağlayıcısı (`log`), yalnız yerel test sunucusunda çalışır.
- Demo e2e ve sunucu e2e'ye yeni akışlar eklenir.
- Telefonda ve masaüstünde ekran görüntüsü kontrolü.

## Builder'a bırakılanlar

Bunlar sahibin kararını değiştirmeyecek ayrıntılar:
- Alan adları ve metinlerin son hali.
- Tablo şeması.
- E-posta HTML şablonunun görünümü (marka renkleri, logo dosyası olduğu gibi kullanılır).
- Karşılaştırma tablosunun yerleşimi.

## Canlıya geçince sahibin yapacakları

- Ayarlar'dan WhatsApp numarasını ve Google bağlantısını kaydetmek.
- `config.php`'ye e-posta (SMTP ya da `mail`) ve NetGSM bilgilerini girmek, test gönderimiyle denemek, anahtarları açmak.
- Posta kutusu için SPF / DKIM.
- Alarm ve bildirim metinlerini hukukçuya göstermek. Bu belge hukuki görüş değildir.
