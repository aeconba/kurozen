import { serverMode } from "@/lib/api";
import { site } from "@/lib/site-config";

type Faq = { q: string; a: string };

/** Yalnızca işletmenin verdiği bilgilere ve sitenin gerçekten yaptıklarına dayanan cevaplar. Süre, garanti veya ödeme vaadi içermez. */
const common: Faq[] = [
  {
    q: "Fiziksel bir mağazanız var mı?",
    a: `Şu an yok. Satışlar bu site ve Instagram hesabımız (@${site.instagram.handle}) üzerinden yürüyor.`,
  },
  {
    q: "Antalya dışına satış yapıyor musunuz?",
    a: `Şimdilik yalnızca ${site.serviceArea} içinde alım ve satış yapıyoruz.`,
  },
  {
    q: "Sitede kartla ödeme yapabilir miyim?",
    a: "Hayır. Sitede sepet ya da online ödeme yok. Beğendiğin ilan için ilgini bildir ya da Instagram'dan yaz; ödeme ve teslim ayrıntılarını birlikte belirleriz.",
  },
  {
    q: "Birkaç ilanı birlikte alırsam fiyat değişir mi?",
    a: "İlgilendiğin ilanlarda “Birlikte al”a bas, listeni açıp “Birlikte almak istiyorum” de. Hepsi için tek bir paket fiyatı hazırlayıp Hesabım'da gösteririz. Bu bir sepet değil; ödeme alınmaz, ilanlar ayrılmaz.",
  },
  {
    q: "Bir ilanı görmeye gelebilir miyim?",
    a: "İlan sayfasında “İlgileniyorum” deyip formu doldur. Formda gün ve saat aralığı seçimi varsa sana uyan zamanları işaretleyebilirsin; zamanı onayladığımızda ya da başka bir zaman önerdiğimizde Hesabım'da görürsün. Seçim yoksa seninle iletişime geçip birlikte belirleriz.",
  },
  {
    q: "Rezerve ne demek?",
    a: "İlan için başka bir alıcıyla görüşüyoruz demek. “Sıraya gir” ile ilgini bırakabilirsin; görüşme olumsuz sonuçlanıp ilan yeniden satışa çıkarsa seninle iletişime geçeriz.",
  },
  {
    q: "Ne alacağımı bilmiyorum, yardım eder misiniz?",
    a: "“Bana sistem topla” formuna bütçeni, ne için kullanacağını ve oynadığın oyunları ya da kullandığın programları yaz. Eldeki ilanlardan sana uygun bir sistem önerisi hazırlarız; önerimizi talep sayfanda görürsün. Almak zorunda değilsin.",
  },
  {
    q: "Aradığım parça ilanlarda yok, ne yapabilirim?",
    a: "“Bu parçayı arıyorum” formuyla talep bırak. Aradığın parça elimize geçtiğinde seninle iletişime geçeriz.",
  },
  {
    q: "Sistemimi nasıl satarım?",
    a: "“Sistemini sat” sayfasında parçaları, kullanım durumunu, varsa arızaları ve beklediğin fiyatı yaz, en az bir fotoğraf ekle. İstersen ilanlarımızdan biriyle takas da isteyebilirsin; fark, fiyat teklifimiz hazır olunca görünür.",
  },
  {
    q: "Teklifimin durumunu nereden takip ederim?",
    a: "Hesabım sayfasında ya da teklifi gönderince verilen takip bağlantısıyla. Durumlar İnceleniyor, Bilgi bekleniyor, Fiyat teklifi verildi, Kabul edildi ve Reddedildi olarak görünür. Senden ek bilgi istendiğinde aynı sayfadan yanıt verirsin; fiyat teklifimizi kabul edip etmemek senin kararın.",
  },
];

const live: Faq[] = [
  {
    q: "Gönderdiğim bilgiler ve fotoğraflar nerede saklanıyor?",
    a: "Kurozen Gear'ın sunucusunda saklanır ve yalnızca teklifini, talebini ya da ilgini değerlendirmek için kullanılır. Hangi bilgiyi neden istediğimizi KVKK aydınlatma metninde yazıyoruz.",
  },
];

const demo: Faq[] = [
  {
    q: "Bu demo sürümde bilgilerim nereye gidiyor?",
    a: "Hiçbir yere. Demo sürümde gerçek SMS gönderilmez (kod giriş ekranında gösterilir); teklifler ve fotoğraflar yalnızca senin tarayıcında saklanır.",
  },
];

export const faqs: Faq[] = [...common, ...(serverMode ? live : demo)];
