import type { ListingCategory } from "./types";

/**
 * Category landing pages (/ikinci-el/<category>/): one page per thing people search for ("ikinci el ekran kartı
 * antalya"), with its own title, heading and a short text, above the listings of that category. The texts say only
 * what the site really does; nothing here is a claim about stock, prices or customers.
 */
export type SeoCategory = {
  category: ListingCategory;
  /** The <title> before " · Kurozen Gear". */
  title: string;
  heading: string;
  description: string;
  intro: string;
  /** What to look at in these listings: the fields and checks the site really shows. */
  look: string[];
};

export const seoCategories: SeoCategory[] = [
  {
    category: "hazir-sistem",
    title: "İkinci el oyuncu bilgisayarı ve hazır sistem, Antalya",
    heading: "İkinci el hazır sistem",
    description: "Antalya'da ikinci el hazır oyuncu bilgisayarları ve masaüstü sistemler: parça listesi, fotoğraf ve fiyatıyla Kurozen Gear ilanları.",
    intro:
      "Kasası, işlemcisi, ekran kartı ve belleğiyle birlikte satılan ikinci el masaüstü sistemler. Her ilanda parça listesi ve fotoğraflar yer alır; görmeye gelmek için zaman seçebilirsin.",
    look: ["İşlemci, ekran kartı, RAM ve depolama tek tek yazılır.", "Kontrol raporu olan ilanlarda yapılan testleri ve sonuçlarını görürsün.", "Bütçene göre sistem arıyorsan “Bana sistem topla” formunu doldurabilirsin."],
  },
  {
    category: "dizustu",
    title: "İkinci el laptop ve dizüstü bilgisayar, Antalya",
    heading: "İkinci el dizüstü bilgisayar",
    description: "Antalya'da ikinci el laptop ve oyuncu dizüstü bilgisayarlar: özellikleri, kondisyonu ve fiyatıyla Kurozen Gear ilanları.",
    intro: "Günlük kullanım, iş ve oyun için ikinci el dizüstü bilgisayarlar. İlanda donanım bilgileri, kondisyon ve fotoğraflar yer alır.",
    look: ["İşlemci, ekran kartı, RAM ve depolama bilgisi ilanda yazar.", "Kondisyon ve varsa kutu, fatura bilgisi ilan sayfasındadır.", "Kontrol raporu olan ilanlarda yapılan testleri görürsün."],
  },
  {
    category: "monitor",
    title: "İkinci el monitör, Antalya",
    heading: "İkinci el monitör",
    description: "Antalya'da ikinci el oyuncu ve ofis monitörleri: boyut, çözünürlük ve tazeleme hızıyla Kurozen Gear ilanları.",
    intro: "Oyun ve ofis için ikinci el monitörler. İlanlarda ekran boyutu, çözünürlük, tazeleme hızı ve kondisyon yer alır.",
    look: ["Boyut, çözünürlük ve tazeleme hızına göre filtreleyebilirsin.", "Fotoğraflarda ekranın ve gövdenin durumu görünür.", "Görmeye geldiğinde ekranı çalışırken incelersin."],
  },
  {
    category: "ekran-karti",
    title: "İkinci el ekran kartı, Antalya",
    heading: "İkinci el ekran kartı",
    description: "Antalya'da ikinci el ekran kartları (NVIDIA, AMD): model, bellek ve kondisyonuyla Kurozen Gear ilanları. Takasla yükseltme mümkün.",
    intro:
      "İkinci el NVIDIA ve AMD ekran kartları. İlanlarda model, bellek ve kondisyon bilgisi yer alır; eski kartını takasta verip yükseltme teklifi de gönderebilirsin.",
    look: ["Kontrol raporu olan ilanlarda yapılan testleri ve ölçülen değerleri görürsün.", "Sistem topla önerilerinde güç kaynağı uyumu da kontrol edilir.", "Eski kartını “Takasla yükselt” ile teklif edebilirsin."],
  },
  {
    category: "islemci",
    title: "İkinci el işlemci (CPU), Antalya",
    heading: "İkinci el işlemci",
    description: "Antalya'da ikinci el Intel ve AMD işlemciler: model, soket ve kondisyonuyla Kurozen Gear ilanları.",
    intro: "İkinci el Intel ve AMD işlemciler. İlanlarda model ve soket bilgisi yer alır; anakartınla uyumunu buna göre kontrol edebilirsin.",
    look: ["Soket bilgisine göre filtreleyebilirsin.", "Sistem topla önerilerinde işlemci ve anakart soketi karşılaştırılır.", "Aradığın model yoksa parça talebi bırakabilirsin."],
  },
  {
    category: "anakart",
    title: "İkinci el anakart, Antalya",
    heading: "İkinci el anakart",
    description: "Antalya'da ikinci el anakartlar: soket, bellek tipi ve boyutuyla Kurozen Gear ilanları.",
    intro: "İkinci el anakartlar. İlanlarda soket, desteklenen bellek tipi ve kart boyutu yer alır.",
    look: ["Soket ve bellek tipine göre filtreleyebilirsin.", "Sistem topla önerilerinde soket, bellek ve kasa boyutu uyumu kontrol edilir.", "Aradığın model yoksa parça talebi bırakabilirsin."],
  },
  {
    category: "ram",
    title: "İkinci el RAM (bellek), Antalya",
    heading: "İkinci el RAM",
    description: "Antalya'da ikinci el DDR4 ve DDR5 RAM: kapasite, hız ve tipiyle Kurozen Gear ilanları.",
    intro: "İkinci el masaüstü ve dizüstü bellekler. İlanlarda bellek tipi, kapasite ve hız yer alır.",
    look: ["Bellek tipine (DDR4, DDR5) göre filtreleyebilirsin.", "Sistem topla önerilerinde bellek tipi anakartla karşılaştırılır.", "Aradığın kapasite yoksa parça talebi bırakabilirsin."],
  },
  {
    category: "depolama",
    title: "İkinci el SSD ve HDD, Antalya",
    heading: "İkinci el SSD ve depolama",
    description: "Antalya'da ikinci el SSD, NVMe ve HDD: kapasite ve tipiyle Kurozen Gear ilanları.",
    intro: "İkinci el SSD, NVMe ve sabit diskler. İlanlarda tip ve kapasite bilgisi yer alır.",
    look: ["Tip ve kapasiteye göre filtreleyebilirsin.", "Kontrol raporu olan ilanlarda yapılan testleri görürsün.", "Aradığın kapasite yoksa parça talebi bırakabilirsin."],
  },
  {
    category: "guc-kaynagi",
    title: "İkinci el güç kaynağı (PSU), Antalya",
    heading: "İkinci el güç kaynağı",
    description: "Antalya'da ikinci el PSU: güç, sertifika ve modülerlik bilgisiyle Kurozen Gear ilanları.",
    intro: "İkinci el güç kaynakları. İlanlarda güç (W) ve varsa sertifika bilgisi yer alır.",
    look: ["Güce göre filtreleyebilirsin.", "Sistem topla önerilerinde ekran kartına göre önerilen güç kontrol edilir.", "Aradığın güç yoksa parça talebi bırakabilirsin."],
  },
  {
    category: "kasa",
    title: "İkinci el bilgisayar kasası, Antalya",
    heading: "İkinci el kasa",
    description: "Antalya'da ikinci el bilgisayar kasaları: boyut ve anakart uyumuyla Kurozen Gear ilanları.",
    intro: "İkinci el bilgisayar kasaları. İlanlarda kasa boyutu ve desteklediği anakart boyutları yer alır.",
    look: ["Boyuta göre filtreleyebilirsin.", "Sistem topla önerilerinde anakart ile kasa boyutu karşılaştırılır.", "Fotoğraflarda kasanın durumu görünür."],
  },
  {
    category: "sogutma",
    title: "İkinci el işlemci soğutucu ve fan, Antalya",
    heading: "İkinci el soğutma",
    description: "Antalya'da ikinci el işlemci soğutucuları, sıvı soğutma ve fanlar: soket uyumuyla Kurozen Gear ilanları.",
    intro: "İkinci el hava ve sıvı soğutucular, fanlar. İlanlarda desteklenen soketler yer alır.",
    look: ["Soğutucu tipine ve Intel, AMD uyumuna göre filtreleyebilirsin.", "Sistem topla önerilerinde soğutucu ile işlemci soketi karşılaştırılır.", "Aradığın model yoksa parça talebi bırakabilirsin."],
  },
  {
    category: "telefon",
    title: "İkinci el telefon, Antalya",
    heading: "İkinci el telefon",
    description: "Antalya'da ikinci el akıllı telefonlar: model, hafıza ve kondisyonuyla Kurozen Gear ilanları.",
    intro: "İkinci el akıllı telefonlar. İlanlarda model, hafıza, kondisyon ve fotoğraflar yer alır.",
    look: ["Kondisyon ve varsa kutu, fatura bilgisi ilan sayfasındadır.", "Görmeye geldiğinde telefonu çalışırken incelersin.", "Aradığın model yoksa talep bırakabilirsin."],
  },
  {
    category: "konsol",
    title: "İkinci el oyun konsolu, Antalya",
    heading: "İkinci el oyun konsolu",
    description: "Antalya'da ikinci el PlayStation, Xbox ve Nintendo konsollar: kondisyon ve fotoğraflarıyla Kurozen Gear ilanları.",
    intro: "İkinci el oyun konsolları. İlanlarda model, kondisyon, varsa kutu ve aksesuar bilgisi yer alır.",
    look: ["Kondisyon ve varsa kutu, fatura bilgisi ilan sayfasındadır.", "Görmeye geldiğinde konsolu çalışırken incelersin.", "Aradığın model yoksa talep bırakabilirsin."],
  },
];

export const seoCategory = (category: string) => seoCategories.find((page) => page.category === category);
