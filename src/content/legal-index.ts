export type LegalApplicability = "gerekli" | "duruma-bagli" | "ileride";

export type LegalDocMeta = {
  slug: string;
  title: string;
  description: string;
  applicability: LegalApplicability;
  /** One line on whether this text applies to the current business model. */
  applicabilityNote: string;
};

export const legalDocs: LegalDocMeta[] = [
  {
    slug: "kvkk-aydinlatma",
    title: "KVKK Aydınlatma Metni",
    description: "Kişisel verilerin hangi amaçla ve hangi hukuki sebeple işlendiği, kimlere aktarılabileceği ve haklarınız.",
    applicability: "gerekli",
    applicabilityNote: "Site telefon numarası, teklif bilgileri ve fotoğraf topladığı için gereklidir.",
  },
  {
    slug: "gizlilik",
    title: "Gizlilik Politikası",
    description: "Sitede hangi bilgilerin tutulduğu, nasıl korunduğu ve ne kadar saklandığı.",
    applicability: "gerekli",
    applicabilityNote: "Kişisel veri toplanan her site için önerilir.",
  },
  {
    slug: "cerez",
    title: "Çerez Politikası",
    description: "Sitenin kullandığı çerezler ve tarayıcı depolama alanları, tercihlerin yönetimi.",
    applicability: "gerekli",
    applicabilityNote: "Şu an yalnızca zorunlu yerel depolama kullanılıyor; analiz veya reklam aracı eklenirse izin mekanizması gerekir.",
  },
  {
    slug: "kullanim-kosullari",
    title: "Kullanım Koşulları",
    description: "Siteyi, hesabı ve teklif gönderme hizmetini kullanma kuralları.",
    applicability: "gerekli",
    applicabilityNote: "Hesap ve teklif hizmeti sunulduğu için önerilir.",
  },
  {
    slug: "on-bilgilendirme",
    title: "Ön Bilgilendirme ve Mesafeli Satış",
    description: "Uzaktan kurulan satışlarda tüketiciye verilmesi gereken bilgiler ve sözleşme taslağı.",
    applicability: "ileride",
    applicabilityNote:
      "Sitede sepet ve online ödeme yok. Satış uzaktan (mesajla) kesinleşiyorsa gerekebilir; yüz yüze teslimde ayrıca değerlendirilmeli.",
  },
  {
    slug: "iade-teslimat",
    title: "İptal, İade, Teslimat ve Garanti",
    description: "Teslim şekli, cayma ve iade koşulları, ikinci el ürünlerde yasal haklar.",
    applicability: "duruma-bagli",
    applicabilityNote: "Satış yapılacağı için gerekir; içerik işletmenin gerçek uygulamasına göre doldurulmalı.",
  },
  {
    slug: "ticari-ileti",
    title: "Ticari Elektronik İleti İzni",
    description: "Kampanya ve duyuru mesajları için alınan isteğe bağlı izin.",
    applicability: "duruma-bagli",
    applicabilityNote: "Yalnızca SMS veya e-posta ile tanıtım mesajı gönderilecekse gerekir.",
  },
];

export const applicabilityLabel: Record<LegalApplicability, string> = {
  gerekli: "Bu iş modelinde gerekli",
  "duruma-bagli": "Duruma bağlı",
  ileride: "Şu an büyük olasılıkla gerekmez",
};
