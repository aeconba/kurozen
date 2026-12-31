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

export type NavItem = {
  href: string;
  label: string;
  description?: string;
  serverOnly?: boolean;
  /** Desktop bar only: the mobile menu has its own button for it. */
  desktopOnly?: boolean;
  /** A `more` item that the mobile menu lists too, after the primary items. */
  mobile?: boolean;
  /** Stands out in the desktop bar (bold, full colour): the shop's main service. */
  highlight?: boolean;
};

/**
 * Site menu. `primary` is shown in the desktop bar; `more` sits under "Daha Fazla" there. The mobile menu lists the
 * primary items (not `desktopOnly` ones) and the `more` items marked `mobile`; the footer carries the rest.
 * Labels are menu items, so they are written in title case.
 */
export const nav: { primary: readonly NavItem[]; more: readonly NavItem[] } = {
  primary: [
    { href: "/ilanlar/", label: "İlanlar" },
    { href: "/sistemini-sat/", label: "Sistemini Sat", desktopOnly: true, highlight: true },
    { href: "/pc-toplama/", label: "PC Sihirbazı" },
    { href: "/sistem-topla/", label: "Sistem Topla" },
    { href: "/takas/", label: "PC Takas" },
    { href: "/blog/", label: "Blog", serverOnly: true },
  ],
  more: [
    { href: "/haberler/", label: "KurozenNews", description: "Donanım dünyasından günün haberleri", serverOnly: true, mobile: true },
    { href: "/butceye-gore/", label: "Bütçeye Göre", description: "Bütçene uyan hazır sistemler" },
    { href: "/sistemini-yukselt/", label: "Sistemini Yükselt", description: "Hangi parça en çok FPS kazandırır" },
    { href: "/son-satilanlar/", label: "Son Satılanlar", description: "Yeni sahiplerine ulaşanlar" },
    { href: "/parca-talebi/", label: "Parça Talebi", description: "Aradığın parçayı bulunca haber verelim" },
    { href: "/garanti/", label: "Garanti", description: "1 ay Kurozen garantisi ve başvuru" },
    { href: "/hakkimizda/", label: "Hakkımızda", description: "Kurozen Gear kimdir, nasıl çalışır" },
    { href: "/iletisim/", label: "İletişim", description: "Instagram, WhatsApp ve e-posta" },
  ],
};

/** wa.me link that lets the visitor pick any chat to forward the text to. Works without a business number. */
export const whatsappShare = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
