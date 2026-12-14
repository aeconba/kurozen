# Güven sistemi (v0.15 – v0.19) — tasarım

## Amaç

Kurozen Gear'ı kopyalanması zor kılan şey özellik değil; **her cihazda tekrarlanan süreç**, **zamanla biriken
satış verisi** ve **gerçek alıcıların izi**. Bu beş sürüm bunları siteye ve panele işler. Kullanıcının kararları:

- **Garanti:** her ürüne teslimden itibaren **1 ay** (30 gün) Kurozen garantisi.
- **İade / geri alım:** yalnızca **ayıplı veya kusurlu** üründe. Fikir değişikliği iadesi yok (satış yüz yüze).
- "Bütün önerilenleri en iyi hâliyle istiyorum": 7 öneri de yapılır.

## Değişmeyen kurallar

- Uydurma yok: test sonucu, skor, yorum, sayı, istatistik **yalnızca gerçek veriden** gelir. Şablonlar yalnızca
  başlık önerir; değeri yönetici girer, girilmeyen madde yayımlanmaz. Yeterli veri yoksa sayı gösterilmez.
- Kişisel veri herkese açık JSON'a girmez. İlan kaydı (`listing`) bütünüyle herkese açıktır; seri numarası, maliyet,
  alıcı bilgisi ayrı ve yalnızca yöneticinin okuduğu kayıtlarda durur.
- "Yenilenmiş" sözcüğü ürün nitelemesi olarak kullanılmaz (Yenilenmiş Ürünlerin Satışı Hakkında Yönetmelik yetkili
  yenileme merkezi ister). Metinler "kontrol edilmiş ikinci el" der.
- Garanti metni hukuki danışmanlık değildir; tüketicinin kanundan doğan hakları saklı tutulur, metin hukukçu
  kontrolü için README'de işaretlenir.
- Canlı site gerçek müşterili: önizleme (sunucusuz) derlemesi için ek iş yok; sunucu isteyen parçalar orada gizlenir.
- Slogan e-postalarda yok. Her sürüm: testler, sürüm numarası, push, cPanel paketi.

## Yaklaşımlar

1. **Her şeyi ilan kaydına koymak:** basit ama ilan herkese açık; seri no, maliyet, alıcı sızar. Reddedildi.
2. **İlan + ayrı gizli kayıt türleri (seçilen):** herkese açık rapor ilanın içinde; `device`, `sale`, `issue`,
   `review` ayrı kayıt türleri, yöneticiye açık; müşteriye ait olanlar mevcut `owner = 'c:<id>'` mekanizmasıyla
   Hesabım'a gelir. Sunucu herkese açık özetleri (pasaport, yorumlar, fiyat verisi) hesaplayıp verir.
3. **Ayrı bir servis / tablo seti:** gereksiz ağır; mevcut kayıt + sürüm + işlem geçmişi altyapısını kaybeder.

## v0.15 — Kontrol Raporu, cihaz pasaportu, garanti

- **Kontrol Raporu** (`listing.inspection`, herkese açık): `checkedAt`, `checkedBy` (yönetici görünen adı), maddeler
  `{id, label, result: ok|note|fail, value?, note?}`, test ekranı fotoğrafları (en çok 8), kısa özet.
  Kategoriye göre öneri şablonu (`src/lib/inspection.ts`); yönetici maddeyi ekler, değeri yazar, sonucu seçer;
  özel madde de eklenebilir. Sunucu doğrular (uzunluklar, sonuç türü, tarih geleceğe olamaz, fotoğraflar).
  Sitede: ilan kartında "Kontrol raporlu" rozeti, ilan sayfasında rapor bölümü, yazdırılabilir rapor sayfası
  `/ilan/rapor/?id=` (ilana giden QR kodlu), ilan listesinde "Kontrol raporlu" filtresi.
- **Cihaz pasaportu:** gizli `device` kaydı (id = ilan id): seri no, alış tarihi, kaynak teklif (isteğe bağlı), not.
  Sunucu `passport/view&id=` ile herkese açık özet verir: seri numarasının son 4 hanesi, olaylar (alındı, kontrol
  edildi, ilana çıktı, satıldı, aynı seri numarasıyla daha önceki ilanlar: önce satıldı, sonra Kurozen'e geri döndü)
  ve garanti durumu. Kişisel veri yok. Panelde aynı seri no başka ilanda varsa uyarı ve bağlantı.
- **Garanti:** ilanda `kzWarrantyDays` (yeni ilanlarda 30; 0 = garantisiz, "olduğu gibi" satış). İlan sayfasında
  "1 ay Kurozen garantisi" ve `/garanti/` sayfası: süre, kapsam, kapsam dışı (öneri, düzenlenebilir), süreç,
  ayıplı / kusurlu üründe onarım, değişim ya da geri alım; fikir değişikliği iadesi yok; yasal haklar saklı.

## v0.16 — Satış, teslim tutanağı, satış sonrası, gerçek alıcı yorumu

- **Satış kaydı** (`sale`, gizli; alıcının hesabı varsa owner = müşteri): satış no, ilan, fiyat, tarih, garanti
  bitişi, alıcı adı / telefonu / e-postası, teslim kontrol listesi. İlanı "satıldı" yapan yönetici "Satışı kaydet"
  penceresini doldurur.
- **Teslim tutanağı:** kontrol listesi (cihaz çalışırken gösterildi, kontrol raporu birlikte incelendi, teslim edilen
  aksesuarlar, garanti koşulları anlatıldı) + not; yazdırılabilir sayfa. Alıcı Hesabım'da "Teslim aldım, bilgiler
  doğru" diye onaylar (tarihli).
- **Hesabım → Satın aldıklarım:** tutanak, kontrol raporu, garanti geri sayımı.
- **Sorun bildir** (`issue`, müşteriye ait): garanti süresinde açıklama + fotoğraf; panelde "Garanti talepleri",
  durumlar (alındı, inceleniyor, onarım, değişim, geri alım, kapsam dışı) ve müşteriye e-posta.
- **Satış sonrası e-posta:** teslimden 7 gün sonra "nasıl gidiyor, yorum bırak" (bir kez; bildirim kapalıysa yok).
  Paylaşımlı hostingde cron gerekmesin diye istekler sırasında en çok 10 dakikada bir çalışan iş.
- **Yorum** (`review`): yalnızca satış kaydı olan hesap, satış başına bir; puan 1–5 + metin. Yönetici yayımlar ya
  da gizler, metni değiştiremez. Sitede ad + soyadın baş harfi, ürün, tarih, "Doğrulanmış alım". Ortalama yalnızca
  en az 3 yayımlanmış yorum varsa.

## v0.17 — Kendi verinle fiyat, anlık ön değerleme

- **Fiyat geçmişi:** satılmış ilanlardan (gerçek satış fiyatı varsa o) aynı kategori + marka + model için son 90
  gün: adet ve ortalama / aralık. En az 2 satış yoksa gösterilmez. İlan sayfasında "Bu modelin bizdeki geçmişi".
- **Ön değerleme:** "Sistemini sat" akışında kategori + model + durum seçilince kendi kabul edilmiş tekliflerinden
  aralık. En az 3 benzer kayıt yoksa "yeterli veri yok, teklif gönder". Bağlayıcı değil notu.

## v0.18 — Sistem topla: uyumluluk ve yükseltme

- Seçilen parçalarda kural tabanlı kontrol: işlemci–anakart soketi, RAM nesli, güç kaynağı yeterliliği (bileşen
  watt değerleri ilan özelliklerinden), kasa form faktörü / kart uzunluğu (veri varsa). Veri eksikse "kontrol
  edilemedi" der, tahmin etmez.
- **Yükseltme:** "Kartını ver, şu modele geç": takaslı teklif akışına ilan önerisiyle bağlanır; fark tutarı
  yalnızca yönetici teklif verince kesinleşir.

## v0.19 — İşletme paneli

- `device` kaydına alış maliyeti ve ek masraflar (gizli). Satış kaydıyla kâr, stokta bekleme süresi, kategori
  bazında satış hızı, aylık özet (adet, ciro, kâr) panelde "Raporlar". Hiçbiri herkese açık değil.

## Kurucuya kalan

- Kod içi adlar, sayfa düzeni, şablon başlıkları, ikonlar.
- Kapsam dışı maddeler garanti sayfasında öneri olarak yazılır ve düzenlenebilir işaretlenir.
