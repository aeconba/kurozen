import type { Inspection, ListingCategory } from "./types";

/**
 * Kurozen inspection report: suggested check titles per category. They are only titles: the admin adds the ones
 * actually done, writes the measured value and picks the result. Nothing here is ever shown without that.
 */
const pcStress = ["İşlemci stres testi", "Ekran kartı stres testi", "En yüksek sıcaklıklar", "Bellek testi"];
const storageHealth = ["Disk sağlık durumu (SMART)", "Disk çalışma saati", "Okuma / yazma hızı"];

const templates: Record<ListingCategory, string[]> = {
  "hazir-sistem": [...pcStress, ...storageHealth, "Benchmark skoru", "Toz temizliği", "Termal macun", "Fan ve ses kontrolü", "Portlar ve bağlantılar", "Temiz işletim sistemi kurulumu"],
  dizustu: ["Pil sağlığı", "Pil döngü sayısı", "Ekran (ölü piksel, ışık sızması)", "Klavye ve touchpad", "Şarj girişi ve adaptör", "Kamera, mikrofon, hoparlör", "Wi-Fi ve Bluetooth", "Stres testi ve sıcaklık", ...storageHealth.slice(0, 1), "Menteşe ve kasa durumu", "Temiz işletim sistemi kurulumu"],
  monitor: ["Ölü / takılı piksel", "Işık sızması", "Görüntü girişleri", "Yenileme hızı doğrulama", "Panel ve kasa durumu"],
  "ekran-karti": ["Stres testi", "En yüksek GPU sıcaklığı", "Hotspot / bellek sıcaklığı", "Benchmark skoru", "Görüntü bozulması (artifakt) testi", "Fan ve ses kontrolü", "Görüntü çıkışları", "Termal macun / ped"],
  islemci: ["Stres testi", "En yüksek sıcaklık", "Benchmark skoru", "Pin / yüzey kontrolü"],
  anakart: ["BIOS ve açılış (POST)", "BIOS sürümü", "RAM yuvaları", "M.2 ve SATA bağlantıları", "PCIe yuvaları", "USB ve ses çıkışları", "Soket pin kontrolü"],
  ram: ["Bellek testi", "XMP / EXPO profili", "Kapasite ve hız doğrulama"],
  depolama: [...storageHealth, "Yazılan toplam veri (TBW)", "Yüzey taraması", "Güvenli veri silme"],
  "guc-kaynagi": ["Yük altında çalışma", "Voltaj ölçümü", "Fan ve ses kontrolü", "Kablo seti"],
  kasa: ["Paneller ve cam", "Ön panel girişleri", "Fanlar", "Fiziksel durum"],
  sogutma: ["Pompa / fan çalışması", "Sızıntı kontrolü", "Montaj parçaları", "Soğutma performansı"],
  klavye: ["Tüm tuşlar", "Aydınlatma", "Bağlantı (kablo / kablosuz)"],
  mouse: ["Tıklamalar (çift tıklama)", "Sensör", "Tekerlek", "Bağlantı (kablo / kablosuz)"],
  kulaklik: ["Ses (sol / sağ)", "Mikrofon", "Kablo ve bağlantı", "Ped ve kafa bandı"],
  mikrofon: ["Kayıt testi", "Bağlantı", "Fiziksel durum"],
  hoparlor: ["Ses testi", "Bağlantılar", "Fiziksel durum"],
  "web-kamerasi": ["Görüntü testi", "Mikrofon", "Bağlantı"],
  "ag-cihazi": ["Bağlantı ve hız testi", "Portlar", "Sıfırlama (fabrika ayarları)"],
  aksesuar: ["Çalışma testi", "Fiziksel durum"],
  telefon: ["Pil sağlığı", "IMEI kayıt durumu", "Hesap kilidi kapalı (iCloud / Google)", "Ekran ve dokunmatik", "Face ID / parmak izi", "Kameralar", "Şarj girişi", "Hoparlör ve mikrofon", "Şebeke ve Wi-Fi", "Kasa ve ekran durumu", "Fabrika ayarlarına sıfırlama"],
  tablet: ["Pil sağlığı", "Hesap kilidi kapalı (iCloud / Google)", "Ekran ve dokunmatik", "Kameralar", "Şarj girişi", "Hoparlör ve mikrofon", "Wi-Fi", "Kasa ve ekran durumu", "Fabrika ayarlarına sıfırlama"],
  "akilli-saat": ["Pil sağlığı", "Hesap kilidi kapalı", "Ekran ve dokunmatik", "Sensörler", "Şarj", "Kasa ve kordon durumu"],
  konsol: ["Oyun testi", "Disk / depolama sağlığı", "Disk sürücüsü", "Fan ve ses kontrolü", "Kol bağlantısı", "Görüntü çıkışı", "Hesap kaldırıldı / fabrika ayarları"],
  "oyun-kolu": ["Tüm tuşlar", "Analog kayması (drift)", "Titreşim", "Bağlantı ve şarj"],
  diger: ["Çalışma testi", "Fiziksel durum"],
  "mini-pc": ["İşlemci stres testi", "En yüksek sıcaklıklar", "Disk sağlık durumu (SMART)", "Portlar ve bağlantılar", "Wi-Fi ve Bluetooth", "Temiz işletim sistemi kurulumu"],
  "all-in-one": ["Ekran (ölü piksel, ışık sızması)", "İşlemci stres testi", "Disk sağlık durumu (SMART)", "Kamera, mikrofon, hoparlör", "Wi-Fi ve Bluetooth", "Portlar ve bağlantılar", "Temiz işletim sistemi kurulumu"],
  "is-istasyonu": ["İşlemci stres testi", "Bellek testi", "En yüksek sıcaklıklar", "Disk sağlık durumu (SMART)", "Fan ve ses kontrolü", "Portlar ve bağlantılar", "Temiz işletim sistemi kurulumu"],
  fan: ["Fan çalışması ve ses", "Aydınlatma", "Kablo ve bağlantı"],
  "ses-karti": ["Ses çıkışı testi", "Mikrofon girişi", "Sürücü kurulumu"],
  "ag-karti": ["Bağlantı ve hız testi", "Anten ve portlar", "Sürücü kurulumu"],
  "yakalama-karti": ["Görüntü yakalama testi", "Ses yakalama", "Bağlantı"],
  kablo: ["Çalışma testi", "Fiziksel durum"],
  termal: ["Ambalaj ve son kullanma", "Fiziksel durum"],
  mousepad: ["Yüzey durumu", "Aydınlatma", "Fiziksel durum"],
  "oyuncu-koltugu": ["Amortisör ve yükseklik ayarı", "Kol dayama ve yatma", "Tekerlekler", "Kumaş / deri durumu"],
  "oyuncu-masasi": ["Ayak ve bağlantılar", "Yüzey durumu", "Aydınlatma"],
  "monitor-kolu": ["Mafsal ve ayar", "Montaj parçaları", "Fiziksel durum"],
  "harici-depolama": ["Disk sağlık durumu (SMART)", "Okuma / yazma hızı", "Güvenli veri silme"],
  "usb-hub": ["Tüm portlar", "Görüntü çıkışı", "Şarj"],
  "yayin-ekipmani": ["Çalışma testi", "Bağlantı", "Fiziksel durum"],
  ups: ["Akü testi", "Yük altında çalışma", "Çıkış prizleri"],
  yazici: ["Baskı testi", "Tarama testi", "Bağlantı (USB / Wi-Fi)", "Kartuş / toner durumu"],
  "grafik-tablet": ["Kalem ve basınç", "Kısayol tuşları", "Bağlantı"],
  "vr-gozluk": ["Lensler", "Kollar ve takip", "Pil ve şarj", "Hesap kaldırıldı / fabrika ayarları"],
  direksiyon: ["Force feedback", "Pedallar", "Vites kolu", "Bağlantı"],
};

export const inspectionTemplate = (category: ListingCategory): string[] => templates[category] ?? templates.diger;

const turkish: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

/** A stable id for a new item, unique among `taken`, as the server accepts ([a-z0-9-], at most 40). */
export const itemId = (label: string, taken: string[]) => {
  const base =
    label
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşüâîû]/g, (letter) => turkish[letter] ?? letter)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/, "") || "madde";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base.slice(0, 40 - String(n).length - 1)}-${n}`;
  return id;
};

export const DEFAULT_WARRANTY_DAYS = 30;

/** "1 ay Kurozen garantisi", or null when the listing is sold as is (or has no warranty set). */
export const warrantyLabel = (days: number | undefined) => {
  if (!days) return null;
  return days % 30 === 0 ? `${days / 30} ay Kurozen garantisi` : `${days} gün Kurozen garantisi`;
};

export const hasReport = (listing: { inspection?: Inspection }) => (listing.inspection?.items.length ?? 0) > 0;

export const resultLabel: Record<Inspection["items"][number]["result"], string> = {
  ok: "Sorunsuz",
  note: "Not var",
  fail: "Sorunlu",
};

