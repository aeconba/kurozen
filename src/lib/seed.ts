import { changeOfferStatus, createOffer, emptyDb, saveListing, type ListingInput } from "./domain";
import { emptyOfferFields } from "./validation";
import { categoryImage } from "./labels";
import type { Db, ListingCategory, OfferFields, Photo } from "./types";

/**
 * Örnek (demo) veriler. Tamamı "Örnek" etiketiyle gösterilir; gerçek ilan,
 * gerçek müşteri ya da gerçek fiyat değildir.
 */

export const DEMO_SELLER_PHONE = "5550001122";

const img = (category: ListingCategory, alt: string): Photo => ({ kind: "url", src: categoryImage(category), alt });

const daysAgo = (now: Date, days: number, hour = 11) => {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const sampleListings: Array<{ id: string; days: number; input: ListingInput }> = [
  {
    id: "ornek-oyun-sistemi",
    days: 2,
    input: {
      title: "Ryzen 5 5600 + RTX 3060 12 GB oyun sistemi",
      category: "hazir-sistem",
      condition: "cok-iyi",
      price: 32500,
      summary: "1080p oyun için dengeli, temizlenmiş ve yeniden kurulmuş sistem.",
      description:
        "Bu bir örnek ilandır. Gerçek ilanlarda burada sistemin geçmişi, yapılan bakım, test sonuçları ve teslim koşulları yer alır.\n\nİşletim sistemi temiz kurulum olarak teslim edilecek şekilde tarif edilmiştir.",
      specs: [
        { label: "İşlemci", value: "AMD Ryzen 5 5600" },
        { label: "Ekran kartı", value: "NVIDIA GeForce RTX 3060 12 GB" },
        { label: "RAM", value: "16 GB (2×8) DDR4 3200" },
        { label: "Depolama", value: "1 TB NVMe SSD" },
        { label: "Anakart", value: "B550 yonga setli ATX" },
        { label: "Güç kaynağı", value: "650 W 80+ Bronze" },
      ],
      photos: [img("hazir-sistem", "Örnek oyun sistemi kasası"), img("ekran-karti", "Sistemdeki ekran kartı")],
      status: "yayinda",
      featured: true,
    },
  },
  {
    id: "ornek-rtx-3070",
    days: 4,
    input: {
      title: "NVIDIA GeForce RTX 3070 8 GB",
      category: "ekran-karti",
      condition: "iyi",
      price: 15750,
      summary: "Çift fanlı, termal macunu yenilenmiş ekran kartı.",
      description: "Bu bir örnek ilandır. Gerçek ilanlarda kartın kullanım geçmişi ve stres testi sonuçları paylaşılır.",
      specs: [
        { label: "Bellek", value: "8 GB GDDR6" },
        { label: "Güç bağlantısı", value: "2× 8-pin" },
        { label: "Uzunluk", value: "Yaklaşık 28 cm" },
      ],
      photos: [img("ekran-karti", "Örnek RTX 3070 ekran kartı")],
      status: "yayinda",
      featured: true,
    },
  },
  {
    id: "ornek-i5-12400f",
    days: 6,
    input: {
      title: "Intel Core i5-12400F (kutulu)",
      category: "islemci",
      condition: "cok-iyi",
      price: 4250,
      summary: "Kutusu ve stok soğutucusuyla birlikte.",
      description: "Bu bir örnek ilandır.",
      specs: [
        { label: "Çekirdek / izlek", value: "6 / 12" },
        { label: "Soket", value: "LGA1700" },
        { label: "Kutu", value: "Var" },
      ],
      photos: [img("islemci", "Örnek Intel işlemci")],
      status: "yayinda",
      featured: true,
    },
  },
  {
    id: "ornek-ddr4-32gb",
    days: 8,
    input: {
      title: "32 GB (2×16) DDR4 3200 MHz RAM kiti",
      category: "ram",
      condition: "iyi",
      price: 2400,
      summary: "Soğutuculu çift kanal kit.",
      description: "Bu bir örnek ilandır.",
      specs: [
        { label: "Kapasite", value: "2×16 GB" },
        { label: "Hız", value: "3200 MHz CL16" },
      ],
      photos: [img("ram", "Örnek DDR4 RAM kiti")],
      status: "yayinda",
      featured: false,
    },
  },
  {
    id: "ornek-nvme-1tb",
    days: 10,
    input: {
      title: "1 TB NVMe M.2 SSD",
      category: "depolama",
      condition: "cok-iyi",
      price: 2900,
      summary: "Sağlık durumu yüksek, düşük yazma geçmişi.",
      description: "Bu bir örnek ilandır.",
      specs: [
        { label: "Arayüz", value: "PCIe 3.0 x4 NVMe" },
        { label: "Form faktörü", value: "M.2 2280" },
      ],
      photos: [img("depolama", "Örnek NVMe SSD")],
      status: "yayinda",
      featured: false,
    },
  },
  {
    id: "ornek-650w-psu",
    days: 14,
    input: {
      title: "650 W 80+ Gold modüler güç kaynağı",
      category: "guc-kaynagi",
      condition: "iyi",
      price: 2750,
      summary: "Tam modüler, kablo seti eksiksiz.",
      description: "Bu bir örnek ilandır.",
      specs: [
        { label: "Güç", value: "650 W" },
        { label: "Verimlilik", value: "80+ Gold" },
      ],
      photos: [img("guc-kaynagi", "Örnek modüler güç kaynağı")],
      status: "satildi",
      featured: false,
    },
  },
  {
    id: "ornek-5800x3d-taslak",
    days: 1,
    input: {
      title: "AMD Ryzen 7 5800X3D",
      category: "islemci",
      condition: "cok-iyi",
      price: 9500,
      summary: "Taslak: test sonuçları eklenince yayınlanacak.",
      description: "Bu bir örnek taslak ilandır; ziyaretçiler göremez.",
      specs: [{ label: "Soket", value: "AM4" }],
      photos: [img("islemci", "Örnek AMD işlemci")],
      status: "taslak",
      featured: false,
    },
  },
];

const fields = (overrides: Partial<OfferFields>): OfferFields => ({ ...emptyOfferFields(), ...overrides });

export const seedDb = (now: Date): Db => {
  let db = emptyDb();

  for (const listing of [...sampleListings].reverse()) {
    db = saveListing(db, { id: listing.id, input: listing.input, now: daysAgo(now, listing.days), isSample: true }).db;
  }

  const offers = [
    {
      id: "ornek-teklif-1",
      days: 9,
      phone: DEMO_SELLER_PHONE,
      fields: fields({
        title: "Ryzen 7 5700X + RTX 3070 sistem",
        cpu: "AMD Ryzen 7 5700X",
        gpu: "RTX 3070 8 GB",
        ram: "32 GB DDR4 3600",
        storage: "1 TB NVMe + 2 TB HDD",
        motherboard: "B550 ATX",
        psu: "750 W 80+ Gold",
        caseAndOther: "Cam yan kapaklı orta kasa, 3 kasa fanı",
        usage: "Yaklaşık iki yıl, ağırlıklı oyun.",
        knownIssues: "Bilinen arıza yok.",
        hasBox: true,
        hasInvoice: true,
        accessories: "Ekran kartı kutusu, anakart kutusu",
        expectedPrice: "38.000",
        description: "Taşındığım için satıyorum.",
      }),
      photos: [img("hazir-sistem", "Gönderilen sistemin önden görünümü"), img("ekran-karti", "Gönderilen ekran kartı")],
      steps: [
        { days: 8, status: "kabul-edildi" as const, message: "Sistemi inceledik, teklifimizi aşağıda görebilirsin. Teslim için seninle iletişime geçeceğiz.", quotedPrice: 34000 },
      ],
    },
    {
      id: "ornek-teklif-2",
      days: 5,
      phone: DEMO_SELLER_PHONE,
      fields: fields({
        title: "i5-10400F ofis ve oyun sistemi",
        cpu: "Intel Core i5-10400F",
        gpu: "GTX 1660 Super",
        ram: "16 GB DDR4",
        storage: "512 GB SATA SSD",
        usage: "Üç yıl, günlük kullanım.",
        knownIssues: "Ön USB girişlerinden biri çalışmıyor.",
        expectedPrice: "14.000",
      }),
      photos: [img("hazir-sistem", "Gönderilen sistem")],
      steps: [
        { days: 4, status: "bilgi-bekleniyor" as const, message: "Güç kaynağının etiketinin ve ekran kartının arka yüzünün fotoğrafını ekleyebilir misin?" },
      ],
    },
    {
      id: "ornek-teklif-3",
      days: 1,
      phone: DEMO_SELLER_PHONE,
      fields: fields({
        title: "RX 6600 başlangıç oyun sistemi",
        cpu: "AMD Ryzen 5 3600",
        gpu: "AMD Radeon RX 6600 8 GB",
        ram: "16 GB DDR4 3200",
        storage: "500 GB NVMe",
        usage: "Bir buçuk yıl.",
        expectedPrice: "17.500",
      }),
      photos: [img("hazir-sistem", "Gönderilen sistem")],
      steps: [],
    },
    {
      id: "ornek-teklif-4",
      days: 12,
      phone: "5320000099",
      fields: fields({
        title: "Eski i7 iş istasyonu",
        cpu: "Intel Core i7-4790",
        gpu: "GTX 970",
        ram: "8 GB DDR3",
        storage: "1 TB HDD",
        usage: "Uzun süre kullanılmadı.",
        knownIssues: "Zaman zaman açılmıyor.",
        expectedPrice: "9.000",
      }),
      photos: [img("hazir-sistem", "Gönderilen eski sistem")],
      steps: [{ days: 11, status: "reddedildi" as const, message: "Şu an bu nesil parçaları almıyoruz. İlgin için teşekkürler." }],
    },
  ];

  for (const sample of [...offers].sort((a, b) => b.days - a.days)) {
    db = createOffer(db, { id: sample.id, ownerPhone: sample.phone, fields: sample.fields, photos: sample.photos, now: daysAgo(now, sample.days, 10), isSample: true }).db;
    for (const step of sample.steps) {
      db = changeOfferStatus(db, sample.id, {
        status: step.status,
        message: step.message,
        quotedPrice: "quotedPrice" in step ? step.quotedPrice : null,
        now: daysAgo(now, step.days, 15),
      });
    }
  }

  return db;
};
