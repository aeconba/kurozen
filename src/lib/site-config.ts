/**
 * Marka ve işletme bilgileri tek yerde.
 * `null` olan alanlar sitede "[...]" yer tutucusu olarak görünür.
 * Gerçek bilgiler netleşince yalnızca bu dosyayı güncellemek yeterli.
 */
export const site = {
  name: "Kurozen Gear",
  domain: "kurozen.tr",
  url: "https://kurozen.tr",
  /** Marka sloganı. Noktalama ve büyük/küçük harf aynen korunur; CSS ile büyük harfe çevrilmez. Logodaki "GEAR" ile aynı kalınlıkta (Montserrat 400) yazılır. */
  slogan: "Rule the dark.",
  serviceArea: "Antalya",
  description:
    "Kurozen Gear, Antalya'da ikinci el bilgisayar sistemleri ve donanım parçaları alır, satar. Sistemini bilgileriyle gönder ya da yayındaki ilanlara göz at.",
  instagram: {
    handle: "kurozen.gear",
    url: "https://www.instagram.com/kurozen.gear/",
    dm: "https://ig.me/m/kurozen.gear",
  },
  /**
   * Yalnızca demo derlemesinde kullanılır. Canlı sitede WhatsApp numarası yönetim panelindeki Ayarlar sayfasından
   * girilir; numara yoksa WhatsApp butonları gösterilmez. Örn. "905xxxxxxxxx".
   */
  whatsapp: null as string | null,
  /** Demo build only: days and parts of the day offered for viewing a listing. Not set: the form offers no time. */
  meeting: null as import("./visits").MeetingSettings | null,
  business: {
    legalName: "KUROZEN TEKNOLOJİ TİCARET ANONİM ŞİRKETİ" as string | null,
    address: null as string | null,
    phone: null as string | null,
    email: null as string | null,
    taxOffice: null as string | null,
    taxNumber: null as string | null,
    mersis: null as string | null,
    kep: null as string | null,
    workingHours: null as string | null,
  },
} as const;

export const nav = [
  { href: "/", label: "Ana sayfa" },
  { href: "/ilanlar/", label: "İlanlar" },
  { href: "/sistemini-sat/", label: "Sistemini sat" },
  { href: "/hakkimizda/", label: "Hakkımızda" },
  { href: "/iletisim/", label: "İletişim" },
] as const;

/** wa.me link that lets the visitor pick any chat to forward the text to. Works without a business number. */
export const whatsappShare = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
