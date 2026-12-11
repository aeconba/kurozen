import { site } from "@/lib/site-config";

/** Yalnızca işletmenin verdiği bilgilere dayanan cevaplar. Süre, garanti veya ödeme vaadi içermez. */
export const faqs = [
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
    a: "Hayır. Sitede sepet ya da online ödeme yok. İlgilendiğin ilan için ilgini bildir ya da Instagram'dan yaz; ödeme ve teslim ayrıntılarını birlikte belirleriz.",
  },
  {
    q: "Teklif göndermek için ne gerekiyor?",
    a: "Telefon numaranla giriş yapman, sistemin parçalarını, kullanım durumunu ve beklediğin fiyatı yazman ve en az bir fotoğraf eklemen yeterli.",
  },
  {
    q: "Teklifimin durumunu nereden görürüm?",
    a: "Giriş yaptıktan sonra Hesabım sayfasında. Durumlar İnceleniyor, Bilgi bekleniyor, Kabul edildi ve Reddedildi olarak görünür. Senden ek bilgi istendiğinde aynı sayfadan yanıt verebilirsin.",
  },
  {
    q: "Doğrulama kodu gelmedi, ne yapmalıyım?",
    a: "Bu demo sürümde gerçek SMS gönderilmez; kod giriş ekranında gösterilir.",
  },
  {
    q: "Fotoğraflarım nerede saklanıyor?",
    a: "Demo sürümde fotoğraflar ve teklif bilgileri yalnızca senin tarayıcında saklanır, hiçbir sunucuya gönderilmez.",
  },
];
