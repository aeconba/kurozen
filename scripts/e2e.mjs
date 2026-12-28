/**
 * Uçtan uca duman testi. Derlenmiş statik siteyi (out/) gerçek bir tarayıcıda gezer.
 *
 *   npm run build
 *   npx serve out -l 4173   (ayrı bir terminalde)
 *   npm run e2e
 *
 * Playwright'ın kurulu olması gerekir (npm i -D playwright && npx playwright install chromium).
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:4173";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const photo = path.join(root, "public", "icon-512.png");

const results = [];
const consoleErrors = [];

const step = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (error) {
    results.push({ name, ok: false });
    console.log(`✗ ${name}\n    ${String(error.message ?? error).split("\n").slice(0, 4).join("\n    ")}`);
  }
};

/** With E2E_SHOTS=<dir>: a screenshot of one region, at phone and desktop width, for a visual check. */
const SHOTS = process.env.E2E_SHOTS;
const shot = async (name, locator) => {
  if (!SHOTS) return;
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await locator.screenshot({ path: path.join(SHOTS, `${name}-telefon.png`) });
  await page.setViewportSize(size);
  await page.waitForTimeout(300);
  await locator.screenshot({ path: path.join(SHOTS, `${name}-masaustu.png`) });
};

const expectVisible = async (locator, timeout = 5000) => {
  await locator.first().waitFor({ state: "visible", timeout });
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light", acceptDownloads: true });
const page = await context.newPage();
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(`${page.url()} → ${message.text()}`);
});
page.on("pageerror", (error) => consoleErrors.push(`${page.url()} → ${error.message}`));

const go = (pathname) => page.goto(`${BASE}${pathname}`, { waitUntil: "networkidle" });
const SELLER = "0532 111 22 33";
const EMAIL = "deneme.satici@example.com";
const TITLE = "E2E Test Sistemi i5 RTX";
let offerNumber = "";

await step("Açılış logosu: yalnızca logo, erişilebilir durum, sayfa hazır olunca kaybolur", async () => {
  await page.goto(`${BASE}/`, { waitUntil: "commit" });
  const splash = page.locator("#kz-splash");
  if ((await splash.getAttribute("role")) !== "status") throw new Error("splash role=status değil");
  const text = (await splash.innerText()).trim();
  if (/Rule the dark/i.test(text)) throw new Error("splash içinde slogan var");
  await page.waitForSelector("#kz-splash[data-state=hidden]", { state: "attached", timeout: 5000 });
  // The splash fades out over 320 ms before it turns invisible (globals.css), so wait out the fade.
  await splash.waitFor({ state: "hidden", timeout: 2000 }).catch(() => {
    throw new Error("splash gizlenmedi");
  });
});

await step("Hareketi azalt ayarında logo sabit durur", async () => {
  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto(`${BASE}/`, { waitUntil: "commit" });
  const animation = await reducedPage.locator(".kz-splash__mark").evaluate((node) => getComputedStyle(node).animationName);
  await reduced.close();
  if (animation !== "none") throw new Error(`animasyon: ${animation}`);
});

await step("Slogan ana sayfada, girişte ve footer'da; sürüm footer'da", async () => {
  await go("/");
  if ((await page.getByText("Rule the dark.", { exact: true }).count()) < 2) throw new Error("ana sayfada slogan eksik");
  await expectVisible(page.getByText(/^Sürüm v\d+\.\d+\.\d+$/));
  await go("/giris/");
  if ((await page.getByText("Rule the dark.", { exact: true }).count()) < 2) throw new Error("girişte slogan eksik");
});

await step("Başlıkta ayrı Giriş yap / Kayıt ol; giriş yalnızca e-posta ister", async () => {
  await go("/");
  const header = page.locator("header");
  await header.getByRole("link", { name: "Giriş yap" }).first().click();
  await page.waitForURL(/\/giris\//);
  await expectVisible(page.locator('[aria-current="step"]', { hasText: "E-posta" }));
  if (await page.getByLabel("Cep telefonu numaran").count()) throw new Error("giriş sayfası telefon istiyor");
  // "Kayıt ol" sits in the bar on wide screens; narrower, the sign-in page and the mobile menu carry it.
  await page.setViewportSize({ width: 1440, height: 900 });
  await go("/");
  await header.getByRole("link", { name: "Kayıt ol" }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/kayit\//);
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("Kayıt: ad, e-posta, telefon; telefon için reklam/kod gitmez notu; ülke kodu", async () => {
  await go("/kayit/");
  await expectVisible(page.locator('[aria-current="step"]', { hasText: "Bilgiler" }));
  await expectVisible(page.getByText(/kod, reklam ya da kampanya mesajı gönderilmez/));
  const dial = page.getByLabel("Ülke kodu");
  if ((await dial.inputValue()) !== "90") throw new Error("varsayılan ülke kodu +90 değil");
  await dial.selectOption("49");
  await page.getByLabel("Cep telefonu numaran").fill("12");
  await page.getByLabel("Cep telefonu numaran").blur();
  await expectVisible(page.getByText(/ülke kodu olmadan, 6–12 rakam/));
  await dial.selectOption("90");
});

await step("Tema ilk ziyarette cihaz ayarını izler, değişiklik hatırlanır", async () => {
  await go("/");
  if (await page.evaluate(() => document.documentElement.classList.contains("dark"))) throw new Error("açık temada başlamalıydı");
  await page.getByRole("button", { name: "Koyu temaya geç" }).first().click();
  if (!(await page.evaluate(() => document.documentElement.classList.contains("dark")))) throw new Error("koyu temaya geçmedi");
  await page.reload({ waitUntil: "networkidle" });
  if (!(await page.evaluate(() => document.documentElement.classList.contains("dark")))) throw new Error("tercih hatırlanmadı");
  await page.getByRole("button", { name: "Açık temaya geç" }).first().click();
});

await step("Depolama bilgilendirmesi kapatılabilir", async () => {
  await page.getByRole("button", { name: "Anladım" }).click();
  await page.getByRole("button", { name: "Anladım" }).waitFor({ state: "detached" });
});

await step("Ana sayfada örnek ilanlar ve SSS çalışır", async () => {
  await expectVisible(page.getByText("Örnek", { exact: true }));
  const question = page.locator("#sss summary").first();
  await question.click();
  if (!(await page.locator("#sss details").first().evaluate((el) => el.open))) throw new Error("SSS açılmadı");
});

await step("İlan arama ve filtre", async () => {
  await go("/ilanlar/");
  const count = page.getByText(/^\d+ ilan$/);
  await expectVisible(count);
  const before = Number((await count.textContent()).split(" ")[0]);
  await page.getByLabel("İlanlarda ara").fill("bulunmayan-bir-sey-xyz");
  await expectVisible(page.getByText("0 ilan", { exact: true }));
  if (!page.url().includes("q=")) throw new Error("arama URL'ye yazılmadı");
  await page.getByLabel("İlanlarda ara").fill("");
  await expectVisible(page.getByText(`${before} ilan`, { exact: true }));
});

await step("Gelişmiş filtreler: grup, kategori, marka, ürün bilgisi; telefonda filtre paneli", async () => {
  await go("/ilanlar/");
  const filters = page.getByRole("complementary", { name: "Filtreler" });
  await page.getByRole("button", { name: /^Parçalar/ }).click();
  await page.waitForURL(/grup=parca/);
  await expectVisible(page.getByRole("button", { name: "Filtreyi kaldır: Bilgisayar parçaları" }));
  await filters.getByRole("checkbox", { name: /^İşlemci/ }).waitFor();
  await page.getByRole("button", { name: "Filtreyi kaldır: Bilgisayar parçaları" }).click();
  await page.waitForURL((url) => !url.search.includes("grup="));
  // The group opened by the chip stays open.
  const toggle = filters.getByRole("button", { name: "Bilgisayar parçaları: alt kategoriler" });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") throw new Error("grup açık kalmadı");
  await filters.getByRole("checkbox", { name: /^İşlemci/ }).click();
  await page.waitForURL(/kategori=islemci/);
  await expectVisible(page.getByText("1 ilan", { exact: true }));
  await page.getByRole("button", { name: "Filtreyi kaldır: İşlemci" }).click();
  await page.waitForURL((url) => !url.search.includes("kategori="));
  await filters.getByRole("checkbox", { name: /^NVIDIA/ }).click();
  await page.waitForURL(/marka=nvidia/);
  await expectVisible(page.getByText("1 ilan", { exact: true }));
  await page.getByRole("button", { name: "Filtreyi kaldır: NVIDIA" }).click();
  await page.waitForURL((url) => !url.search.includes("marka="));
  await filters.getByRole("checkbox", { name: /^Kutusu var/ }).click();
  await page.waitForURL(/ozellik=kutulu/);
  await expectVisible(page.getByText("1 ilan", { exact: true }));
  await filters.getByRole("checkbox", { name: /^Çok iyi/ }).click();
  await page.waitForURL(/durum=cok-iyi/);
  await page.getByRole("button", { name: "Tümünü temizle" }).click();
  await page.waitForURL((url) => url.search === "");

  // Phones: the filters open in a sheet, results update live, the button shows the count.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mobile = await phone.newPage();
  await mobile.goto(`${BASE}/ilanlar/`, { waitUntil: "networkidle" });
  const scale = await mobile.evaluate(() => document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "");
  if (!/maximum-scale=1/.test(scale) || !/user-scalable=no/.test(scale)) throw new Error(`zoom açık: ${scale}`);
  await mobile.getByRole("button", { name: /Filtrele/ }).click();
  const sheet = mobile.getByRole("dialog", { name: "Filtrele" });
  await sheet.getByRole("checkbox", { name: /^Bilgisayar parçaları/ }).click();
  await mobile.waitForURL(/grup=parca/);
  await sheet.getByRole("button", { name: /4 ilanı göster/ }).click();
  if (await sheet.isVisible()) throw new Error("filtre paneli kapanmadı");
  await expectVisible(mobile.getByText("4 ilan", { exact: true }));
  const columns = await mobile.locator("main ul.grid").first().evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  if (columns !== 2) throw new Error(`telefonda ${columns} sütun`);
  await phone.close();
});

await step("Ayrıntılı filtre: dizüstüde RAM ve dokunmatik", async () => {
  await go("/ilanlar/?kategori=dizustu");
  const filters = page.getByRole("complementary", { name: "Filtreler" });
  const ram = filters.getByRole("group", { name: "RAM" });
  await ram.getByRole("button", { name: "16 GB" }).click();
  await page.waitForURL(/a\.ramGb=16-16/);
  await expectVisible(page.getByRole("button", { name: "Filtreyi kaldır: RAM: 16 GB" }));
  await expectVisible(page.getByText("1 ilan", { exact: true }));
  await filters.getByRole("checkbox", { name: /^Dokunmatik ekran/ }).click();
  await page.waitForURL(/a\.touchscreen=1/);
  await expectVisible(page.getByRole("button", { name: "Filtreyi kaldır: Dokunmatik ekran" }));
  await expectVisible(page.getByText("0 ilan", { exact: true }));
  // Leaving the category drops the details that no longer apply.
  await page.getByRole("button", { name: "Filtreyi kaldır: Dizüstü bilgisayar" }).click();
  await page.waitForURL((url) => !url.search.includes("a."));
});

await step("Kategori yokken alan filtresi yok", async () => {
  await go("/ilanlar/");
  await expectVisible(page.getByRole("complementary", { name: "Filtreler" }).getByText("Ayrıntılı filtreler için önce kategori seç."));
});

await step("Bozuk adres yok sayılır", async () => {
  await go("/ilanlar/?kategori=telefon&a.color=Turuncu&a.bilinmeyen=1");
  await expectVisible(page.getByText("1 ilan", { exact: true }));
  await expectVisible(page.getByRole("link", { name: /iPhone 13/ }).first());
});

await step("Kayıt ol (zorunlu onay olmadan ilerlemez, demo kodu), Hesabım'da e-posta doğrulama yok", async () => {
  await go("/giris/");
  await page.getByLabel("E-posta adresin").fill(EMAIL);
  await page.getByRole("button", { name: "Giriş kodu gönder" }).click();
  await expectVisible(page.getByText(/kayıtlı bir hesap yok/));
  await go("/kayit/");
  await page.getByLabel("Ad soyad").fill("Deneme Satıcı");
  await page.getByLabel("E-posta adresin").fill(EMAIL);
  await page.getByLabel("Cep telefonu numaran").fill(SELLER);
  await page.getByRole("button", { name: "Doğrulama kodu gönder" }).click();
  await expectVisible(page.getByText(/kullanım koşullarını kabul/i));
  const boxes = page.getByRole("checkbox");
  for (let index = 0; index < (await boxes.count()); index += 1) {
    if (await boxes.nth(index).isChecked()) throw new Error("bir onay kutusu önceden işaretli");
  }
  await page.getByRole("checkbox", { name: /Kullanım koşullarını/ }).check();
  await page.getByRole("button", { name: "Doğrulama kodu gönder" }).click();
  await expectVisible(page.getByText("Demo modu: e-posta gönderilmedi"));
  await page.getByLabel("Doğrulama kodu").fill("000000");
  await page.getByRole("button", { name: "Doğrula ve hesabı aç" }).click();
  await expectVisible(page.getByText(/Kod hatalı/i));
  await page.getByRole("button", { name: "Kodu otomatik doldur" }).click();
  await page.getByRole("button", { name: "Doğrula ve hesabı aç" }).click();
  await page.waitForURL(/\/hesabim\//);
  await expectVisible(page.getByText(EMAIL).first());
  if (await page.getByText(/E-postanı doğrula|Doğrulama bağlantısı/).count()) throw new Error("Hesabım'da e-posta doğrulama bölümü duruyor");
  await expectVisible(page.locator("header").getByRole("link", { name: /Hesabım/ }).first());
});

await step("Çıkış sonrası yalnızca e-posta + kodla giriş", async () => {
  await page.getByRole("button", { name: /Çıkış yap/ }).click();
  await page.waitForURL(`${BASE}/`);
  await go("/giris/");
  await page.getByLabel("E-posta adresin").fill(EMAIL);
  await page.getByRole("button", { name: "Giriş kodu gönder" }).click();
  await expectVisible(page.getByText("Demo modu: e-posta gönderilmedi"));
  await page.getByRole("button", { name: "Kodu otomatik doldur" }).click();
  await page.getByRole("button", { name: "Doğrula ve giriş yap" }).click();
  await page.waitForURL(/\/hesabim\//);
  // Deleting an account needs the server; the preview build has no such button.
  await expectVisible(page.getByRole("button", { name: /Çıkış yap/ }));
  if (await page.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }).count()) throw new Error("önizlemede hesap silme butonu var");
  if (await page.getByRole("heading", { name: "Satın aldıklarım" }).count()) throw new Error("önizlemede Satın aldıklarım bölümü var");
  await go("/");
  await expectVisible(page.getByRole("heading", { name: "Merak edilenler" }));
  if (await page.getByRole("heading", { name: "Alıcı yorumları" }).count()) throw new Error("önizlemede alıcı yorumları bölümü var");
});

await step("Teklif formu: doğrulama, fotoğraf, özet, gönderim", async () => {
  await go("/teklif-olustur/");
  await page.getByRole("button", { name: "Özeti gör" }).click();
  await expectVisible(page.getByText(/Göndermeden önce \d+ alanı düzelt/));
  await page.getByLabel("Sistem adı veya kısa başlık").fill(TITLE);
  await page.getByLabel("İşlemci").fill("Intel Core i5-12400F");
  await page.getByLabel("Ekran kartı").fill("RTX 3060 12 GB");
  // Pre-valuation needs Kurozen's own purchase data on the server; the preview has none.
  await page.waitForTimeout(800);
  if (await page.locator("[data-testid='on-degerleme']").count()) throw new Error("önizlemede ön değerleme görünüyor");
  await page.getByLabel("RAM", { exact: true }).fill("16 GB DDR4");
  await page.getByLabel("Depolama").fill("1 TB NVMe");
  await page.getByLabel("Kullanım durumu").fill("Bir yıl, ağırlıklı oyun.");
  await page.getByLabel("Beklediğin fiyat").fill("27500");
  await page.getByRole("checkbox", { name: "Faturası var" }).check();
  await page.locator('input[type="file"]').setInputFiles(photo);
  await expectVisible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  await page.getByRole("button", { name: "Özeti gör" }).click();
  await expectVisible(page.getByText("27.500"));
  await page.getByRole("button", { name: "Teklifi gönder" }).click();
  const number = page.getByText(/KZ-\d{4}-\d{4}/);
  await expectVisible(number);
  offerNumber = (await number.first().textContent()).match(/KZ-\d{4}-\d{4}/)[0];
});

await step("Yönetim: demo uyarısı, teklif bulunur, bilgi istenir", async () => {
  await go("/yonetim/");
  await expectVisible(page.getByText(/güvenli değil/i));
  await page.getByRole("button", { name: "Demo yönetici olarak devam et" }).click();
  await go("/yonetim/teklifler/");
  await page.getByPlaceholder("No, başlık, bileşen ya da telefon ara").fill(offerNumber);
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  await page.waitForURL(/\/yonetim\/teklif\/\?id=/);
  await page.locator("label", { hasText: "Bilgi iste" }).click();
  await page.getByRole("button", { name: "Durumu güncelle" }).click();
  await expectVisible(page.getByText(/Satıcıdan ne istediğini yaz|mesaj yaz/i));
  await page.getByLabel("Satıcıya mesaj").fill("Ekran kartının arka yüzünün fotoğrafını ekler misin?");
  await page.getByLabel(/^Dahili not \(isteğe/).fill("Fiyat makul, fotoğraf bekleniyor.");
  await page.getByRole("button", { name: "Durumu güncelle" }).click();
  await expectVisible(page.getByText("Bilgi bekleniyor"));
});

await step("Satıcı: isteği görür, dahili notu görmez, yanıtlar", async () => {
  await go("/hesabim/");
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  await expectVisible(page.getByText("Ekran kartının arka yüzünün fotoğrafını ekler misin?"));
  if (await page.getByText("Fiyat makul, fotoğraf bekleniyor.").count()) throw new Error("dahili not satıcıya görünüyor");
  const steps = page.getByRole("region", { name: "Teklifin hangi adımda" });
  await expectVisible(steps.locator('[aria-current="step"]', { hasText: "İnceleme" }));
  await expectVisible(steps.getByText("Bilgi bekleniyor"));
  await expectVisible(steps.getByText(/Sıra sende: istediğimiz bilgiyi/));
  await page.getByLabel("Mesajın").fill("Ekledim, arka yüzde çizik yok.");
  await page.locator('input[type="file"]').setInputFiles(photo);
  await expectVisible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  await page.getByRole("button", { name: /Yanıtı gönder|Gönder/ }).first().click();
  await expectVisible(page.getByText("İnceleniyor"));
});

await step("Yönetim: fiyat teklifi verilir, satıcı adım çubuğunda sırasını görür", async () => {
  await go("/yonetim/teklifler/");
  await page.getByPlaceholder("No, başlık, bileşen ya da telefon ara").fill(offerNumber);
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  await page.locator("label", { hasText: "Fiyat teklifi ver" }).click();
  await page.getByLabel("Teklif ettiğin tutar (₺)").fill("25000");
  await page.getByRole("button", { name: "Durumu güncelle" }).click();
  await expectVisible(page.getByText("Fiyat teklifi verildi").first());
  await go("/hesabim/");
  await expectVisible(page.getByRole("img", { name: /İlerleme: 4 adımın 3\. adımı, Fiyat teklifi/ }).first());
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  const steps = page.getByRole("region", { name: "Teklifin hangi adımda" });
  await expectVisible(steps.locator('[aria-current="step"]', { hasText: "Fiyat teklifi" }));
  await expectVisible(steps.getByText("Sıra sende", { exact: true }));
  await expectVisible(page.getByRole("button", { name: "Teklifi kabul et" }));
});

await step("Yönetim: teklif kabul edilir, satıcı tutarı görür", async () => {
  await go("/yonetim/teklifler/");
  await page.getByPlaceholder("No, başlık, bileşen ya da telefon ara").fill(offerNumber);
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  await page.locator("label", { hasText: "Kabul et" }).click();
  await page.getByLabel("Önerilen tutar (₺)").fill("26000");
  await page.getByLabel("Satıcıya mesaj").fill("Yarın 14:00'te görüşelim mi?");
  await page.getByRole("button", { name: "Durumu güncelle" }).click();
  await expectVisible(page.getByText("Kabul edildi"));
  await go("/hesabim/");
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  await expectVisible(page.getByText("26.000"));
  const steps = page.getByRole("region", { name: "Teklifin hangi adımda" });
  if (await steps.locator('[aria-current="step"]').count()) throw new Error("kapanan teklifte hâlâ şu anki adım var");
  await expectVisible(steps.getByText("Kabul edildi"));
  if (await steps.getByText("Sırada ne var?").count()) throw new Error("kapanan teklifte 'Sırada ne var?' görünüyor");
});

const LISTING = "E2E Ekran Kartı RX 6600";

await step("Takaslı teklif: ilan seçilir, fiyat teklifinden sonra fark görünür", async () => {
  const TRADE_TITLE = "Takaslı Deneme Sistemi";
  const tl = (value) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(value);
  await go("/teklif-olustur/");
  const guide = page.getByRole("region", { name: "Fotoğraf rehberi" });
  for (const item of ["Şunların net fotoğrafları teklifini hızlandırır:", "Kasa önden ve yan kapağı açık", "Ekran kartının arka yüzü ve etiketi", "Güç kaynağının etiketi", "Sistem bilgisi ekranı", "Seri numarası"]) {
    await expectVisible(guide.getByText(item, { exact: true }));
  }
  await page.getByLabel("Sistem adı veya kısa başlık").fill(TRADE_TITLE);
  await page.getByLabel("İşlemci").fill("Ryzen 5 3600");
  await page.getByLabel("Ekran kartı").fill("GTX 1660 Super");
  await page.getByLabel("RAM", { exact: true }).fill("16 GB DDR4");
  await page.getByLabel("Depolama").fill("512 GB SSD");
  await page.getByLabel("Kullanım durumu").fill("İki yıl.");
  await page.getByLabel("Beklediğin fiyat").fill("15000");
  await page.locator('input[type="file"]').setInputFiles(photo);
  await expectVisible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  const wants = page.getByRole("checkbox", { name: "Bir ilanla takas etmek istiyorum" });
  if (await wants.isChecked()) throw new Error("takas kutusu önceden işaretli");
  await wants.check();
  await page.getByRole("button", { name: "Özeti gör" }).click();
  await expectVisible(page.getByText("Takas için bir ilan seç.").first());
  const select = page.getByLabel("Takas istediğin ilan");
  const label = (await select.locator("option").nth(1).textContent()) ?? "";
  const [tradeTitle, priceText] = label.split(" · ");
  const listingPrice = Number(priceText.replace(/\D/g, ""));
  await select.selectOption({ index: 1 });
  await shot("takas-form", page.getByRole("group", { name: "Takas" }));
  await shot("fotograf-rehberi", guide);
  await page.getByRole("button", { name: "Özeti gör" }).click();
  await expectVisible(page.getByText(`${tradeTitle} · ${tl(listingPrice)}`));
  await page.getByRole("button", { name: "Teklifi gönder" }).click();
  const number = (await page.getByText(/KZ-\d{4}-\d{4}/).first().textContent()).match(/KZ-\d{4}-\d{4}/)[0];

  await go("/hesabim/");
  await page.getByRole("link", { name: new RegExp(TRADE_TITLE) }).first().click();
  const sellerTrade = page.getByRole("region", { name: "Takas" });
  await expectVisible(sellerTrade.getByRole("link", { name: tradeTitle }));
  await expectVisible(sellerTrade.getByText("Fark, fiyat teklifimiz hazır olunca görünür."));

  await go("/yonetim/teklifler/");
  await page.getByPlaceholder("No, başlık, bileşen ya da telefon ara").fill(number);
  await page.getByRole("link", { name: new RegExp(TRADE_TITLE) }).first().click();
  await page.locator("label", { hasText: "Fiyat teklifi ver" }).click();
  await page.getByLabel("Teklif ettiğin tutar (₺)").fill("1000");
  await page.getByRole("button", { name: "Durumu güncelle" }).click();
  await expectVisible(page.getByRole("region", { name: "Takas" }).getByText(`${tl(listingPrice - 1000)} farkı satıcı öder`));
  await shot("takas-yonetim", page.getByRole("region", { name: "Takas" }));

  await go("/hesabim/");
  await page.getByRole("link", { name: new RegExp(TRADE_TITLE) }).first().click();
  await expectVisible(page.getByRole("region", { name: "Takas" }).getByText("Fark (ilan fiyatı − fiyat teklifimiz)"));
  await expectVisible(page.getByRole("region", { name: "Takas" }).getByText(`${tl(listingPrice - 1000)} farkı sen ödersin`));
  await shot("takas-satici", page.getByRole("region", { name: "Takas" }));
});

await step("Takasla yükselt: ilandan teklif formuna, ilan takas için seçili gelir", async () => {
  await go("/ilan/?id=ornek-rtx-3070");
  await page.getByRole("link", { name: "Takasla yükselt" }).click();
  await page.waitForURL(/\/teklif-olustur\/\?takas=ornek-rtx-3070/);
  const wants = page.getByRole("checkbox", { name: "Bir ilanla takas etmek istiyorum" });
  await expectVisible(page.getByText(/NVIDIA GeForce RTX 3070 8 GB ilanıyla takas/));
  if (!(await wants.isChecked())) throw new Error("takas kutusu işaretli gelmedi");
  if ((await page.getByLabel("Takas istediğin ilan").inputValue()) !== "ornek-rtx-3070") throw new Error("takas ilanı seçili gelmedi");
  await shot("takasla-yukselt", page.getByRole("group", { name: "Takas" }));
  await wants.uncheck();
  await page.waitForTimeout(800); // the draft (with the box unticked) is saved after a short pause
  // An unknown or sold listing in the address is ignored.
  await go("/teklif-olustur/?takas=boyle-bir-ilan-yok");
  await expectVisible(wants);
  if (await wants.isChecked()) throw new Error("bilinmeyen ilanla takas seçildi");
  if (await page.getByText(/ilanıyla takas/).count()) throw new Error("bilinmeyen ilan için takas notu");
});

await step("Yönetim: ilan oluşturulur ve yayınlanır", async () => {
  await go("/yonetim/ilan/");
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await expectVisible(page.getByText(/Başlık/).locator("..").getByText(/yaz|gerekli|zorunlu/i));
  await page.getByLabel("Başlık").fill(LISTING);
  await page.getByLabel("Fiyat (₺)").fill("7.250");
  await page.getByLabel("Kısa özet").fill("Az kullanılmış, kutulu.");
  await page.getByLabel("1. özellik adı").fill("Bellek");
  await page.getByLabel("1. özellik değeri").fill("8 GB GDDR6");
  await page.locator('input[type="file"]').setInputFiles(photo);
  await expectVisible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  await page.getByRole("radio", { name: "Yayında", exact: true }).check();
  // Inspection report: the template only suggests titles; the value is typed in.
  await page.getByRole("button", { name: "Kontrol raporu ekle" }).click();
  await page.getByLabel("Kontrol eden").fill("Kurozen Gear");
  await page.getByRole("button", { name: "Ekran kartı stres testi" }).click();
  await page.getByLabel("Ekran kartı stres testi: ölçülen değer").fill("En yüksek 68 °C");
  if (await page.getByRole("heading", { name: "Cihaz bilgisi (gizli)" }).count()) throw new Error("önizlemede cihaz bilgisi bölümü var");
  // Sales, warranty claims and reviews live on the server; the preview panel has no such pages.
  if (await page.getByRole("link", { name: /Garanti talepleri|Alıcı yorumları|Raporlar/ }).count()) throw new Error("önizleme panelinde satış sonrası sayfaları ya da raporlar var");
  if (await page.getByRole("heading", { name: "Maliyet (gizli)" }).count()) throw new Error("önizlemede maliyet bölümü var");
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await page.waitForURL(/\/yonetim\/ilan\/\?id=/);
});

await step("Yeni ilan sitede görünür, ilgi bildirimi gönderilir", async () => {
  await go("/ilanlar/?q=RX%206600");
  const card = page.locator("article", { hasText: LISTING }).first();
  await expectVisible(card.getByText("Kontrol raporlu"));
  await page.getByRole("link", { name: new RegExp(LISTING) }).first().click();
  await page.waitForURL(/\/ilan\/\?id=/);
  await expectVisible(page.getByRole("heading", { name: LISTING }));
  await expectVisible(page.getByText("7.250"));
  await expectVisible(page.getByRole("link", { name: /1 ay Kurozen garantisi/ }));
  // Sections stack as folds: only the description is open; there is no tab row and no key-spec boxes.
  if (!(await page.locator("details[data-fold='aciklama']").evaluate((el) => el.open))) throw new Error("açıklama açık başlamadı");
  for (const fold of ["ozellikler", "kontrol-raporu", "nasil-alinir"]) {
    if (await page.locator(`details[data-fold='${fold}']`).evaluate((el) => el.open)) throw new Error(`${fold} kapalı başlamadı`);
  }
  if (await page.getByRole("navigation", { name: "İlan bölümleri" }).count()) throw new Error("bölüm sekmeleri hâlâ var");
  if (await page.locator("#one-cikan-ozellikler").count()) throw new Error("öne çıkan bilgi kutuları hâlâ var");
  const report = page.locator("details[data-fold='kontrol-raporu']");
  await expectVisible(report.getByRole("heading", { name: "Kurozen kontrol raporu" }));
  await report.locator("summary").click();
  const row = report.locator("li", { hasText: "Ekran kartı stres testi" });
  await expectVisible(row.getByText("En yüksek 68 °C"));
  await expectVisible(row.getByText("Sorunsuz"));
  await expectVisible(report.getByText(/Kontrol eden: Kurozen Gear/));
  await page.getByRole("button", { name: "İlgileniyorum" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Adın").fill("Deneme Kişi");
  await dialog.getByLabel("Cep telefonu").fill("0533 222 33 44");
  await dialog.getByRole("button", { name: "İlgimi bildir" }).click();
  await expectVisible(dialog.getByText(/aydınlatma metnini okuduğunu/i));
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "İlgimi bildir" }).click();
  await expectVisible(dialog.getByRole("button", { name: "Tamam" }));
  await dialog.getByRole("button", { name: "Tamam" }).click();
});

await step("Kontrol raporu yazdırılabilir sayfada QR ile açılır; garanti sayfası ve rapor filtresi çalışır", async () => {
  await go("/ilanlar/?q=RX%206600");
  await page.getByRole("link", { name: new RegExp(LISTING) }).first().click();
  await page.waitForURL(/\/ilan\/\?id=/);
  const id = new URL(page.url()).searchParams.get("id");
  await page.locator("details[data-fold='kontrol-raporu'] summary").click();
  await page.getByRole("link", { name: "Raporu yazdır" }).click();
  await page.waitForURL(/\/ilan\/rapor\/\?id=/);
  await expectVisible(page.getByRole("heading", { level: 1, name: /Kontrol Raporu/ }));
  await expectVisible(page.getByText(LISTING).first());
  await expectVisible(page.getByText("Ekran kartı stres testi"));
  const qr = page.getByRole("img", { name: "İlan sayfasının QR kodu" });
  await expectVisible(qr);
  if (!(await qr.getAttribute("src"))?.startsWith("data:image/")) throw new Error("QR kodu çizilmedi");
  const link = await page.getByTestId("rapor-ilan-baglantisi").innerText();
  if (!link.includes(`/ilan/?id=${id}`)) throw new Error(`rapor sayfası ilana bağlanmıyor: ${link}`);
  await go("/ilan/rapor/?id=yok-boyle-ilan");
  await expectVisible(page.getByText("Rapor bulunamadı"));

  await go("/garanti/");
  await expectVisible(page.getByRole("heading", { level: 1, name: "Kurozen garantisi" }));
  await expectVisible(page.getByText(/teslim gününden başlar/i).first());
  await expectVisible(page.getByText(/fikir değişikliği/i).first());
  await expectVisible(page.getByText(/hukuki danışmanlık değildir/i).first());
  await expectVisible(page.getByText(/bedel indirimi/i).first());
  if (await page.getByText(/karar veririz/i).count()) throw new Error("garanti sayfası seçimlik hakkı daraltıyor");
  await expectVisible(page.locator("footer").getByRole("link", { name: "Garanti" }));

  await go("/ilanlar/?ozellik=raporlu");
  await expectVisible(page.getByText("Üretici garantisi devam ediyor").first());
  await expectVisible(page.locator("article", { hasText: LISTING }).first());
  // Results only: "Son baktıkların" below them lists any listing seen before.
  const cards = await page.locator("main article:not(section[aria-labelledby='son-bakilanlar'] article)").count();
  const reported = await page.locator("main article:not(section[aria-labelledby='son-bakilanlar'] article)", { hasText: "Kontrol raporlu" }).count();
  if (cards !== reported) throw new Error(`rapor filtresi raporsuz ilan gösterdi (${reported}/${cards})`);
});

await step("Yönetim: ilgi bildirimi listelenir, ilan satıldı yapılır", async () => {
  await go("/yonetim/ilgi/");
  await expectVisible(page.getByText("Deneme Kişi"));
  await page.getByRole("checkbox", { name: /Dönüş yapıldı/ }).first().check();
  await go("/yonetim/ilanlar/");
  const row = page.locator("[data-listing]", { hasText: LISTING }).filter({ visible: true }).first();
  await row.getByRole("combobox").selectOption("satildi");
  await go("/ilanlar/?q=RX%206600");
  await expectVisible(page.getByText("0 ilan", { exact: true }));
  await go("/ilanlar/?q=RX%206600&satilanlar=1");
  await expectVisible(page.getByText("Satıldı"));
});

await step("Hesabım'da ilgilendiğim ilan görünür", async () => {
  await go("/ilanlar/");
  await page.locator("main a[href*='/ilan/?id=']").first().click();
  await page.waitForURL(/\/ilan\/\?id=/);
  const title = (await page.getByRole("heading", { level: 1 }).innerText()).trim();
  await page.getByRole("button", { name: "İlgileniyorum" }).click();
  const dialog = page.getByRole("dialog");
  if ((await dialog.getByLabel("Adın").inputValue()) !== "Deneme Satıcı") throw new Error("ilgi formunda hesaptaki ad dolu gelmedi");
  const phoneBox = dialog.getByLabel("Cep telefonu");
  if ((await phoneBox.inputValue()).replace(/\D/g, "").slice(-10) !== SELLER.replace(/\D/g, "").slice(-10)) {
    throw new Error("ilgi formunda hesaptaki numara dolu gelmedi");
  }
  if (!(await phoneBox.isEditable())) throw new Error("ilgi formundaki numara değiştirilemiyor");
  await dialog.getByLabel("Adın").fill("Hesap Sahibi");
  await dialog.getByRole("checkbox", { name: /aydınlatma metnini/i }).check();
  await dialog.getByRole("button", { name: "İlgimi bildir" }).click();
  await dialog.getByRole("button", { name: "Tamam" }).click();
  await go("/hesabim/");
  const section = page.locator("#ilgilerim");
  await expectVisible(section.getByRole("heading", { name: "İlgilendiğim İlanlar" }));
  await expectVisible(section.getByRole("link", { name: title }));
  await go("/yonetim/ilgi/");
  const card = page.locator("article", { hasText: "Hesap Sahibi" });
  await card.getByRole("button", { name: "Zaman öner" }).click();
  await card.getByRole("button", { name: "Zamanı öner" }).click();
  await expectVisible(card.getByText(/^Önerildi: /));
  await go("/hesabim/");
  await expectVisible(page.locator("#ilgilerim").getByText(/^Önerilen: .+ · Akşam$/));
  await expectVisible(page.locator("#ilgilerim").getByText("Uymuyorsa bize yaz."));
});

await step("Yönetim: arama paleti, kısayollar ve ilan kopyalama", async () => {
  await go("/yonetim/");
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Teklif, ilan, kişi ya da sayfa ara" });
  await expectVisible(search);
  await search.fill("RX 6600");
  await expectVisible(page.getByRole("option", { name: new RegExp(LISTING) }));
  await page.keyboard.press("Escape");
  await page.keyboard.press("?");
  await expectVisible(page.getByRole("dialog", { name: "Klavye kısayolları" }));
  await page.keyboard.press("Escape");
  await page.keyboard.press("g");
  await page.keyboard.press("i");
  await page.waitForURL(/\/yonetim\/ilanlar\//);
  const row = page.locator("[data-listing]", { hasText: LISTING }).filter({ visible: true }).first();
  await row.getByRole("button", { name: /kopyala/ }).click();
  await page.waitForURL(/\/yonetim\/ilan\/\?id=/);
  if ((await page.getByLabel("Başlık").inputValue()) !== `${LISTING} (kopya)`) throw new Error("kopya başlığı yanlış");
  await expectVisible(page.getByRole("radio", { name: "Taslak", exact: true }));
  if (!(await page.getByRole("radio", { name: "Taslak", exact: true }).isChecked())) throw new Error("kopya taslak değil");
});

await step("Yönetici ilan ayrıntısı girer, detayda görünür", async () => {
  await go("/yonetim/ilan/?id=ornek-telefon");
  const details = page.getByRole("group", { name: "Ayrıntılar" });
  await expectVisible(details);
  // Price data reads real purchases and sales: there are none in the preview.
  if (await page.getByRole("heading", { name: "Fiyat verisi" }).count()) throw new Error("önizlemede fiyat verisi görünüyor");
  await details.getByLabel("Batarya sağlığı").fill("120");
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await expectVisible(details.getByText("0 ile 100 arasında bir değer yaz."));
  await details.getByLabel("Batarya sağlığı").fill("91");
  // Samples have no photos; a published listing needs one.
  await page.locator('input[type="file"]').setInputFiles(photo);
  await expectVisible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await expectVisible(page.getByText("İlan güncellendi"));
  await go("/ilan/?id=ornek-telefon");
  const specs = page.locator("details[data-fold='ozellikler']");
  await specs.locator("summary").click();
  const row = specs.locator("dl > div", { hasText: "Batarya sağlığı" });
  await expectVisible(row.getByText("%91", { exact: true }));
  // DEMO: no server, so no price alert to promise.
  if (await page.getByRole("button", { name: "Fiyat düşerse haber ver" }).count()) throw new Error("demoda fiyat alarmı düğmesi var");
});

await step("Favoriler: karttan eklenir, başlıkta sayılır, favoriler sayfasında görünür", async () => {
  await go("/ilanlar/");
  const heart = page.getByRole("button", { name: /favorilere ekle$/ }).first();
  await heart.click();
  await expectVisible(page.getByRole("link", { name: "Favorilerim, 1 ilan" }));
  await go("/favoriler/");
  await expectVisible(page.getByText("1 favori ilan"));
  await page.getByRole("button", { name: /favorilerden çıkar$/ }).first().click();
  await expectVisible(page.getByText("Henüz favorin yok"));
  await go("/ilan/?id=ornek-rtx-3070");
  await page.getByRole("button", { name: "Favorilere ekle", exact: true }).click();
  await expectVisible(page.getByRole("button", { name: "Favorilerde" }));
});

await step("Fiyatı düşen ilan kartta rozetle görünür; favoride düşüş yazar", async () => {
  await go("/ilanlar/?kategori=telefon");
  // The "Son baktıkların" strip can show the same card again; the results come first.
  await page.getByRole("button", { name: "iPhone 13 128 GB: favorilere ekle" }).first().click();
  await go("/yonetim/ilan/?id=ornek-telefon");
  await page.getByLabel("Fiyat (₺)").fill("20.000");
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await expectVisible(page.getByText("İlan güncellendi"));
  await go("/ilanlar/?kategori=telefon");
  const card = page.locator("article", { hasText: "iPhone 13 128 GB" }).first();
  await expectVisible(card.getByText("Fiyatı düştü"));
  await expectVisible(card.locator("s", { hasText: "Önceki fiyat" }));
  await go("/favoriler/");
  await expectVisible(page.getByText("Eklediğinden beri ₺1.000 düştü"));
});

await step("Karşılaştırma: iki ilan, tablo, farklar vurgulu", async () => {
  await go("/karsilastir/");
  await expectVisible(page.getByText("Karşılaştırmak için ilanlarda Karşılaştır'a bas"));
  await go("/ilanlar/");
  const buttons = page.getByRole("button", { name: /^Karşılaştır: / });
  await buttons.nth(0).click();
  await buttons.nth(1).click();
  if ((await buttons.nth(0).getAttribute("aria-pressed")) !== "true") throw new Error("karşılaştır düğmesi basılı görünmüyor");
  const bar = page.getByRole("region", { name: "Karşılaştırma listesi" });
  await expectVisible(bar.getByRole("link", { name: "Karşılaştır (2)" }));
  await buttons.nth(2).click();
  await buttons.nth(3).click();
  await expectVisible(page.getByText("En fazla 3 ilan karşılaştırabilirsin"));
  await buttons.nth(2).click();
  await bar.getByRole("link", { name: "Karşılaştır (2)" }).click();
  await page.waitForURL(/\/karsilastir\//);
  const table = page.getByRole("table");
  await expectVisible(table);
  if ((await table.locator("thead th").count()) !== 2) throw new Error("tabloda iki ilan sütunu yok");
  const priceRow = table.locator("tbody tr", { has: page.getByRole("rowheader", { name: "Fiyat" }) });
  if ((await priceRow.getAttribute("data-differs")) !== "true") throw new Error("farklı fiyat vurgulanmadı");
  await expectVisible(page.getByText("Farklı olan satırlar vurgulu."));
  await page.getByRole("button", { name: "Listeyi temizle" }).click();
  await expectVisible(page.getByText("Karşılaştırmak için ilanlarda Karşılaştır'a bas"));
});

await step("Birlikte al: iki ilan listeye eklenir, tek istek gider, yönetici paket fiyatı yazar, Hesabım'da görünür", async () => {
  await go("/birlikte-al/");
  await expectVisible(page.getByRole("heading", { name: "Birlikte Al Listen Boş" }));
  await go("/ilanlar/");
  const links = await page.locator("main a[href*='/ilan/?id=']").evaluateAll((items) => [...new Set(items.map((a) => a.getAttribute("href")))]);
  let added = 0;
  for (const href of links) {
    if (added === 2) break;
    await page.goto(new URL(href, BASE).href, { waitUntil: "networkidle" });
    const button = page.getByRole("button", { name: "Birlikte al", exact: true });
    if ((await button.count()) === 0) continue;
    await button.click();
    await expectVisible(page.getByRole("button", { name: "Birlikte al listende" }));
    added += 1;
  }
  if (added !== 2) throw new Error("satışta iki ilan bulunamadı");
  const bar = page.getByRole("region", { name: "Birlikte al listesi" });
  await expectVisible(bar.getByText("Birlikte al · 2 ilan"));
  await bar.getByRole("link", { name: "Listeyi gör" }).click();
  await page.waitForURL(/\/birlikte-al\//);
  if ((await page.locator("[data-bundle-item]").count()) !== 2) throw new Error("listede iki ilan yok");
  await expectVisible(page.getByText("Bu bir sepet değil: sitede ödeme alınmaz, ilanlar ayrılmaz."));
  await shot("birlikte-al", page.locator("main"));
  await page.getByRole("button", { name: "Birlikte almak istiyorum" }).click();
  const dialog = page.getByRole("dialog");
  await expectVisible(dialog.getByText(/^2 ilan · ayrı ayrı toplam ₺/));
  await dialog.getByRole("button", { name: "Paket fiyatı iste" }).click();
  await expectVisible(dialog.getByText("Devam etmek için aydınlatma metnini okuduğunu onayla."));
  await dialog.getByRole("checkbox", { name: /aydınlatma metnini/i }).check();
  await dialog.getByRole("button", { name: "Paket fiyatı iste" }).click();
  await expectVisible(dialog.getByText("İsteğin iletildi"));
  await dialog.getByRole("button", { name: "Tamam" }).click();
  await expectVisible(page.getByRole("heading", { name: "Birlikte Al Listen Boş" }));
  await go("/yonetim/ilgi/");
  const card = page.locator("article", { hasText: "Birlikte alım · 2 ilan" }).first();
  await expectVisible(card);
  await card.getByLabel("Paket fiyatı (₺)").fill("12345");
  await card.getByRole("button", { name: "Paket fiyatını kaydet" }).click();
  await expectVisible(card.getByText("Paket fiyatı: ₺12.345"));
  await go("/hesabim/");
  const mine = page.locator("#ilgilerim");
  await expectVisible(mine.getByText("Birlikte alım · 2 ilan"));
  await expectVisible(mine.getByText("Paket fiyatı: ₺12.345"));
});

await step("Son baktıkların ilanlar sayfasında görünür", async () => {
  await go("/ilan/?id=ornek-i5-12400f");
  await go("/ilan/?id=ornek-rtx-3070");
  const own = page.getByRole("region", { name: "Son baktıkların" });
  await expectVisible(own.getByRole("link", { name: /i5-12400F/ }));
  if ((await own.getByRole("link", { name: /RTX 3070/ }).count()) !== 0) throw new Error("açık ilan kendi şeridinde");
  await go("/ilanlar/");
  const strip = page.getByRole("region", { name: "Son baktıkların" });
  await expectVisible(strip.getByRole("link", { name: /RTX 3070/ }));
  await expectVisible(strip.getByRole("link", { name: /i5-12400F/ }));
});

await step("Paylaş: WhatsApp bağlantısı ve Instagram görseli indirilir", async () => {
  await go("/ilan/?id=ornek-rtx-3070");
  await page.getByRole("button", { name: "Paylaş", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const wa = await dialog.getByRole("link", { name: /WhatsApp/ }).getAttribute("href");
  if (!wa?.startsWith("https://wa.me/?text=") || !decodeURIComponent(wa).includes("ornek-rtx-3070")) throw new Error(`WhatsApp bağlantısı hatalı: ${wa}`);
  await dialog.getByRole("button", { name: "Görseli hazırla" }).click();
  const link = dialog.getByRole("link", { name: "Görseli indir" });
  await expectVisible(link, 15000);
  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  const file = await download.path();
  const { statSync } = await import("node:fs");
  if (!download.suggestedFilename().endsWith(".png") || statSync(file).size < 20000) throw new Error("görsel boş ya da hatalı");
  await download.saveAs(path.join(root, "test-results", "paylasim-gorseli.png"));
  await page.keyboard.press("Escape");
});

await step("Instagram Stüdyosu: hikâye, gönderi, teknik şablon, kaydırmalı gönderi ve açıklama metni", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/yonetim/ilan/?id=ornek-rtx-3070");
  await page.getByRole("button", { name: "Instagram Stüdyosu" }).click();
  const studio = page.getByRole("dialog", { name: "Instagram Stüdyosu" });
  const preview = studio.getByRole("region", { name: "Önizleme" }).locator("img");
  await expectVisible(studio.getByRole("img", { name: /gönderi görseli$/ }), 15000);
  if ((await preview.evaluate((img) => img.naturalHeight)) !== 1350) throw new Error("gönderi 1080×1350 değil");
  await studio.getByRole("group", { name: "Boyut" }).getByRole("button", { name: /^Hikâye/ }).click();
  await expectVisible(studio.getByRole("img", { name: /hikâye görseli$/ }), 15000);
  if ((await preview.evaluate((img) => img.naturalHeight)) !== 1920) throw new Error("hikâye 1080×1920 değil");
  await studio.getByRole("group", { name: "Şablon" }).getByRole("button", { name: "Teknik" }).click();
  const text = await studio.getByLabel("Açıklama ve etiketler").inputValue();
  if (!text.includes("#kurozengear") || !text.includes("Antalya · elden teslim") || /rule the dark/i.test(text)) throw new Error("açıklama metni hatalı");
  const downloadLink = studio.getByRole("link", { name: "Görseli İndir" });
  await page.waitForFunction((el) => el?.getAttribute("download")?.endsWith("-hikaye-teknik.png"), await downloadLink.elementHandle(), { timeout: 15000 });
  const [download] = await Promise.all([page.waitForEvent("download"), downloadLink.click()]);
  if (!download.suggestedFilename().endsWith("-hikaye-teknik.png")) throw new Error(`dosya adı: ${download.suggestedFilename()}`);
  await studio.getByRole("button", { name: "Kaydırmalı Gönderi" }).click();
  const slides = studio.getByRole("list", { name: "Slaytlar" }).getByRole("img");
  await expectVisible(slides.nth(2), 15000);
  if ((await slides.count()) < 3) throw new Error("kaydırmalı gönderide en az 3 slayt yok");
  if ((await slides.first().getAttribute("alt")) !== "1. slayt: Kapak") throw new Error("ilk slayt kapak değil");
  await page.keyboard.press("Escape");
});

await step("Instagram Stüdyosu: satılan ilan 'Satıldı' şablonuyla açılır, 'Fiyat düştü' kapalı", async () => {
  await go("/yonetim/ilan/?id=ornek-650w-psu");
  await page.getByRole("button", { name: "Instagram Stüdyosu" }).click();
  const studio = page.getByRole("dialog", { name: "Instagram Stüdyosu" });
  const templates = studio.getByRole("group", { name: "Şablon" });
  if ((await templates.getByRole("button", { name: "Satıldı" }).getAttribute("aria-pressed")) !== "true") throw new Error("satılan ilan Satıldı şablonuyla açılmadı");
  if (!(await templates.getByRole("button", { name: "Fiyat düştü" }).isDisabled())) throw new Error("satılan ilanda Fiyat düştü açık");
  await expectVisible(studio.getByText("Satıldı şablonu satılan ilanda açılır.").or(studio.getByText(/Fiyat düştü şablonu/)));
  const downloadLink = studio.getByRole("link", { name: "Görseli İndir" });
  await page.waitForFunction((el) => el?.getAttribute("download")?.endsWith("-gonderi-satildi.png"), await downloadLink.elementHandle(), { timeout: 15000 });
  const text = await studio.getByLabel("Açıklama ve etiketler").inputValue();
  if (!text.startsWith("SATILDI · ") || /rule the dark/i.test(text)) throw new Error("satıldı açıklaması hatalı");
  const [download] = await Promise.all([page.waitForEvent("download"), downloadLink.click()]);
  await download.saveAs(path.join(root, "test-results", "studyo-satildi-gonderi.png"));
  await studio.getByRole("group", { name: "Boyut" }).getByRole("button", { name: /^Hikâye/ }).click();
  await page.waitForFunction((el) => el?.getAttribute("download")?.endsWith("-hikaye-satildi.png"), await downloadLink.elementHandle(), { timeout: 15000 });
  const [story] = await Promise.all([page.waitForEvent("download"), downloadLink.click()]);
  await story.saveAs(path.join(root, "test-results", "studyo-satildi-hikaye.png"));
  await studio.screenshot({ path: path.join(root, "test-results", "studyo-satildi-pencere.png") });
  await page.keyboard.press("Escape");
});

await step("Parça talebi: boş aramadan forma, doğrulama, gönderim", async () => {
  await go("/ilanlar/?q=RX%207900");
  await page.getByRole("link", { name: "Bu parçayı arıyorum" }).first().click();
  await page.waitForURL(/\/parca-talebi\/\?q=RX/);
  const part = page.getByLabel("Ne arıyorsun?");
  if ((await part.inputValue()) !== "RX 7900") throw new Error("arama metni forma taşınmadı");
  if ((await page.getByLabel("Cep telefonu").inputValue()) !== SELLER) throw new Error("telefon doldurulmadı");
  if ((await page.getByLabel("Adın").inputValue()) !== "Deneme Satıcı") throw new Error("ad hesaptan dolmadı");
  await page.getByLabel("Adın").fill("");
  await page.getByRole("button", { name: "Talebi gönder" }).click();
  await expectVisible(page.getByText("Adını yaz."));
  await page.getByLabel("Adın").fill("Talep Sahibi");
  await page.getByLabel(/^En fazla bütçen/).fill("25000");
  if (await page.getByRole("checkbox", { name: /e-postayla/ }).count()) throw new Error("demo sürümde e-posta kutusu görünüyor");
  await page.getByRole("checkbox", { name: /KVKK aydınlatma metnini/ }).check();
  await page.getByRole("button", { name: "Talebi gönder" }).click();
  await expectVisible(page.getByRole("heading", { name: "Talebin alındı" }));
});

await step("Parça talebi: hesapta görünür, yönetimde listelenir ve işaretlenir", async () => {
  await go("/hesabim/");
  await expectVisible(page.getByRole("heading", { name: "Parça taleplerim" }));
  await expectVisible(page.getByText("RX 7900"));
  await expectVisible(page.getByText("En fazla ₺25.000"));
  await go("/yonetim/talepler/");
  await expectVisible(page.getByText("Talep Sahibi"));
  await page.getByRole("checkbox", { name: /Dönüş yapıldı/ }).first().check();
  await go("/hesabim/");
  await expectVisible(page.getByText("Dönüş yapıldı"));
  await page.getByRole("button", { name: "Geri çek" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Talebi geri çek" }).click();
  await expectVisible(page.getByText("Parça talebin yok"));
});

await step("Sistem topla: form, Hesabım, yönetici önerisi, müşteri öneriyi görür", async () => {
  await go("/sistem-topla/");
  await expectVisible(page.getByRole("heading", { level: 1, name: "Bana Sistem Topla" }));
  await page.getByRole("button", { name: "Talebi gönder" }).click();
  await expectVisible(page.getByText("Bütçeyi rakamla yaz, en az ₺1.000."));
  await page.getByLabel("Bütçen (₺)").fill("30000");
  await page.getByRole("radio", { name: "Oyun" }).check();
  await page.getByLabel(/Oynadığın oyunlar/).fill("Valorant, CS2");
  for (const name of ["Monitör de dahil olsun", "Klavye, mouse gibi çevre birimleri de dahil olsun"]) {
    if (await page.getByRole("checkbox", { name }).isChecked()) throw new Error(`${name} önceden işaretli`);
  }
  await page.getByLabel("Adın").fill("Sistem Sahibi");
  await page.getByRole("checkbox", { name: /aydınlatma metnini/ }).check();
  await page.getByRole("button", { name: "Talebi gönder" }).click();
  await expectVisible(page.getByRole("heading", { name: "Talebin alındı" }));

  await go("/hesabim/");
  const mine = page.locator("#sistem-taleplerim");
  await expectVisible(mine.getByRole("heading", { name: "Sistem taleplerim" }));
  await expectVisible(mine.getByText("Önerimizi hazırlıyoruz."));

  await go("/yonetim/sistem/");
  const card = page.locator("article", { hasText: "Sistem Sahibi" });
  await expectVisible(card.getByText("₺30.000"));
  await card.getByRole("button", { name: "Öneri yaz" }).click();
  await card.getByLabel("Öneri metni").fill("Bütçene uygun bir oyun sistemi.\nİlk ilan işlemci için.");
  const picked = "NVIDIA GeForce RTX 3070 8 GB";
  await card.getByRole("checkbox", { name: new RegExp(`^${picked} · ₺`) }).check();
  // The samples on sale have no pair to compare (no motherboard, power supply, case or cooler): no panel.
  await card.getByRole("checkbox", { name: /^Intel Core i5-12400F \(kutulu\) · ₺/ }).check();
  await card.getByRole("checkbox", { name: /^32 GB \(2×16\) DDR4/ }).check();
  if (await card.getByRole("heading", { name: "Uyumluluk" }).count()) throw new Error("karşılaştırılacak parça yokken uyumluluk paneli");
  await card.getByRole("button", { name: "Öneriyi gönder" }).click();
  await expectVisible(card.getByText("Öneri gönderildi"));

  await go("/hesabim/");
  await page.locator("#sistem-taleplerim").getByRole("link", { name: /₺30\.000/ }).click();
  await page.waitForURL(/\/hesabim\/sistem\/\?id=/);
  await expectVisible(page.getByText("Bütçene uygun bir oyun sistemi."));
  await expectVisible(page.getByText("İlk ilan işlemci için."));
  await expectVisible(page.getByRole("link", { name: picked }));
  if (!/\/teklif-olustur\/$/.test((await page.getByRole("link", { name: "Eski sistemini teklif et" }).getAttribute("href")) ?? "")) throw new Error("eski sistem bağlantısı yanlış");
});

await step("Ana sayfa: öne çıkan ilanlar önce, sade bölümler, SSS güncel", async () => {
  await go("/");
  const order = await page.locator("main h2").evaluateAll((items) => items.map((item) => item.textContent?.trim()));
  const at = (title) => order.indexOf(title);
  if (at("Öne Çıkan İlanlar") < 0 || at("Öne Çıkan İlanlar") > at("Üç Adımda Teklif") || at("Üç Adımda Teklif") > at("Merak Edilenler")) {
    throw new Error(`ana sayfa sırası beklenmedik: ${order.join(" | ")}`);
  }
  for (const gone of ["İkinci El Donanım için İki Yol", "Nasıl Çalıştığımızı Açıkça Yazıyoruz"]) {
    if (at(gone) >= 0) throw new Error(`ana sayfada kaldırılan bölüm duruyor: ${gone}`);
  }
  const faq = page.locator("#sss");
  for (const q of ["Ne alacağımı bilmiyorum, yardım eder misiniz?", "Bir ilanı görmeye gelebilir miyim?", "Rezerve ne demek?", "Teklifimin durumunu nereden takip ederim?"]) {
    await expectVisible(faq.getByText(q, { exact: true }));
  }
  await expectVisible(page.locator("#nasil-isler").getByRole("heading", { name: "Teklifimizi Al" }));
});

await step("Sistem topla bağlantısı: ana sayfa, ilanlar, mobil menü", async () => {
  const opens = async (link) => {
    await link.click();
    await page.waitForURL(/\/sistem-topla\/$/);
  };
  await go("/");
  await opens(page.locator("main").getByRole("link", { name: "Bana sistem topla", exact: true }));
  await go("/ilanlar/");
  await opens(page.locator("main").getByRole("link", { name: "Bana sistem topla", exact: true }));
  await page.setViewportSize({ width: 375, height: 800 });
  await go("/");
  await page.getByRole("button", { name: "Menüyü aç" }).click();
  await opens(page.getByRole("navigation", { name: "Mobil menü" }).getByRole("link", { name: "Sistem Topla", exact: true }));
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("Menü: Daha Fazla açılır, Escape ile kapanır; mobil menüde her öğe var", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/");
  const bar = page.getByRole("navigation", { name: "Ana menü" });
  for (const name of ["İlanlar", "PC Sihirbazı", "Sistem Topla", "PC Takas"]) {
    const link = bar.getByRole("link", { name, exact: true });
    await expectVisible(link);
    // One line each: a wrapped menu item ("PC / Sihirbazı") means the bar is out of room.
    if ((await link.boundingBox()).height > 40) throw new Error(`menü öğesi iki satıra kaydı: ${name}`);
  }
  const more = bar.getByRole("button", { name: "Daha Fazla" });
  await more.click();
  const menu = page.locator("#daha-fazla-menu");
  for (const name of ["Bütçeye Göre", "Son Satılanlar", "Parça Talebi", "Garanti", "Hakkımızda", "İletişim"]) await expectVisible(menu.getByRole("link", { name: new RegExp(`^${name}`) }));
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/menu-desktop.png` });
  await page.keyboard.press("Escape");
  if (await menu.isVisible()) throw new Error("Daha Fazla menüsü Escape ile kapanmadı");
  await more.click();
  await menu.getByRole("link", { name: /^Garanti/ }).click();
  await page.waitForURL(/\/garanti\/$/);
  if (await menu.isVisible()) throw new Error("menü sayfa değişince açık kaldı");

  await page.setViewportSize({ width: 390, height: 844 });
  await go("/");
  await page.getByRole("button", { name: "Menüyü aç" }).click();
  const mobile = page.getByRole("navigation", { name: "Mobil menü" });
  for (const name of ["Ana Sayfa", "İlanlar", "PC Sihirbazı", "Sistem Topla", "PC Takas"]) {
    await expectVisible(mobile.getByRole("link", { name, exact: true }));
  }
  // The secondary pages live in the footer on phones; the drawer keeps only the main ones.
  if (await mobile.getByRole("link", { name: "Garanti", exact: true }).count()) throw new Error("mobil menüde ikincil sayfa var");
  const drawer = page.locator("#mobil-menu");
  await expectVisible(drawer.getByRole("link", { name: "Giriş yap", exact: true }).or(drawer.getByRole("link", { name: /^Hesabım/ })));
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/menu-mobile.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("PC Sihirbazı: menüden açılır, parça seçilir, uyumsuzluk, skor ve tahmini FPS görünür, bağlantıyla geri gelir", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/");
  await page.getByRole("navigation", { name: "Ana menü" }).getByRole("link", { name: "PC Sihirbazı", exact: true }).click();
  await page.waitForURL(/\/pc-toplama\/$/);
  await expectVisible(page.getByRole("heading", { level: 1, name: "Kendi Sistemini Topla" }));
  const pick = async (slot, search, name) => {
    await page.getByRole("button", { name: new RegExp(`^${slot} (seç|değiştir)$`) }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("searchbox").fill(search);
    await dialog.getByRole("button", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }).first().click();
    await dialog.waitFor({ state: "hidden" });
  };
  await pick("İşlemci", "5600", "AMD Ryzen 5 5600 ");
  await expectVisible(page.getByTestId("sistem-skoru"));
  await pick("Ekran Kartı", "3060 12", "GeForce RTX 3060 12GB");
  const cs2 = page.locator("[data-game=cs2]");
  await expectVisible(cs2.getByText("~220"));
  // Steam games ship their store cover (loaded from our own files); a game without one keeps the plain name card.
  const cover = cs2.locator("img");
  await cover.scrollIntoViewIfNeeded();
  // srcset picks the half-size copy (games/sm) or the full one; either way a real cover must load.
  await page.waitForFunction(
    (el) => el.complete && el.naturalWidth > 0 && /\/games\/(sm\/)?cs2\.webp$/.test(el.currentSrc),
    await cover.elementHandle(),
    { timeout: 10000 },
  );
  if (!(await cover.getAttribute("src"))?.endsWith("/games/cs2.webp")) throw new Error("CS2 kapağı yanlış dosyadan geldi");
  if (await page.locator("[data-game=fortnite] img").count()) throw new Error("Fortnite'a hazır kapak çıkmamalı");
  await page.getByRole("radio", { name: "4K" }).click();
  if (await cs2.getByText("~220").count()) throw new Error("4K seçilince FPS değişmedi");
  // A game card opens its official requirements beside the chosen parts.
  await cs2.getByRole("button", { name: /^Counter-Strike 2/ }).click();
  const reqs = page.getByRole("dialog", { name: "Counter-Strike 2" });
  await expectVisible(reqs.getByRole("img", { name: "Counter-Strike 2" }));
  await expectVisible(reqs.getByRole("columnheader", { name: "En Düşük" }));
  await expectVisible(reqs.getByRole("table").getByText(/Intel Core i5 750/));
  await expectVisible(reqs.getByRole("cell", { name: "GeForce RTX 3060 12GB" }));
  if ((await reqs.getByRole("link", { name: /Steam mağaza sayfası/ }).getAttribute("href")) !== "https://store.steampowered.com/app/730/") throw new Error("kaynak bağlantısı yanlış");
  await expectVisible(reqs.getByText(/Son kontrol: Aralık 2026/));
  await page.keyboard.press("Escape");
  await reqs.waitFor({ state: "hidden" });
  // An AM5 board under an AM4 processor: the picker hides it by default, the check flags it once chosen.
  await page.getByRole("button", { name: "Anakart seç" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox").fill("B650M-A");
  await expectVisible(dialog.getByText("Bu filtrelere uyan model yok").or(dialog.getByText(/uyumlu model yok/)));
  await dialog.getByRole("checkbox", { name: /Yalnızca seçtiklerimle uyumlu/ }).uncheck();
  await dialog.getByRole("button", { name: /^MSI PRO B650M-A WiFi/ }).click();
  await expectVisible(page.locator("[data-check=socket][data-status=problem]"));
  await expectVisible(page.getByText("1 uyumsuzluk var"));
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/sihirbaz.png`, fullPage: true });
  const url = page.url();
  await go("/");
  await page.goto(url, { waitUntil: "networkidle" });
  await expectVisible(page.locator("[data-slot=gpu]").getByText("GeForce RTX 3060 12GB"));
  await page.getByRole("button", { name: "Bu Sistemi Talep Et" }).click();
  await expectVisible(page.getByRole("dialog").getByText("Seçtiğin Parçalar"));
  await page.keyboard.press("Escape");
  // With no parts chosen the game cards still open their requirements.
  await go("/pc-toplama/");
  await page.locator("[data-game=eldenring]").getByRole("button", { name: /^Elden Ring/ }).click();
  const elden = page.getByRole("dialog", { name: "Elden Ring" });
  await expectVisible(elden.getByRole("table").getByText("NVIDIA GeForce GTX 1060 3 GB / AMD Radeon RX 580 4 GB"));
  await expectVisible(elden.getByRole("table").getByText("Intel Core i7-8700K / AMD Ryzen 5 3600X"));
  await page.keyboard.press("Escape");
  await page.locator("[data-game=lol]").getByRole("button", { name: /^League of Legends/ }).click();
  await expectVisible(page.getByRole("dialog", { name: "League of Legends" }).getByText(/güncel listeyi resmi sayfada/));
  await page.keyboard.press("Escape");
  await go("/pc-toplama/?cpu=yok-boyle-islemci&gpu=geforce-rtx-4060");
  await expectVisible(page.locator("[data-slot=gpu]").getByText("GeForce RTX 4060"));
  await expectVisible(page.locator("[data-slot=cpu]").getByText("Seçilmedi"));
});

await step("Bütçeye Göre: Daha Fazla menüsünden açılır, bütçeye uyanlar ve biraz üstündekiler, türe göre süzülür, boşsa sistem topla bütçeyle açılır", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/");
  await page.getByRole("navigation", { name: "Ana menü" }).getByRole("button", { name: "Daha Fazla" }).click();
  await page.locator("#daha-fazla-menu").getByRole("link", { name: /^Bütçeye Göre/ }).click();
  await page.waitForURL(/\/butceye-gore\/$/);
  await expectVisible(page.getByRole("heading", { level: 1, name: "Bütçene Uyan Sistemi Bul" }));
  await page.getByLabel("Bütçen (₺)").fill("30000");
  await page.getByRole("button", { name: "Sistemleri Göster" }).click();
  await page.waitForURL(/butce=30000/);
  const fits = page.locator("section[aria-labelledby=butceye-uyanlar]");
  await expectVisible(fits.getByRole("link", { name: "Ryzen 7 5800H + RTX 3060 oyun dizüstü" }));
  if (await fits.getByRole("link", { name: /iPhone/ }).count()) throw new Error("telefon bütçe sonuçlarında");
  const stretch = page.locator("section[aria-labelledby=biraz-ustunde]");
  await expectVisible(stretch.getByRole("link", { name: /Ryzen 5 5600 \+ RTX 3060 12 GB oyun sistemi/ }));
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/butceye-gore.png`, fullPage: true });
  await page.getByRole("radio", { name: "Masaüstü" }).click();
  await page.waitForURL(/tur=masaustu/);
  await expectVisible(page.getByText("Bu Bütçeye Uyan Sistem Şu An Yayında Yok"));
  await page.getByRole("link", { name: "Bu Bütçeyle Sistem Toplayalım" }).click();
  await page.waitForURL(/\/sistem-topla\/\?butce=30000/);
  const budget = await page.getByLabel("Bütçen (₺)").inputValue();
  if (budget !== "30.000") throw new Error(`sistem topla bütçesi: ${budget}`);
});

await step("Son Satılanlar: alt menüden açılır; demoda örnek satış gösterilmez", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go("/");
  const shop = page.locator("footer").getByRole("navigation", { name: "Alışveriş" });
  await shop.getByRole("button", { name: "Alışveriş" }).click();
  await shop.getByRole("link", { name: "Son Satılanlar", exact: true }).click();
  await page.waitForURL(/\/son-satilanlar\/$/);
  await expectVisible(page.getByRole("heading", { level: 1, name: "Yeni Sahiplerine Ulaşanlar" }));
  await expectVisible(page.getByText("Henüz Satış Kaydı Yok").or(page.getByText(/tarihinde satıldı/)));
  if (await page.getByRole("link", { name: "650 W 80+ Gold modüler güç kaynağı" }).count()) throw new Error("örnek satış vitrinde");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/son-satilanlar.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("PC Sihirbazı: hazır sistem tek tıkla dolar, parçalar serilere ayrılır", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/pc-toplama/");
  await expectVisible(page.getByTestId("ilerleme").getByText("0/5"));
  await page.getByRole("button", { name: /^1440p Oyun/ }).click();
  await expectVisible(page.locator("[data-slot=gpu]").getByText("GeForce RTX 4070 Super"));
  await expectVisible(page.getByTestId("ilerleme").getByText("5/5"));
  if (await page.locator("[data-check][data-status=problem]").count()) throw new Error("hazır sistemde uyumsuzluk var");
  await page.getByRole("button", { name: "Ekran Kartı değiştir" }).click();
  const dialog = page.getByRole("dialog");
  const series = dialog.getByRole("group", { name: "Seri" });
  await expectVisible(series.getByRole("button", { name: /^GeForce RTX 50 Serisi/ }));
  await series.getByRole("button", { name: /^Radeon RX 7000 Serisi/ }).click();
  await expectVisible(dialog.getByRole("region", { name: "Radeon RX 7000 Serisi" }));
  if (await dialog.getByRole("region", { name: "GeForce RTX 40 Serisi" }).count()) throw new Error("seri filtresi çalışmadı");
  await dialog.getByRole("button", { name: /^Radeon RX 7800 XT/ }).click();
  await dialog.waitFor({ state: "hidden" });
  await expectVisible(page.locator("[data-slot=gpu]").getByText("Radeon RX 7800 XT"));
  await page.getByRole("button", { name: "Baştan Başla" }).click();
  await expectVisible(page.getByRole("button", { name: /^1080p Oyun/ }));
});

await step("Sistemini Yükselt: sihirbazdan açılır, darboğaz, sıralı öneriler, oyun ve çözünürlük değişir, talep notu dolu gelir", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const old = "cpu=amd-ryzen-5-3600&board=msi-b450-tomahawk-max&ram=kingston-fury-beast-8gb-1x8gb-ddr4-3200&gpu=geforce-gtx-1060-6gb&storage=seagate-barracuda-hdd-1tb&psu=corsair-cx550";
  await go(`/pc-toplama/?${old}`);
  await page.getByRole("link", { name: /Bu Sistemi Yükselt/ }).click();
  await page.waitForURL(/\/sistemini-yukselt\/\?/);
  await expectVisible(page.locator("[data-slot=gpu]").getByText("GeForce GTX 1060 6GB"));
  await expectVisible(page.getByTestId("darbogaz").getByText(/ekran kartı sınırlıyor/));
  const rows = page.locator("tr[data-game]");
  if ((await rows.count()) !== 4) throw new Error(`varsayılan 4 oyun bekleniyordu, ${await rows.count()} var`);
  await page.getByRole("group", { name: "Oyunlar" }).getByRole("button", { name: "Elden Ring" }).click();
  await expectVisible(page.locator("tr[data-game=eldenring]"));
  await page.getByRole("radiogroup", { name: "Çözünürlük" }).getByRole("radio", { name: "1440p" }).click();
  await page.waitForURL(/cozunurluk=1440p/);
  const cards = page.locator("li[data-upgrade]");
  await expectVisible(cards.first());
  if ((await cards.first().getAttribute("data-upgrade")) !== "gpu") throw new Error("ilk öneri ekran kartı olmalı");
  const gains = await cards.getByTestId("kazanc").allTextContents();
  const numbers = gains.map((text) => Number(text.replace(/\D/g, "")));
  if (numbers.some((value, index) => index > 0 && value > numbers[index - 1])) throw new Error(`öneriler sıralı değil: ${gains}`);
  await expectVisible(page.locator("li[data-upgrade=storage]"));
  const wizard = await cards.first().getByRole("link", { name: "Sihirbazda Aç" }).getAttribute("href");
  if (!wizard?.includes("gpu=") || wizard.includes("geforce-gtx-1060-6gb")) throw new Error(`sihirbaz bağlantısı yeni kartı taşımıyor: ${wizard}`);
  await cards.first().getByRole("button", { name: "Bu Yükseltmeyi Talep Et" }).click();
  const dialog = page.getByRole("dialog", { name: "Bu Yükseltmeyi Talep Et" });
  await expectVisible(dialog);
  const note = await dialog.locator("textarea").inputValue();
  if (!note.startsWith("Sistemini Yükselt: Ekran kartı →")) throw new Error(`talep notu: ${note}`);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
});

await step("Yönetim: katalogdan hızlı ilan; başlıktan öneri, tek parça, sihirbaz bağlantısıyla hazır sistem", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/yonetim/ilan/");
  await page.getByLabel("Başlık").fill("MSI RTX 3060 Ti Gaming X");
  await expectVisible(page.getByRole("status").getByText("GeForce RTX 3060 Ti"));
  await page.getByRole("button", { name: "Bilgileri Doldur" }).click();
  const dialog = page.getByRole("dialog", { name: "Katalogdan Doldur" });
  await expectVisible(dialog.getByText("Kaynak:"));
  // A filled field is only offered, never overwritten unasked; empty ones start ticked.
  await expectVisible(dialog.getByRole("region", { name: "Dolu alanlar" }).getByText("Başlık", { exact: true }));
  if (await dialog.getByRole("region", { name: "Dolu alanlar" }).getByRole("checkbox").first().isChecked()) throw new Error("dolu başlık önceden işaretli");
  await expectVisible(dialog.getByText("Elle girmen gerekenler"));
  await dialog.getByRole("button", { name: /Alanı Doldur$/ }).click();
  await dialog.waitFor({ state: "hidden" });
  if ((await page.getByLabel("Başlık").inputValue()) !== "MSI RTX 3060 Ti Gaming X") throw new Error("başlığın üzerine yazıldı");
  if ((await page.getByLabel("Kategori").inputValue()) !== "ekran-karti") throw new Error("kategori ekran kartı olmadı");
  if ((await page.getByLabel("Bellek", { exact: true }).inputValue()) !== "8") throw new Error("video belleği dolmadı");
  if (!(await page.getByLabel("Kısa özet").inputValue()).startsWith("GeForce RTX 3060 Ti:")) throw new Error("kısa özet dolmadı");

  await page.getByRole("button", { name: "Katalogdan Doldur" }).click();
  await dialog.getByRole("button", { name: "Hazır Sistem" }).click();
  await dialog.getByLabel("Sihirbaz bağlantısından al").fill("https://kurozen.tr/pc-toplama/?cpu=amd-ryzen-5-5600&gpu=geforce-rtx-3060-12gb&ram=kingston-fury-beast-16gb-2x8gb-ddr4-3200");
  await dialog.getByRole("button", { name: "Parçaları Al" }).click();
  await expectVisible(dialog.getByRole("region", { name: "Sistemin parçaları" }).getByText("GeForce RTX 3060 12GB"));
  await dialog.getByRole("button", { name: "Önizle" }).click();
  await expectVisible(dialog.getByText("Kaynak:"));
  await dialog.getByRole("button", { name: "Hepsinin üzerine yaz" }).click();
  await dialog.getByRole("button", { name: /Alanı Doldur$/ }).click();
  await dialog.waitFor({ state: "hidden" });
  if ((await page.getByLabel("Başlık").inputValue()) !== "Ryzen 5 5600 + RTX 3060 12GB Sistem") throw new Error("sistem başlığı dolmadı");
  if ((await page.getByLabel("Kategori").inputValue()) !== "hazir-sistem") throw new Error("kategori hazır sistem olmadı");
  if (!(await page.getByLabel("Açıklama").inputValue()).includes("Tahmini oyun performansı")) throw new Error("tahmini FPS açıklamaya eklenmedi");
  // Leave the unsaved draft: accept the browser's "leave page?" question.
  const leave = (question) => question.accept();
  page.on("dialog", leave);
  await go("/");
  page.off("dialog", leave);
});

await step("Ana sayfa: arama kutusu ilanlarda arar, kısayol kartları açılır, ilan sayısı rozeti yok", async () => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/");
  const hero = page.locator("section[aria-labelledby=hero-baslik]");
  await expectVisible(hero.getByRole("searchbox", { name: "Ne arıyorsun?" }));
  if (await hero.getByText(/ilan yayında/).count()) throw new Error("ilan sayısı rozeti kaldırılmalıydı");
  await hero.getByRole("searchbox", { name: "Ne arıyorsun?" }).fill("RTX 3060");
  await hero.getByRole("button", { name: "Ara" }).click();
  await page.waitForURL(/\/ilanlar\/\?q=RTX\+3060/);
  await expectVisible(page.getByRole("link", { name: /RTX 3060/ }));
  await go("/");
  await hero.getByRole("link", { name: /^Bütçeye Göre/ }).click();
  await page.waitForURL(/\/butceye-gore\/$/);
});

await step("İlanlar: yeni kategoriler bağlantıyla süzülür; ana sayfada hızlı filtre yok", async () => {
  await go("/ilanlar/?kategori=mini-pc");
  await expectVisible(page.getByRole("heading", { level: 1 }));
  await go("/");
  if (await page.getByRole("navigation", { name: "Hızlı filtreler" }).count()) throw new Error("ana sayfada hızlı filtreler duruyor");
  if (await page.locator("section[aria-labelledby=hero-baslik]").getByText("Popüler:").count()) throw new Error("arama altındaki örnekler duruyor");
  const cats = page.getByRole("navigation", { name: "Kategoriler" });
  await cats.getByRole("link", { name: /^Parçalar/ }).click();
  await page.waitForURL(/\/ilanlar\/\?grup=parca/);
  await go("/");
  await cats.getByRole("list", { name: "Popüler kategoriler" }).getByRole("link", { name: "Ekran kartı" }).click();
  await page.waitForURL(/\/ilanlar\/\?kategori=ekran-karti/);
});

await step("Mobil menü açılır, Escape ile kapanır", async () => {
  await page.setViewportSize({ width: 375, height: 800 });
  await go("/");
  await page.getByRole("button", { name: "Menüyü aç" }).click();
  await expectVisible(page.getByRole("navigation", { name: "Mobil menü" }));
  await page.keyboard.press("Escape");
  await page.getByRole("navigation", { name: "Mobil menü" }).waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("Tüm sayfalar açılır ve tek bir h1 içerir", async () => {
  const paths = [
    "/", "/ilanlar/", "/sistemini-sat/", "/hakkimizda/", "/iletisim/", "/demo-hakkinda/", "/yasal/",
    "/yasal/kvkk-aydinlatma/", "/yasal/gizlilik/", "/yasal/cerez/", "/yasal/kullanim-kosullari/",
    "/yasal/on-bilgilendirme/", "/yasal/iade-teslimat/", "/yasal/ticari-ileti/", "/hesabim/", "/yonetim/",
    "/yonetim/teklifler/", "/yonetim/ilanlar/", "/yonetim/stok/", "/yonetim/mesajlar/", "/yonetim/kullanicilar/", "/yonetim/ilgi/", "/yonetim/talepler/", "/yonetim/sistem/", "/sistem-topla/", "/pc-toplama/", "/butceye-gore/", "/son-satilanlar/", "/favoriler/", "/parca-talebi/", "/karsilastir/", "/birlikte-al/", "/yonetim/satis/",
  ];
  for (const pathname of paths) {
    const response = await go(pathname);
    if (!response || response.status() !== 200) throw new Error(`${pathname} → ${response?.status()}`);
    const h1 = await page.locator("h1").count();
    if (h1 !== 1) throw new Error(`${pathname}: ${h1} adet h1`);
  }
  const missing = await go("/boyle-bir-sayfa-yok/");
  if (missing?.status() !== 404) throw new Error("404 sayfası dönmedi");
});

await step("Çıkış: oturum ve taslak silinir, ana sayfaya döner, bildirim görünür", async () => {
  await go("/hesabim/");
  await page.evaluate(() => localStorage.setItem("kurozen:offer-draft", JSON.stringify({ fields: { title: "taslak" }, photos: [] })));
  await page.getByRole("button", { name: /Çıkış yap/ }).click();
  await page.waitForURL(`${BASE}/`);
  await expectVisible(page.getByText(/Çıkış yapıldı/));
  const left = await page.evaluate(() => [localStorage.getItem("kurozen:session"), localStorage.getItem("kurozen:offer-draft"), sessionStorage.getItem("kurozen:otp")]);
  if (left.some((value) => value !== null && value !== "null")) throw new Error(`temizlenmeyen veri: ${left}`);
  await go("/hesabim/");
  await expectVisible(page.getByRole("main").getByRole("link", { name: /Giriş yap/ }));
  await expectVisible(page.getByRole("main").getByRole("link", { name: /Kayıt ol/ }));
});

await step("Site verilerini silme (çerez tercihleri)", async () => {
  await go("/yasal/cerez/");
  await page.getByRole("button", { name: /site verilerini sil/i }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Verileri sil" }).click();
  await page.waitForLoadState("load");
  await page.waitForTimeout(1800);
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("kurozen:")));
  if (keys.includes("kurozen:session")) throw new Error("oturum silinmedi");
});

await browser.close();

const failed = results.filter((result) => !result.ok);
const relevantErrors = consoleErrors.filter((line) => !line.includes("404") && !line.includes("boyle-bir-sayfa-yok"));
if (relevantErrors.length) {
  console.log("\nKonsol hataları:");
  relevantErrors.forEach((line) => console.log(`  ${line}`));
}
console.log(`\n${results.length - failed.length}/${results.length} adım geçti.`);
process.exit(failed.length || relevantErrors.length ? 1 : 0);
