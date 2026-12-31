import Link from "next/link";
import type { ReactNode } from "react";
import { ClearSiteData } from "@/components/legal/clear-site-data";
import { serverMode } from "@/lib/api";
import { BusinessField, Placeholder } from "@/components/ui/states";
import { site } from "@/lib/site-config";

/*
 * TASLAK METİNLER. Hukuki danışmanlık değildir; mevzuata uygunluk garantisi
 * vermez. Yayından önce bir hukukçu tarafından gözden geçirilmelidir.
 * Köşeli parantez içindeki alanlar işletme bilgileri netleşince doldurulmalıdır.
 */

const Controller = () => (
  <>
    <BusinessField field="legalName" label="İşletme unvanı" /> (<strong>&ldquo;Kurozen Gear&rdquo;</strong>), adres:{" "}
    <BusinessField field="address" label="Adres" />, e-posta: <BusinessField field="email" label="E-posta" />
  </>
);

/** Only the browser-only demo keeps data in the browser; the live site stores it on its server, so the note is left out there. */
const DemoNote = () =>
  serverMode ? null : (
    <p>
      <strong>Demo sürüm notu:</strong> Bu sitenin şu anki demo sürümünde girdiğin bilgiler ve fotoğraflar hiçbir sunucuya
      gönderilmez; yalnızca kullandığın tarayıcıda saklanır ve istediğin zaman{" "}
      <Link href="/yasal/cerez/#tercihler">çerez politikası sayfasından</Link> silinebilir.
    </p>
  );

const kvkk = (
  <>
    <p>
      Bu aydınlatma metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu (&ldquo;KVKK&rdquo;) madde 10 uyarınca, {site.domain}{" "}
      internet sitesini ve Kurozen Gear&rsquo;ın Instagram hesabı üzerinden yürütülen alım satım süreçlerini kullanan kişileri
      bilgilendirmek amacıyla hazırlanmıştır.
    </p>
    <DemoNote />

    <h2>1. Veri Sorumlusu</h2>
    <p>
      <Controller />.
    </p>

    <h2>2. İşlenen Kişisel Veriler</h2>
    <ul>
      <li>
        <strong>Kimlik ve iletişim:</strong> hesap açarsan adın soyadın, e-posta adresin ve cep telefonu numaran; teklif,
        ilgi bildirimi ve talep formlarında yazdığın ad ve telefon numarası. Telefon numaran yalnızca ilanlar, teklifler ve
        talepler için seninle telefonla ya da WhatsApp&rsquo;tan iletişime geçmek için kullanılır; numarana kod, reklam ya da
        kampanya mesajı gönderilmez.
      </li>
      <li>
        <strong>Müşteri işlem bilgileri:</strong> teklif formunda girdiğin cihaz bilgileri, kullanım durumu, beklediğin fiyat,
        açıklamalar, teklif geçmişi ve yazışmalar; takas istediysen seçtiğin ilan; ilan sayfalarından gönderdiğin ilgi
        bildirimleri ve görmeye gelmek istersen seçtiğin gün ve saat aralıkları; parça talebi formunda yazdığın aradığın
        parça, bütçe ve notlar; &ldquo;Bana sistem topla&rdquo; formunda yazdığın bütçe, kullanım amacı, oyunlar ya da
        programlar, ek istekler ve notlar ile sana hazırladığımız öneri; fiyat alarmı kurduğun ilan ve alarmın kurulduğu
        fiyat.
      </li>
      <li>
        <strong>Satış ve garanti kayıtları:</strong> Kurozen&apos;den ürün aldığında teslimde tutulan satış kaydı (adın soyadın,
        telefon numaran, varsa e-posta adresin, ürün, satış fiyatı, teslim tarihi, teslim edilen aksesuarlar, teslimde
        birlikte yapılan kontroller ve garanti süresi) ve teslimi onayladığın zaman; garanti süresinde bildirdiğin sorunun
        açıklaması, eklediğin fotoğraflar, talebin durumu ve sana yazdığımız yanıtlar; yorum yazarsan puanın, yorumun ve
        adının kısaltılmış hâli (örneğin &ldquo;Ayşe K.&rdquo;).
      </li>
      <li>
        <strong>Görsel kayıtlar:</strong> teklif için yüklediğin cihaz fotoğrafları. Fotoğraflarda yüzünün, adresinin ya da
        fatura üzerindeki kişisel bilgilerin görünmemesine dikkat etmeni rica ederiz.
      </li>
      <li>
        <strong>İşlem güvenliği:</strong> e-postana gönderilen kayıt ve giriş kodlarının kayıtları (kodun kendisi değil, tek
        yönlü özeti saklanır ve en geç 10 dakikada geçersiz olur), gönderilen bildirimlerin kaydı (mesaj metni değil; amaç,
        tarih, sonuç ve adresin özeti), <Placeholder value={null} label="canlıda tutulacak log ve IP kayıtları" />.
      </li>
      <li>
        <strong>İlan sayaçları:</strong> ilanların görüntülenme ve favori sayılarını tutmak için IP adresin, gizli bir
        anahtarla tek yönlü özetlenerek (hash) saklanır; IP adresinin kendisi kaydedilmez. Görüntülenme özetleri günlük
        değişir ve en geç birkaç gün içinde silinir; favori özeti, ilanı favorilerden çıkardığında silinir. Bu kayıtlar
        yalnızca sayıların tekrar tekrar artırılmasını önlemek için kullanılır, çerez kullanılmaz.
      </li>
      <li>
        <strong>Hesap güvenliği ve kötüye kullanımın önlenmesi:</strong> hesabına en son hangi bağlantıdan girildiğini
        ve en son ne zaman sitede olduğunu tutarız. Bağlantı için IP adresinin kendisi değil, gizli bir anahtarla tek yönlü
        özeti (hash) saklanır. Kötüye kullanım durumunda bir hesap yasaklanabilir; bu durumda o hesabın e-posta adresinin
        ve telefon numarasının yalnızca tek yönlü özetleri, aynı bilgilerle yeniden kayıt olunmasını önlemek için yasak
        listesinde tutulur. Son çare olarak bir bağlantının siteye erişimi, IP özeti üzerinden süreli ya da süresiz
        engellenebilir.
      </li>
      <li>
        <strong>Pazarlama:</strong> yalnızca izin verirsen ticari elektronik ileti tercihin.
      </li>
    </ul>

    <h2>3. İşleme Amaçları</h2>
    <ul>
      <li>Hesabının oluşturulması ve e-posta adresine gönderilen kodla kayıt olman ve giriş yapman,</li>
      <li>Gönderdiğin tekliflerin alınması, değerlendirilmesi ve sonucunun sana bildirilmesi (e-posta bildirimleri açıksa teklifinin durumu değiştiğinde hesabındaki e-posta adresine bilgilendirme gönderilmesi),</li>
      <li>İlanlarla ilgili taleplerinin yanıtlanması, alım ve satım sürecinin yürütülmesi,</li>
      <li>Parça taleplerinde aradığın ürün bulunduğunda seninle telefonla ya da WhatsApp&rsquo;tan iletişime geçilmesi ve hesabın varsa e-postayla haber verilmesi,</li>
      <li>Görmeye gelmek istediğin ilan için zamanın planlanması ve onaylanan ya da önerilen zamanın sana bildirilmesi; rezerve bir ilan yeniden satışa çıktığında sana haber verilmesi,</li>
      <li>&ldquo;Bana sistem topla&rdquo; talebine uygun bir sistem önerisi hazırlanması ve önerinin sana iletilmesi,</li>
      <li>Takaslı tekliflerde seçtiğin ilanla aradaki farkın hesaplanması,</li>
      <li>Fiyat alarmı kurduğun ilanın fiyatı düştüğünde ya da ilan satıldığında hesabındaki e-posta adresine bilgilendirme gönderilmesi (alarmı kaldırdığında ya da ilan satılınca bu kayıt silinir),</li>
      <li>Satışın ve teslimin kayıt altına alınması, teslim tutanağının hazırlanması, satın aldığın ürünün Hesabım sayfanda gösterilmesi, garanti taleplerinin değerlendirilip sonuçlandırılması ve teslimden yaklaşık bir hafta sonra ürünün nasıl gittiğini soran tek bir bilgilendirme e-postası gönderilmesi,</li>
      <li>Yorum yazarsan, onaylandıktan sonra yorumunun puanı, metni, adının kısaltılmış hâli ve aldığın ürünün adıyla sitede &ldquo;Doğrulanmış alım&rdquo; olarak yayımlanması (yorum yazmak isteğe bağlıdır; yayımlanmasını istemezsen bize yazman yeterli),</li>
      <li>Blogda yazdığın yorum onaylanıp yayımlandığında hesabındaki e-posta adresine tek bir bilgilendirme gönderilmesi,</li>
      <li>
        Bir ilana soru sorarsan sorunun ve yanıtımızın ilan sayfasında adın olmadan yayımlanması, sorunun yanıtlandığını
        hesabındaki e-posta adresine bir kez bildirmemiz ve sorularının Hesabım sayfasında gösterilmesi (soruların bağlantı,
        e-posta adresi ya da telefon numarası içeremez; sorunun yayından kaldırılmasını istersen bize yazman yeterli),
      </li>
      <li>Hesabım sayfasında ya da blog yazılarının altında blog bültenini kendin açarsan, yeni bir yazı yayımlandığında hesabındaki e-posta adresine duyuru gönderilmesi (bülten isteğe bağlıdır, kutu işaretsiz gelir; her e-postadaki bağlantıyla ya da Hesabım&rsquo;dan istediğin an kapatabilirsin; izni verdiğin tarih kaydedilir, kapattığında silinir),</li>
      <li>Bilgi güvenliğinin sağlanması ve kötüye kullanımın önlenmesi,</li>
      <li>Mevzuattan doğan yükümlülüklerin yerine getirilmesi,</li>
      <li>İzin vermen hâlinde kampanya ve duyuruların iletilmesi.</li>
    </ul>

    <h2>4. Hukuki Sebepler</h2>
    <p>Kişisel verilerin KVKK madde 5/2 kapsamında aşağıdaki hukuki sebeplere dayanılarak işlenir:</p>
    <ul>
      <li>bir sözleşmenin kurulması veya ifasıyla doğrudan ilgili olması (hesap, teklif ve satış süreçleri),</li>
      <li>veri sorumlusunun hukuki yükümlülüğünü yerine getirebilmesi için zorunlu olması,</li>
      <li>bir hakkın tesisi, kullanılması veya korunması için zorunlu olması,</li>
      <li>temel hak ve özgürlüklerine zarar vermemek kaydıyla veri sorumlusunun meşru menfaati (işlem güvenliği).</li>
    </ul>
    <p>
      Ticari elektronik ileti gönderimi ise yalnızca açık rızana ve ileti onayına dayanır. Kayıt ve giriş kodu, teklif durumu ve
      talep ettiğin parçanın bulunduğuna dair e-postalar, başlattığın bir işlemle ilgili bilgilendirme amacı taşır; kampanya
      veya duyuru içermez.
    </p>

    <h2>5. Aktarım</h2>
    <p>
      Kişisel verilerin, yukarıdaki amaçlarla sınırlı olarak; hizmet aldığımız barındırma ve e-posta sağlayıcılarına (
      <Placeholder value={null} label="sağlayıcı adları ve ülkeleri" />) ve talep hâlinde yetkili kamu kurum ve kuruluşlarına
      aktarılabilir. Sağlayıcılardan biri yurt dışında ise aktarım KVKK madde 9 kapsamında ayrıca değerlendirilmelidir.
    </p>
    <p>
      Canlı sitede formları otomatik gönderimlere karşı korumak için Cloudflare Turnstile kullanılabilir. Bu durumda form
      gönderirken tarayıcı ve cihaz bilgilerin (IP adresi dahil) robot olup olmadığını anlamak için Cloudflare&apos;e iletilir;
      formdaki ad, telefon ve mesaj bilgilerin iletilmez. Cloudflare yurt dışında veri işleyebilir.
    </p>

    <h2>6. Toplama Yöntemi</h2>
    <p>
      Kişisel verilerin, site üzerindeki giriş, teklif ve ilgi formları ile Instagram üzerinden yürüttüğümüz yazışmalar
      aracılığıyla elektronik ortamda toplanır.
    </p>

    <h2>7. Saklama Süresi</h2>
    <p>
      Kişisel verilerin işleme amacının gerektirdiği süre ve ilgili mevzuatta öngörülen süreler boyunca saklanır; süre sonunda
      silinir, yok edilir veya anonim hâle getirilir. Planlanan süreler: <Placeholder value={null} label="saklama süreleri tablosu" />.
    </p>
    <p>
      <strong>Hesabını silme:</strong> hesabını istediğin zaman Hesabım sayfasındaki &ldquo;Hesabımı kalıcı olarak
      sil&rdquo; düğmesiyle, e-posta adresine gönderilen kodla silebilirsin. Silindiğinde adın, e-posta adresin, telefon
      numaran, oturumların, fiyat alarmların, yazdığın yorumlar ve yanıtlanmamış soruların silinir. Yanıtlanmış
      soruların ilan sayfasında zaten adsız göründüğü için yanıtımızla birlikte adsız kalır. Gönderdiğin teklifler, talepler, satış ve
      garanti kayıtları alım satım sürecinin kaydı olarak adın, numaran ve e-posta adresin olmadan kalır. Hesabın yasaklanmışsa e-posta ve telefon özetleri yasak listesinde kalabilir.
    </p>

    <h2>8. Hakların</h2>
    <p>KVKK madde 11 uyarınca; kişisel verilerinin</p>
    <ul>
      <li>işlenip işlenmediğini öğrenme, işlenmişse buna ilişkin bilgi talep etme,</li>
      <li>işlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,</li>
      <li>yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,</li>
      <li>eksik veya yanlış işlenmişse düzeltilmesini, KVKK madde 7 şartları çerçevesinde silinmesini veya yok edilmesini isteme ve bu işlemlerin aktarıldığı üçüncü kişilere bildirilmesini isteme,</li>
      <li>münhasıran otomatik sistemlerle analiz edilmesi suretiyle aleyhine bir sonucun ortaya çıkmasına itiraz etme,</li>
      <li>kanuna aykırı işlenmesi sebebiyle zarara uğraman hâlinde zararın giderilmesini talep etme</li>
    </ul>
    <p>haklarına sahipsin.</p>

    <h2>9. Başvuru</h2>
    <p>
      Taleplerini, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ&rsquo;e uygun olarak{" "}
      <BusinessField field="email" label="E-posta" /> adresine ya da <BusinessField field="address" label="Adres" /> adresine
      yazılı olarak iletebilirsin. Başvurun en geç otuz gün içinde ücretsiz olarak sonuçlandırılır; işlemin ayrıca bir maliyet
      gerektirmesi hâlinde Kişisel Verileri Koruma Kurulunca belirlenen tarifedeki ücret alınabilir.
    </p>
  </>
);

const privacy = (
  <>
    <p>
      Bu politika, {site.domain} sitesinde hangi bilgilerin neden tutulduğunu ve nasıl korunduğunu sade bir dille anlatır.
      Kişisel verilerin işlenmesine ilişkin yasal bilgilendirme için <Link href="/yasal/kvkk-aydinlatma/">KVKK aydınlatma metnine</Link>{" "}
      bakabilirsin.
    </p>
    <DemoNote />
    <h2>Topladığımız Bilgiler</h2>
    <ul>
      <li>Hesap açarsan adın soyadın, e-posta adresin ve cep telefonu numaran (numarana kod ya da reklam gönderilmez; yalnızca seninle iletişim için kullanılır),</li>
      <li>Teklif formunda girdiğin cihaz bilgileri, açıklamalar ve fotoğraflar,</li>
      <li>İlan sayfasında ilgi bildirirken ya da birden fazla ilanı “Birlikte al” ile sorarken paylaştığın ad, telefon ve mesaj ile seçtiğin ilanlar,</li>
      <li>Parça talebi formunda paylaştığın ad, telefon, aradığın parça, bütçe ve notlar,</li>
      <li>&ldquo;Bana sistem topla&rdquo; formunda paylaştığın ad, telefon, bütçe, kullanım amacı ve notlar; görmeye gelmek istersen seçtiğin zamanlar,</li>
      <li>Tema tercihi ve favori ilanların gibi yalnızca tarayıcında tutulan tercihler.</li>
    </ul>
    <h2>Bilgileri Nasıl Kullanıyoruz</h2>
    <p>
      Bilgilerini yalnızca seni tanımak, tekliflerini değerlendirmek, taleplerine dönüş yapmak ve alım satım sürecini yürütmek
      için kullanırız. Ayrıca izin vermediğin sürece sana kampanya mesajı göndermeyiz.
    </p>
    <h2>Paylaşım</h2>
    <p>
      Bilgilerini satmayız. Yalnızca hizmeti sunmak için gereken sağlayıcılarla (
      <Placeholder value={null} label="barındırma, e-posta ve depolama sağlayıcıları" />) ve yasal zorunluluk hâlinde yetkili
      kurumlarla paylaşırız.
    </p>
    <h2>Güvenlik</h2>
    <p>
      Canlı sürümde veriler şifreli bağlantı (HTTPS) üzerinden iletilecek, yönetim paneline erişim sunucu tarafında
      yetkilendirmeyle sınırlandırılacaktır. Uygulanacak diğer teknik ve idari tedbirler:{" "}
      <Placeholder value={null} label="güvenlik tedbirleri" />.
    </p>
    <h2>Saklama</h2>
    <p>
      Bilgilerin, amacın gerektirdiği ve mevzuatın öngördüğü süre boyunca saklanır: <Placeholder value={null} label="saklama süreleri" />.
    </p>
    <h2>Değişiklikler</h2>
    <p>Bu politika güncellenirse yeni sürüm bu sayfada yayımlanır ve yürürlük tarihi güncellenir.</p>
    <h2>İletişim</h2>
    <p>
      Sorularını <BusinessField field="email" label="E-posta" /> adresine ya da Instagram&rsquo;dan @{site.instagram.handle}{" "}
      hesabına iletebilirsin.
    </p>
  </>
);

const storageRows: Array<[string, string, string, string]> = [
  ["kurozen:theme", "Tarayıcı depolaması (yerel)", "Açık / koyu tema tercihini hatırlar.", "Sen silene kadar"],
  ["kurozen:session", "Tarayıcı depolaması (yerel)", "Giriş yaptığında hesabının adını, e-postasını ve telefonunu tutar; formlar bunlarla dolar.", "Çıkış yapana kadar"],
  ["kurozen:otp", "Tarayıcı depolaması (oturum)", "Demo sürümde kayıt ve giriş kodunu kısa süre tutar.", "En fazla 3 dakika / sekme kapanana kadar"],
  ["kurozen:demo-accounts", "Tarayıcı depolaması (yerel)", "Demo sürümde açtığın deneme hesaplarını tutar.", "Sen silene kadar"],
  ["kurozen:offer-draft", "Tarayıcı depolaması (yerel)", "Yarım kalan teklif formunu taslak olarak saklar.", "Gönderene ya da silene kadar"],
  ["kurozen:db:v1", "Tarayıcı depolaması (yerel)", "Demo sürümde ilan, teklif ve ilgi bildirimlerini tutar.", "Sen silene kadar"],
  ["kurozen-demo (IndexedDB)", "Tarayıcı veritabanı", "Demo sürümde yüklediğin fotoğrafları tutar.", "Sen silene kadar"],
  ["kurozen:storage-notice", "Tarayıcı depolaması (yerel)", "Bilgilendirme kutusunu gördüğünü hatırlar.", "Sen silene kadar"],
  ["kurozen:tei-izin", "Tarayıcı depolaması (yerel)", "İsteğe bağlı ticari ileti tercihini tutar.", "Sen değiştirene kadar"],
  ["kurozen:admin-demo", "Tarayıcı depolaması (yerel)", "Demo yönetim paneli oturumunu tutar.", "Oturum kapatılana kadar"],
  ["kurozen:favoriler", "Tarayıcı depolaması (yerel)", "Favorilere eklediğin ilanları hatırlar.", "Sen silene kadar"],
  ["kurozen:karsilastir", "Tarayıcı depolaması (yerel)", "Karşılaştırmaya eklediğin ilanları hatırlar.", "Sen silene kadar"],
  ["kurozen:birlikte-al", "Tarayıcı depolaması (yerel)", "“Birlikte al” listene eklediğin ilanları hatırlar.", "Gönderene ya da silene kadar"],
  [
    "kurozen:kayitlarim",
    "Tarayıcı depolaması (yerel)",
    "Gönderdiğin tekliflerin ve parça taleplerinin gizli takip anahtarlarını tutar; bunlar olmadan kayıtlarını bu tarayıcıda göremezsin.",
    "Çıkış yapana ya da silene kadar",
  ],
  [
    "kz_customer",
    "Çerez (zorunlu)",
    "Canlı sitede e-postana gelen kodla giriş yaptığında oturumunu tutar; tekliflerini ve taleplerini başka cihazdan da görebilmen bunu sağlar. Yalnızca giriş yaptığında konur.",
    "Çıkış yapana ya da en geç 30 gün",
  ],
  [
    "Cloudflare Turnstile",
    "Cloudflare çerezleri / depolaması (zorunlu, üçüncü taraf)",
    "Canlı sitede bot koruması açıksa formları otomatik gönderimlere karşı korur. Yalnızca form içeren sayfalarda yüklenir.",
    "Cloudflare'in politikasına göre",
  ],
  [
    "kz_admin",
    "Çerez (zorunlu, yalnızca yöneticiler)",
    "Yönetim paneline giriş yapan yöneticinin oturumunu tutar. Ziyaretçilere konmaz.",
    "Tarayıcı kapanana, çıkış yapılana ya da en geç 12 saat",
  ],
];

const cookies = (
  <>
    <p>
      Bu sayfa, {site.domain} sitesinin tarayıcında sakladığı bilgileri ve bunları nasıl yönetebileceğini açıklar. Site şu an{" "}
      <strong>yalnızca çalışması için zorunlu olan</strong> tarayıcı depolamasını kullanır; analiz, reklam veya sosyal medya
      çerezi kullanılmaz. Yazı tipleri sitenin kendi sunucusundan yüklenir, üçüncü taraf bir hizmete istek gönderilmez.
    </p>
    <h2>Kullanılan Depolama Alanları</h2>
    <div className="not-prose -mx-1 overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line text-xs text-subtle">
          <tr>
            <th scope="col" className="px-1 py-2 font-medium">Ad</th>
            <th scope="col" className="px-1 py-2 font-medium">Tür</th>
            <th scope="col" className="px-1 py-2 font-medium">Amaç</th>
            <th scope="col" className="px-1 py-2 font-medium">Süre</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line text-muted">
          {storageRows.map(([name, kind, purpose, duration]) => (
            <tr key={name}>
              <td className="px-1 py-2.5 font-mono text-xs text-fg">{name}</td>
              <td className="px-1 py-2.5">{kind}</td>
              <td className="px-1 py-2.5">{purpose}</td>
              <td className="px-1 py-2.5">{duration}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <p>
      Bunların tamamı sitenin istediğin hizmeti sunabilmesi için zorunlu niteliktedir; bu nedenle ayrıca onay istenmez. İleride
      analiz veya pazarlama amaçlı bir araç eklenirse, bu araçlar yalnızca açık onayınla ve kolayca geri alabileceğin bir
      tercih paneliyle çalıştırılacaktır.
    </p>
    <h2 id="tercihler">Tercihlerin</h2>
    <p>
      Tarayıcının ayarlarından site verilerini istediğin zaman silebilirsin. Aşağıdaki butonla da bu sitenin bu tarayıcıda
      sakladığı tüm verileri tek seferde silebilirsin.
    </p>
    <ClearSiteData />
  </>
);

const terms = (
  <>
    <p>
      Bu koşullar, {site.domain} sitesini ve site üzerinden sunulan hesap, ilan ve teklif hizmetlerini kullanımını düzenler.
      Siteyi kullanarak bu koşulları kabul etmiş olursun.
    </p>
    <h2>1. Taraflar ve Hizmet</h2>
    <p>
      Hizmet, <Controller /> tarafından sunulur. Kurozen Gear, {site.serviceArea} içinde ikinci el bilgisayar sistemleri ve
      parçaları alır ve satar. Site; Kurozen Gear ilanlarının yayınlanması ve kullanıcıların sistemleri için teklif göndermesi
      amacıyla kullanılır. Sitede ödeme alınmaz.
    </p>
    <h2>2. Hesap</h2>
    <p>
      Hesap, cep telefonu numarası ve tek kullanımlık doğrulama koduyla açılır. Numaranın sana ait olduğunu ve doğrulama
      kodunu kimseyle paylaşmayacağını kabul edersin.
    </p>
    <h2>3. Teklifler</h2>
    <ul>
      <li>Teklif formunda verdiğin bilgilerin ve fotoğrafların doğru olduğunu ve cihaz üzerinde satış yetkine sahip olduğunu beyan edersin.</li>
      <li>Teklif göndermek bir satış sözleşmesi değildir; Kurozen Gear&rsquo;ı veya seni alım satıma zorunlu kılmaz.</li>
      <li>Kurozen Gear teklifleri değerlendirmeme ya da reddetme hakkını saklı tutar.</li>
      <li>Kabul edilen tekliflerde nihai tutar ve teslim koşulları, cihaz yerinde incelendikten sonra taraflarca belirlenir: <Placeholder value={null} label="işletmenin onaylayacağı süreç" />.</li>
    </ul>
    <h2>4. İlanlar</h2>
    <p>
      İlanlardaki bilgiler, fiyatlar ve stok durumu önceden haber verilmeksizin değişebilir. İlana ilgi bildirmek ya da birden
      fazla ilan için birlikte alım isteği göndermek satın alma taahhüdü değildir; Kurozen Gear&apos;ın yazdığı paket fiyatı bir
      öneridir ve ilanları ayırmaz. Satışlar şimdilik yalnızca {site.serviceArea} içinde yapılır.
    </p>
    <h2>5. Yasaklanan Kullanımlar</h2>
    <ul>
      <li>Çalıntı, kayıp veya üzerinde hak iddiası bulunan cihazlar için teklif göndermek,</li>
      <li>Başkasına ait fotoğrafları ya da yanıltıcı bilgileri kullanmak,</li>
      <li>Sitenin işleyişini bozmaya yönelik girişimlerde bulunmak.</li>
    </ul>
    <h2>6. Fikri Mülkiyet</h2>
    <p>Kurozen Gear adı, logosu ve sitedeki içerikler izinsiz kullanılamaz.</p>
    <h2>7. Sorumluluk</h2>
    <p>
      <Placeholder value={null} label="Sorumluluğun sınırlandırılmasına ilişkin madde; hukukçu tarafından yazılmalıdır" />. Tüketici
      sıfatıyla sahip olduğun yasal haklar saklıdır.
    </p>
    <h2>8. Değişiklikler ve Uygulanacak Hukuk</h2>
    <p>
      Bu koşullar güncellenebilir; güncel sürüm bu sayfada yayımlanır. Uyuşmazlıklarda Türkiye Cumhuriyeti hukuku uygulanır;
      tüketici işlemlerinde ilgili mevzuatta belirtilen tüketici hakem heyetleri ve tüketici mahkemeleri yetkilidir.
    </p>
  </>
);

const preInfo = (
  <>
    <p>
      <strong>Uygulanabilirlik:</strong> Şu an sitede sepet ve online ödeme yoktur. Satışın mesajlaşma gibi uzaktan iletişim
      araçlarıyla kesinleştiği ve ürünün sonradan teslim edildiği durumlarda 6502 sayılı Tüketicinin Korunması Hakkında Kanun
      ve Mesafeli Sözleşmeler Yönetmeliği kapsamında ön bilgilendirme ve mesafeli satış sözleşmesi gerekebilir. Satışın
      tamamen yüz yüze kurulduğu durumlar ayrıca değerlendirilmelidir. Aşağıdaki metin bu durumlar için hazırlanmış bir
      şablondur.
    </p>
    <h2>1. Satıcı Bilgileri</h2>
    <ul>
      <li>Unvan: <BusinessField field="legalName" label="İşletme unvanı" /></li>
      <li>Adres: <BusinessField field="address" label="Adres" /></li>
      <li>Telefon: <BusinessField field="phone" label="Telefon" /></li>
      <li>E-posta: <BusinessField field="email" label="E-posta" /></li>
      <li>Vergi dairesi / no: <BusinessField field="taxOffice" label="Vergi dairesi" /> / <BusinessField field="taxNumber" label="Vergi no" /></li>
      <li>MERSİS no: <BusinessField field="mersis" label="MERSİS no" /></li>
      <li>KEP adresi: <BusinessField field="kep" label="KEP adresi" /></li>
    </ul>
    <h2>2. Ürün ve Fiyat</h2>
    <p>
      Ürünün temel nitelikleri, kondisyonu ve vergiler dâhil toplam satış fiyatı ilgili ilan sayfasında ve satış öncesi
      yazışmada belirtilir: <Placeholder value={null} label="ürün, adet, fiyat" />. İkinci el ürünlerde kullanım izleri ve bilinen
      kusurlar ilanda açıkça yazılır.
    </p>
    <h2>3. Ödeme ve Teslim</h2>
    <p>
      Ödeme şekli: <Placeholder value={null} label="ödeme yöntemi (ör. teslimde nakit / havale)" />. Teslim şekli ve yeri:{" "}
      {site.serviceArea} içinde <Placeholder value={null} label="teslim şekli" />. Teslim süresi:{" "}
      <Placeholder value={null} label="teslim süresi" />.
    </p>
    <h2>4. Cayma Hakkı</h2>
    <p>
      Mesafeli sözleşmelerde tüketici, malı teslim aldığı günden itibaren on dört gün içinde herhangi bir gerekçe göstermeksizin
      ve cezai şart ödemeksizin sözleşmeden cayma hakkına sahiptir. Cayma bildirimi <BusinessField field="email" label="E-posta" />{" "}
      adresine iletilebilir. Cayma hâlinde iade şartları ve geri ödeme süresi:{" "}
      <Placeholder value={null} label="iade adresi, geri ödeme süresi" />.
    </p>
    <h2>5. Şikâyet ve İtiraz</h2>
    <p>
      Şikâyet ve itirazlar için yukarıdaki iletişim kanalları kullanılabilir. Tüketiciler, Ticaret Bakanlığınca her yıl ilan
      edilen parasal sınırlar dâhilinde tüketici hakem heyetlerine, bu sınırların üzerindeki uyuşmazlıklarda tüketici
      mahkemelerine başvurabilir.
    </p>
  </>
);

const returns = (
  <>
    <p>
      Bu sayfa, Kurozen Gear&rsquo;dan yapılan alışverişlerde teslim, iade ve garanti konularını özetler. Metin, işletmenin
      gerçek uygulaması netleştikçe güncellenmelidir.
    </p>
    <h2>Teslimat</h2>
    <ul>
      <li>Satış ve teslimat şimdilik yalnızca {site.serviceArea} içinde yapılır.</li>
      <li>Teslim şekli: <Placeholder value={null} label="elden teslim yeri, kurye vb." />.</li>
      <li>Teslim sırasında ürünü kontrol etmeni ve varsa uyuşmazlığı o anda bildirmeni öneririz.</li>
    </ul>
    <h2>İptal</h2>
    <p>
      Teslimden önce satıştan vazgeçmek istersen bizimle iletişime geçebilirsin. Ön ödeme alındıysa iade koşulları:{" "}
      <Placeholder value={null} label="ön ödeme ve iade koşulları" />.
    </p>
    <h2>Cayma ve İade</h2>
    <p>
      Satış uzaktan iletişim araçlarıyla kurulduysa, mevzuattaki şartlar çerçevesinde teslimden itibaren on dört günlük cayma
      hakkın vardır (ayrıntılar <Link href="/yasal/on-bilgilendirme/">ön bilgilendirme</Link> sayfasında). Yüz yüze kurulan
      satışlarda kanuni cayma hakkı bulunmaz; Kurozen Gear sorunsuz çalışan üründe fikir değişikliği nedeniyle iade
      yapmaz. Kurozen garantisi kapsamındaki üründe ayıp ya da kusur çıkarsa onarım, değişim ya da geri alım sunulur;
      kanundan doğan seçimlik hakların saklıdır.
    </p>
    <h2>Garanti ve Ayıplı Ürün</h2>
    <p>
      İkinci el ürünlerde üretici garantisinin devam edip etmediği ilan sayfasında belirtilir. Kurozen Gear&rsquo;ın kendi
      sunduğu garanti, ilanda &ldquo;1 ay Kurozen garantisi&rdquo; yazan ürünlerde teslim gününden başlayarak 30 gündür;
      kapsamı ve başvuru adımları <Link href="/garanti/">garanti</Link> sayfasındadır. Ürünün ilanda
      belirtilmeyen bir ayıbı ortaya çıkarsa, 6502 sayılı Tüketicinin Korunması Hakkında Kanun kapsamındaki yasal hakların
      saklıdır.
    </p>
  </>
);

const commercial = (
  <>
    <p>
      Kurozen Gear, 6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun ve Ticari İletişim ve Ticari Elektronik
      İletiler Hakkında Yönetmelik uyarınca, kampanya ve duyuru amaçlı ticari elektronik iletileri yalnızca önceden onay
      veren kişilere gönderir.
    </p>
    <h2>İzin Metni</h2>
    <p>
      &ldquo;Kurozen Gear&rsquo;ın kampanya, yeni ilan ve duyurularından SMS yoluyla haberdar olmak istiyorum. Bu izni
      istediğim zaman ücretsiz olarak geri alabileceğimi biliyorum.&rdquo;
    </p>
    <h2>Önemli Noktalar</h2>
    <ul>
      <li>Bu izin isteğe bağlıdır; vermemen hesap açmana veya teklif göndermene engel değildir.</li>
      <li>İzin kutusu hiçbir zaman önceden işaretli gelmez ve zorunlu onaylardan ayrı tutulur.</li>
      <li>
        İznini istediğin zaman iletilerdeki ret yöntemiyle ya da bizimle iletişime geçerek ücretsiz olarak geri
        alabilirsin.
      </li>
      <li>Teklifinle ilgili bilgilendirmeler (ör. durum değişikliği) ticari ileti sayılmaz ve bu izinden bağımsızdır.</li>
      <li>
        Canlı kullanımda izinlerin İleti Yönetim Sistemi&rsquo;ne (İYS) kaydedilmesi gerekir: <Placeholder value={null} label="İYS kaydı" />.
      </li>
    </ul>
  </>
);

export const legalBodies: Record<string, ReactNode> = {
  "kvkk-aydinlatma": kvkk,
  gizlilik: privacy,
  cerez: cookies,
  "kullanim-kosullari": terms,
  "on-bilgilendirme": preInfo,
  "iade-teslimat": returns,
  "ticari-ileti": commercial,
};
