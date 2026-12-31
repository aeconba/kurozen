/**
 * Uçtan uca test, sunucu sürümü: cPanel derlemesi + PHP API + boş bir test veritabanı.
 *
 *   npm run build:cpanel
 *   cp server/api/config.php out/api/config.php      (test veritabanına bakan yerel config)
 *   php -S 127.0.0.1:8090 -t out
 *   (config.php'de 'mail' => ['transport' => 'smtp', 'host' => '127.0.0.1', 'port' => 2525, 'secure' => 'none',
 *    'user' => 'test', 'password' => 'test', 'from' => 'bildirim@kurozen.tr']: e-postalar, kayıt ve giriş kodları
 *    dahil, sahte SMTP'ye gider; hesap sistemi e-posta ayarlıyken açılır)
 *   DB_PASS=... E2E_BASE_URL=http://127.0.0.1:8090 node scripts/server-e2e.mjs
 *
 * Kurulum yapar ve hesap açar: yalnızca boş bir test veritabanında çalıştır, canlı siteye karşı asla.
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { decodeParts, decodeSubject, startFakeSmtp } from "./fake-smtp.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.E2E_BASE_URL ?? "http://127.0.0.1:8090";
const DB_PASS = process.env.DB_PASS;
if (!DB_PASS) {
  console.error("DB_PASS ortam değişkeni gerekli.");
  process.exit(1);
}
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const photo = path.join(root, "public", "icon-512.png");
const SHOTS = process.env.E2E_SHOTS;

// The site's Content-Security-Policy from public/.htaccess (php -S ignores .htaccess), applied to every page so a
// blocked script, style or image fails the run. upgrade-insecure-requests is left out: the test server is plain http.
const csp = readFileSync(path.join(root, "public", ".htaccess"), "utf8")
  .match(/Content-Security-Policy "([^"]+)"/)[1]
  .replace(/;\s*upgrade-insecure-requests/, "");

const results = [];
const consoleErrors = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (error) {
    results.push({ name, ok: false });
    const where = String(error.stack ?? "").split("\n").find((line) => line.includes("server-e2e.mjs:"))?.trim() ?? "";
    console.log(`✗ ${name}\n    ${String(error.message ?? error).split("\n").slice(0, 4).join("\n    ")}\n    ${where}`);
  }
};
const visible = (locator, timeout = 8000) => locator.first().waitFor({ state: "visible", timeout });

const smtp = await startFakeSmtp(2525);
const browser = await chromium.launch();
const open = async (viewport = { width: 1280, height: 900 }) => {
  const context = await browser.newContext({ viewport, colorScheme: "light" });
  await context.addInitScript(() => localStorage.setItem("kurozen:storage-notice", "true"));
  await context.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": csp } });
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => consoleErrors.push(`${page.url()} → ${error.message}`));
  page.on("console", (message) => {
    // 401/404 answers are expected in some steps (signed-out checks, removed records), 410 for a used e-mail link.
    const expected = /status of 40[134]/.test(message.text()) || (/status of 410/.test(message.text()) && page.url().includes("/e-posta/"));
    if (message.type() === "error" && !expected) consoleErrors.push(`${page.url()} → ${message.text()}`);
  });
  const go = (pathname) => page.goto(`${BASE}${pathname}`, { waitUntil: "networkidle" });
  return { context, page, go };
};

/** With E2E_SHOTS: a phone shot, then the same page at desktop width. */
const shotBoth = async (page, name, locator) => {
  if (!SHOTS) return;
  await page.waitForSelector("#kz-splash[data-state=hidden]", { state: "attached", timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(400);
  const size = page.viewportSize();
  const target = locator ?? page;
  await target.screenshot({ path: `${SHOTS}/${name}-telefon.png`, ...(locator ? {} : { fullPage: true }) });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(300);
  await target.screenshot({ path: `${SHOTS}/${name}-masaustu.png`, ...(locator ? {} : { fullPage: true }) });
  await page.setViewportSize(size);
};

/** Waits for admin changes to reach the server (the header shows "Kaydediliyor…" meanwhile). */
const saved = async (page) => {
  await page.waitForTimeout(150);
  await page.getByText("Kaydediliyor…").waitFor({ state: "detached", timeout: 10000 }).catch(() => undefined);
  if (await page.getByText("Kaydedilemedi").count()) throw new Error("kaydedilemedi");
};

// Only shown images count: the theme-paired logo keeps its hidden twin lazy and never downloads it.
/** Every shown image in scope has loaded, within about 5 seconds (a cover can still be on its way when the card shows). */
const imagesLoaded = async (page, scope) => {
  const check = () =>
    page
      .locator(scope)
      .locator("img")
      .evaluateAll((images) => {
        // Chromium keeps boxes for the content of a closed <details>, but lazy images there never load: not shown.
        const shown = images.filter((img) => img.getClientRects().length > 0 && !img.closest("details:not([open])"));
        return shown.length > 0 && shown.every((img) => img.complete && img.naturalWidth > 0);
      });
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await check()) return true;
    await page.waitForTimeout(250);
  }
  return false;
};

const adminLogin = async ({ page, go }, username, temporary, final) => {
  await go("/yonetim/");
  await page.getByLabel("Kullanıcı adı").fill(username);
  await page.getByLabel("Şifre", { exact: true }).fill(temporary);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await visible(page.getByRole("heading", { name: "Kendi şifreni belirle" }));
  await page.getByLabel("Geçici şifre").fill(temporary);
  await page.getByLabel("Yeni şifre", { exact: true }).fill(final);
  await page.getByLabel("Yeni şifre (tekrar)").fill(final);
  await page.getByRole("button", { name: "Şifremi kaydet" }).click();
  await visible(page.getByRole("heading", { name: "Genel bakış" }));
};

const LISTING = "Sunucu Testi RTX 4060";
const TITLE = "Sunucu Testi Oyun Sistemi";
const SELLER_EMAIL = "satici@ornek.com";
let offerId = "";

/** The newest account code mailed to `email` after `after` messages had arrived (sent to the fake SMTP). */
const mailedCode = async (page, email, after) => {
  for (let i = 0; i < 40; i++) {
    const mail = smtp.messages.slice(after).filter((m) => m.to.includes(email)).at(-1);
    const code = mail ? decodeParts(mail.data).text.match(/Kodun: (\d{6})/)?.[1] : null;
    if (code) return code;
    await page.waitForTimeout(250);
  }
  throw new Error(`${email} adresine kod gelmedi`);
};

/** Sign in with the e-mail code (the account already exists). */
const accountLogin = async ({ page, go }, email) => {
  await go("/giris/");
  const before = smtp.messages.length;
  await page.getByLabel("E-posta adresin").fill(email);
  await page.getByRole("button", { name: "Giriş kodu gönder" }).click();
  await page.getByLabel("Doğrulama kodu").fill(await mailedCode(page, email, before));
  await page.getByRole("button", { name: "Doğrula ve giriş yap" }).click();
  await page.waitForURL(/\/hesabim\//);
};
let offerNumber = "";
let listingId = "";

await step("Kurulum: iki yönetici hesabı açılır", async () => {
  const body = new URLSearchParams({
    db_pass: DB_PASS,
    u1: "alierenconba", n1: "Ali Eren", p1: "Gecici-Sifre-1", r1: "Gecici-Sifre-1",
    u2: "atakananilates", n2: "Atakan", p2: "Gecici-Sifre-2", r2: "Gecici-Sifre-2",
  });
  const html = await fetch(`${BASE}/api/setup.php`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body }).then((r) => r.text());
  if (!html.includes("Hesaplar oluşturuldu")) throw new Error("kurulum başarısız (veritabanı boş mu?)");
});

const admin = await open();
const visitor = await open();
const seller = await open({ width: 390, height: 844 });

await step("Sunucu sürümünde demo şeridi ve örnek ilan yok", async () => {
  await visitor.go("/");
  if (await visitor.page.getByText("Demo sürüm.").count()) throw new Error("demo şeridi görünüyor");
  await visitor.go("/ilanlar/");
  await visible(visitor.page.getByText("0 ilan", { exact: true }));
});

await step("Yönetici girer, ilk girişte şifresini belirler", async () => {
  await adminLogin(admin, "alierenconba", "Gecici-Sifre-1", "Ali-Kalici-Sifre-1");
  if (await admin.page.getByRole("button", { name: "Demo yönetici olarak devam et" }).count()) throw new Error("demo girişi görünüyor");
});

await step("Yönetici fotoğraflı ilan yayınlar (fotoğraf sunucuya yüklenir)", async () => {
  const { page, go } = admin;
  await go("/yonetim/ilan/");
  await page.getByLabel("Başlık").fill(LISTING);
  await page.getByLabel("Fiyat (₺)").fill("11.500");
  await page.getByLabel("Kısa özet").fill("Garantisi devam ediyor.");
  await page.getByLabel("1. özellik adı").fill("Bellek");
  await page.getByLabel("1. özellik değeri").fill("8 GB GDDR6");
  await page.locator('input[type="file"]').setInputFiles(photo);
  await visible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  await page.getByRole("radio", { name: "Yayında", exact: true }).check();
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await page.waitForURL(/\/yonetim\/ilan\/\?id=/);
  await saved(page);
  const src = await page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img").first().getAttribute("src");
  if (!src?.includes("r=photos%2Fget") && !src?.includes("r=photos/get")) throw new Error(`fotoğraf sunucudan gelmiyor: ${src}`);
  listingId = new URL(page.url()).searchParams.get("id");
});

await step("Arama: kategori sayfası ilanı gösterir; takas sayfası, kurumsal yapısal veri; demo sayfası canlıda yok", async () => {
  const { page, go } = visitor;
  const category = await page.evaluate((id) =>
    fetch("/api/?r=data/public").then((r) => r.json()).then((data) => data.listings.find((item) => item.id === id).category), listingId);
  await go(`/ikinci-el/${category}/`);
  await visible(page.getByRole("heading", { level: 1, name: /^İkinci El .+, Antalya$/ }));
  await visible(page.getByText(LISTING));
  if (!/· Kurozen Gear$/.test(await page.title())) throw new Error(`başlık: ${await page.title()}`);
  const crumbs = await page.locator('script[type="application/ld+json"]').allTextContents();
  if (!crumbs.some((text) => text.includes('"BreadcrumbList"'))) throw new Error("kategori sayfasında içerik yolu verisi yok");
  await shotBoth(page, "ikinci-el-kategori");
  await go("/takas/");
  await visible(page.getByRole("heading", { level: 1, name: "Bilgisayar ve parça takası" }));
  await go("/");
  const home = (await page.locator('script[type="application/ld+json"]').allTextContents()).join("");
  if (!home.includes('"Organization"') || !home.includes("instagram.com/kurozen.gear")) throw new Error("ana sayfada kurum verisi yok");
  // php -S answers missing folders with the home page, so the package itself is checked (Apache answers 404).
  if (existsSync(path.join(root, "out", "demo-hakkinda"))) throw new Error("demo sayfası canlı pakette duruyor");
});

await step("Yönetici kontrol raporu yazar (şablon + özel madde + test ekranı), garanti 1 ay, seri no gizli kaydedilir", async () => {
  const { page } = admin;
  const report = page.locator("section", { has: page.getByRole("heading", { name: "Kontrol raporu" }) });
  await report.getByRole("button", { name: "Kontrol raporu ekle" }).click();
  if ((await report.getByLabel("Kontrol eden").inputValue()) !== "Ali Eren") throw new Error("kontrol eden yöneticinin adıyla dolmadı");
  await report.getByRole("button", { name: "Ekran kartı stres testi" }).click();
  await report.getByLabel("Ekran kartı stres testi: ölçülen değer").fill("En yüksek 71 °C");
  await report.getByLabel("Özel madde").fill("4K video oynatma");
  await report.getByRole("button", { name: "Ekle", exact: true }).click();
  await report.locator('[data-inspection-item="4k-video-oynatma"]').getByText("Not var").click();
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await visible(page.getByText(/Not var ya da Sorunlu işaretli maddelere ne olduğunu yaz/));
  await report.getByLabel("4K video oynatma: not").fill("Hafif fan sesi var");
  await report.locator('input[type="file"]').setInputFiles(photo);
  await visible(report.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  if (!(await page.getByRole("radio", { name: "1 ay garanti" }).isChecked())) throw new Error("garanti varsayılan 1 ay değil");
  await shotBoth(page, "panel-kontrol-raporu", report);
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await saved(page);
  const device = page.locator("section", { has: page.getByRole("heading", { name: "Cihaz bilgisi (gizli)" }) });
  await device.getByLabel("Seri numarası").fill("GPU-TEST-98765");
  await device.getByRole("button", { name: "Cihaz bilgisini kaydet" }).click();
  await visible(page.getByText("Cihaz bilgisi kaydedildi"));
  const data = await fetch(`${BASE}/api/?r=data/public`).then((r) => r.json());
  const listing = data.listings.find((item) => item.id === listingId);
  if (listing?.inspection?.items?.length !== 2 || listing.kzWarrantyDays !== 30) throw new Error(`rapor kaydedilmedi: ${JSON.stringify(listing?.inspection)}`);
  if (listing.inspection.photos[0]?.kind !== "server") throw new Error("test ekranı sunucuya yüklenmedi");
  if (JSON.stringify(data).includes("98765")) throw new Error("seri numarası herkese açık veride");
});

/** Link preview as a crawler sees it (.htaccess sends /ilan/?id= to api/share.php; php -S ignores .htaccess). */
const sharePage = (id) => fetch(`${BASE}/api/share.php?id=${encodeURIComponent(id)}`).then((r) => r.text());
const metaContent = (html, key) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];

await step("Paylaşım önizlemesi: ilan bağlantısında başlık, fiyat ve banner görseli", async () => {
  const html = await sharePage(listingId);
  const title = metaContent(html, "og:title");
  if (!title?.includes(LISTING) || !title.includes("₺11.500")) throw new Error(`og:title: ${title}`);
  const image = metaContent(html, "og:image")?.replaceAll("&amp;", "&");
  if (!image?.startsWith("https://kurozen.tr/api/?r=share/image&id=")) throw new Error(`og:image: ${image}`);
  if ((html.match(/<title>/g) ?? []).length !== 1 || (html.match(/property="og:image"/g) ?? []).length !== 1) throw new Error("etiketler tekrarlanıyor");
  if (!html.includes('"@type":"Product"')) throw new Error("ürün bilgisi yok");
  const response = await fetch(image.replace("https://kurozen.tr", BASE));
  const bytes = (await response.arrayBuffer()).byteLength;
  if (response.headers.get("content-type") !== "image/jpeg" || bytes < 20000 || bytes > 600000) throw new Error(`görsel: ${response.headers.get("content-type")} ${bytes} B`);
  if (SHOTS) await import("node:fs").then((fs) => fetch(image.replace("https://kurozen.tr", BASE)).then((r) => r.arrayBuffer()).then((b) => fs.writeFileSync(`${SHOTS}/paylasim.jpg`, Buffer.from(b))));
  const sitemap = await fetch(`${BASE}/api/share.php?page=sitemap`).then((r) => r.text());
  if (!sitemap.includes(`/ilan/?id=${listingId}`) || !sitemap.includes("<loc>https://kurozen.tr/</loc>")) throw new Error("site haritasında ilan yok");
  const unknown = await sharePage("yok_boyle_bir_ilan");
  if (!unknown.includes("og-image.png") || unknown.includes(LISTING)) throw new Error("bilinmeyen ilan genel önizlemeyi göstermeli");
});

await step("Başka bir tarayıcıdaki ziyaretçi ilanı ve fotoğrafını görür; ilgi ve favori için giriş istenir", async () => {
  const { page, go } = visitor;
  await go("/ilanlar/");
  await visible(page.getByText("1 ilan", { exact: true }));
  await page.getByRole("link", { name: new RegExp(LISTING) }).first().click();
  await page.waitForURL(/\/ilan\/\?id=/);
  await visible(page.getByRole("heading", { name: LISTING }));
  await page.waitForLoadState("networkidle");
  if (!(await imagesLoaded(page, "main"))) throw new Error("ilan fotoğrafı yüklenmedi");
  await visible(page.getByRole("link", { name: /1 ay Kurozen garantisi/ }));
  const report = page.locator("details[data-fold='kontrol-raporu']");
  await report.locator("summary").click();
  await visible(report.locator("li", { hasText: "Ekran kartı stres testi" }).getByText("En yüksek 71 °C"));
  await visible(report.locator("li", { hasText: "4K video oynatma" }).getByText("Hafif fan sesi var"));
  // The test screens load lazily: brought into view first, then given a moment to arrive.
  await report.locator("img").first().scrollIntoViewIfNeeded();
  await page
    .waitForFunction(() => [...document.querySelectorAll("details[data-fold='kontrol-raporu'] img")].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 8000 })
    .catch(() => undefined);
  if (!(await imagesLoaded(page, "details[data-fold='kontrol-raporu']"))) throw new Error("test ekranı yüklenmedi");
  const passport = page.locator("details[data-fold='cihaz-gecmisi']");
  await passport.locator("summary").click();
  await visible(passport.getByText("8765"));
  await visible(passport.getByText("Kurozen kontrolünden geçti"));
  await visible(passport.getByText("İlana çıktı"));
  if ((await passport.innerText()).includes("GPU-TEST")) throw new Error("seri numarasının tamamı görünüyor");
  await shotBoth(page, "ilan-kontrol-raporu", report);
  await page.getByRole("link", { name: "Raporu yazdır" }).click();
  await page.waitForURL(/\/ilan\/rapor\/\?id=/);
  await visible(page.getByRole("img", { name: "İlan sayfasının QR kodu" }));
  await visible(page.getByText("8765"));
  await shotBoth(page, "rapor-sayfasi");
  await page.goBack();
  await page.waitForURL(/\/ilan\/\?id=/);
  // Interest and favourites are for members: signed out, both ask for sign-in and come back to the listing after.
  await page.getByRole("button", { name: "İlgileniyorum" }).click();
  const dialog = page.getByRole("dialog");
  await visible(dialog.getByText("İlgini bildirmek için giriş yap."));
  if (await dialog.getByLabel("Adın").count()) throw new Error("girişsiz ziyaretçiye ilgi formu açıldı");
  const back = decodeURIComponent((await dialog.getByRole("link", { name: "Giriş yap" }).getAttribute("href"))?.split("sonra=")[1] ?? "");
  if (!back.startsWith("/ilan/?id=")) throw new Error(`girişten sonra ilana dönülmüyor: ${back}`);
  await shotBoth(page, "ilgi-giris-iste", dialog);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Favorilere ekle", exact: true }).click();
  const favorite = page.getByRole("dialog", { name: "Favorilere Ekle" });
  await visible(favorite.getByRole("link", { name: "Kayıt ol" }));
  await page.keyboard.press("Escape");
  await visible(page.getByRole("button", { name: "Favorilere ekle", exact: true }));
});

await step("Satıcı: kayıt sayfasında ad, e-posta, telefonla hesap açar; kod e-postayla gelir", async () => {
  const { page, go } = seller;
  await go("/giris/");
  if (await page.getByText(/Demo/).count()) throw new Error("demo metni görünüyor");
  if (await page.getByLabel("Cep telefonu numaran").count()) throw new Error("giriş sayfası telefon istiyor");
  await page.getByLabel("E-posta adresin").fill(SELLER_EMAIL);
  const missingBefore = smtp.messages.length;
  await page.getByRole("button", { name: "Giriş kodu gönder" }).click();
  await visible(page.getByLabel("Doğrulama kodu"));
  for (let i = 0; i < 40 && !smtp.messages.slice(missingBefore).some((m) => m.to.includes(SELLER_EMAIL)); i++) await page.waitForTimeout(250);
  const missing = smtp.messages.slice(missingBefore).find((m) => m.to.includes(SELLER_EMAIL));
  if (!missing || !decodeParts(missing.data).text.includes("/kayit/")) throw new Error("kayıtsız adrese 'hesap bulunamadı' e-postası gitmedi");

  await go("/kayit/");
  await visible(page.getByText(/kod, reklam ya da kampanya mesajı gönderilmez/));
  await page.getByLabel("Ad soyad").fill("Satıcı Kişi");
  await page.getByLabel("E-posta adresin").fill(SELLER_EMAIL);
  await page.getByLabel("Cep telefonu numaran").fill("0532 111 22 33");
  await page.getByRole("checkbox", { name: /Kullanım koşullarını/ }).check();
  await shotBoth(page, "kayit", page.locator("form"));
  const before = smtp.messages.length;
  await page.getByRole("button", { name: "Doğrulama kodu gönder" }).click();
  await page.getByLabel("Doğrulama kodu").fill(await mailedCode(page, SELLER_EMAIL, before));
  await page.getByRole("button", { name: "Doğrula ve hesabı aç" }).click();
  await page.waitForURL(/\/hesabim\//);
  await visible(page.getByText(SELLER_EMAIL));
  if (await page.getByText(/Doğrulama bağlantısı gönder|Kayıtlarıma bağla/).count()) throw new Error("Hesabım'da e-posta doğrulama bölümü duruyor");
  await shotBoth(page, "hesabim-profil", page.locator("#profil"));
});

await step("Satıcı fotoğraflı teklif gönderir, hesabıyla takip eder", async () => {
  const { page, go } = seller;
  await go("/teklif-olustur/");
  await page.getByLabel("Sistem adı veya kısa başlık").fill(TITLE);
  await page.getByLabel("İşlemci").fill("Ryzen 5 7600");
  await page.getByLabel("Ekran kartı").fill("RX 7600");
  await page.getByLabel("RAM", { exact: true }).fill("32 GB DDR5");
  await page.getByLabel("Depolama").fill("1 TB NVMe");
  await page.getByLabel("Kullanım durumu").fill("Altı ay, oyun.");
  await page.getByLabel("Beklediğin fiyat").fill("30000");
  await page.locator('input[type="file"]').setInputFiles(photo);
  await visible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  await page.getByRole("button", { name: "Özeti gör" }).click();
  await page.getByRole("button", { name: "Teklifi gönder" }).click();
  const number = page.getByText(/KZ-\d{4}-0001/);
  await visible(number, 15000);
  offerNumber = (await number.first().textContent()).match(/KZ-\d{4}-\d{4}/)[0];
  await visible(page.getByText(`Teklifini istediğin cihazdan ${SELLER_EMAIL} adresiyle giriş yaparak görebilirsin.`));
  const href = await page.getByRole("link", { name: "Teklifi görüntüle" }).getAttribute("href");
  offerId = new URL(href, BASE).searchParams.get("id");
  if (!/^teklif_[0-9a-f]+$/.test(offerId ?? "")) throw new Error(`teklif no: ${href}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/teklif-gonderildi.png`, fullPage: true });
});

await step("Yönetici teklifi görür ve satıcıdan bilgi ister", async () => {
  const { page, go } = admin;
  await go("/yonetim/teklifler/");
  await page.getByPlaceholder("No, başlık, bileşen ya da telefon ara").fill(offerNumber);
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  await page.waitForURL(/\/yonetim\/teklif\/\?id=/);
  await page.waitForLoadState("networkidle");
  if (!(await imagesLoaded(page, "main"))) throw new Error("yönetici özel fotoğrafı göremiyor");
  await page.locator("label", { hasText: "Bilgi iste" }).click();
  await page.getByLabel("Satıcıya mesaj").fill("Kasanın içinden bir fotoğraf ekler misin?");
  await page.getByLabel(/^Dahili not \(isteğe/).fill("Gizli: fiyat pazarlık payı var.");
  await page.getByRole("button", { name: "Durumu güncelle" }).click();
  await visible(page.getByText("Bilgi bekleniyor"));
  await saved(page);
});

await step("Satıcı isteği görür (dahili not yok), fotoğrafla yanıtlar", async () => {
  const { page, go } = seller;
  await go("/hesabim/");
  await page.getByRole("link", { name: new RegExp(TITLE) }).first().click();
  await visible(page.getByText("Kasanın içinden bir fotoğraf ekler misin?"));
  if (await page.getByText("Gizli: fiyat pazarlık payı var.").count()) throw new Error("dahili not satıcıya görünüyor");
  await page.getByLabel("Mesajın").fill("Ekledim.");
  await page.locator('input[type="file"]').setInputFiles(photo);
  await visible(page.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  await page.getByRole("button", { name: "Yanıtı gönder" }).click();
  await visible(page.getByText("İnceleniyor"), 15000);
});

await step("Başka bir cihazda aynı hesapla girince teklif ve fotoğrafları açılır", async () => {
  const other = await open();
  await accountLogin(other, SELLER_EMAIL);
  await other.go(`/hesabim/teklif/?id=${offerId}`);
  await visible(other.page.getByRole("heading", { name: TITLE }));
  await other.page.waitForLoadState("networkidle");
  if (!(await imagesLoaded(other.page, "main"))) throw new Error("özel fotoğraflar hesapla yüklenmedi");
  await other.context.close();
});

await step("Hesapsız tarayıcıda teklif açılmaz", async () => {
  const stranger = await open();
  await stranger.go(`/hesabim/teklif/?id=${offerId}`);
  await visible(stranger.page.getByText("Teklifini görmek için giriş yap"));
  await stranger.context.close();
});

await step("İkinci yönetici aynı verileri görür (veriler sunucuda)", async () => {
  const second = await open();
  await adminLogin(second, "atakananilates", "Gecici-Sifre-2", "Atakan-Kalici-Sifre-1");
  await second.go("/yonetim/teklifler/");
  await visible(second.page.getByRole("link", { name: new RegExp(TITLE) }));
  await second.go("/yonetim/ilanlar/");
  await visible(second.page.locator("[data-listing]", { hasText: LISTING }).filter({ visible: true }));
  await second.context.close();
});

await step("Satıcı parça talebi bırakır ve geri çeker", async () => {
  const { page, go } = seller;
  await go("/parca-talebi/");
  await page.getByLabel("Ne arıyorsun?").fill("RTX 3080 10 GB");
  if ((await page.getByLabel("Adın").inputValue()) !== "Satıcı Kişi") throw new Error("ad hesaptan dolmadı");
  if ((await page.getByLabel("Cep telefonu").inputValue()) !== "0532 111 22 33") throw new Error("telefon hesaptan dolmadı");
  await page.getByRole("checkbox", { name: /KVKK aydınlatma metnini/ }).check();
  await page.getByRole("button", { name: "Talebi gönder" }).click();
  await visible(page.getByText("Talebin alındı"));
  await go("/yonetim/talepler/").catch(() => undefined);
  await admin.go("/yonetim/talepler/");
  await visible(admin.page.getByText("RTX 3080 10 GB"));
  await go("/hesabim/");
  await page.getByRole("button", { name: "Geri çek" }).first().click();
  await page.getByRole("button", { name: "Talebi geri çek" }).click();
  await visible(page.getByText("Parça talebin yok"));
  await admin.page.waitForTimeout(11000);
  await admin.go("/yonetim/talepler/");
  await admin.page.getByText("RTX 3080 10 GB").waitFor({ state: "detached", timeout: 8000 });
});

await step("Satıcı çıkış yapınca teklif bu tarayıcıda açılmaz, yeniden girince açılır", async () => {
  const { page, go } = seller;
  await go("/hesabim/");
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await page.waitForURL(`${BASE}/`);
  if (await page.evaluate(() => localStorage.getItem("kurozen:session"))) throw new Error("oturum tarayıcıda kaldı");
  await go(`/hesabim/teklif/?id=${offerId}`);
  await visible(page.getByText("Teklifini görmek için giriş yap"));
  await accountLogin(seller, SELLER_EMAIL);
  await go(`/hesabim/teklif/?id=${offerId}`);
  await visible(page.getByRole("heading", { name: TITLE }));
  await visible(page.getByRole("region", { name: "Teklifin hangi adımda" }).getByText("Gönderildi"));
});

await step("Ayarlar: iletişim kaydedilir, olay anahtarı değiştirilir", async () => {
  const { page, go } = admin;
  await go("/yonetim/ayarlar/");
  await page.getByLabel("WhatsApp numarası").fill("905321234567");
  await page.getByRole("button", { name: "İletişimi kaydet" }).click();
  await visible(page.getByText("İletişim bilgileri kaydedildi"));
  await page.getByRole("checkbox", { name: "Teklif alındı: e-posta" }).click();
  await page.getByRole("button", { name: "Bildirimleri kaydet" }).click();
  await visible(page.getByText("Bildirim ayarları kaydedildi"));
  await page.reload({ waitUntil: "networkidle" });
  if (await page.getByRole("checkbox", { name: "Teklif alındı: e-posta" }).isChecked()) throw new Error("olay ayarı kaydedilmedi");
  if ((await page.getByLabel("WhatsApp numarası").inputValue()) !== "905321234567") throw new Error("WhatsApp kaydedilmedi");
});

await step("Ziyaretçi WhatsApp'ı iletişimde, Google'ı footer'da görür", async () => {
  const { page, go } = admin;
  await go("/yonetim/ayarlar/");
  await page.getByLabel("Google değerlendirme bağlantısı").fill("https://g.page/r/kurozen-test/review");
  await page.getByRole("button", { name: "İletişimi kaydet" }).click();
  await visible(page.getByText("İletişim bilgileri kaydedildi"));
  await visitor.go("/iletisim/");
  await visible(visitor.page.locator('a[href^="https://wa.me/905321234567"]'));
  const review = visitor.page.getByRole("contentinfo").getByRole("link", { name: /Google[’']da değerlendir/ });
  await visible(review);
  if ((await review.getAttribute("href")) !== "https://g.page/r/kurozen-test/review") throw new Error("Google bağlantısı yanlış");
  if (!(await review.getAttribute("rel"))?.includes("noopener")) throw new Error("dış bağlantı rel eksik");
});

await step("Müşteri e-postası açılınca talep bildirimi hesabın adresine gider", async () => {
  await admin.page.getByRole("switch", { name: "Müşterilere e-posta gönder" }).click();
  await admin.page.getByRole("dialog").getByRole("button", { name: "Aç" }).click();
  await visible(admin.page.getByText(/Açık\. Müşteri hesaplarına/));

  const { page, go } = seller;
  await go("/parca-talebi/");
  await page.getByLabel("Ne arıyorsun?").fill("RTX 4070 Super");
  await visible(page.getByText(`Gelişmeleri ${SELLER_EMAIL} adresine e-postayla bildireceğiz.`, { exact: false }));
  if (await page.getByLabel("E-posta adresin").count()) throw new Error("talep formunda ayrı e-posta alanı var");
  await page.getByRole("checkbox", { name: /KVKK aydınlatma metnini/ }).check();
  await shotBoth(page, "talep-hesap", page.locator("form"));
  await page.getByRole("button", { name: "Talebi gönder" }).click();
  await visible(page.getByText("Gelişmeleri hesabındaki e-posta adresine de bildireceğiz."));
  await visible(page.getByText("0532 111 22 33 numarasından sana ulaşacağız.", { exact: false }));
});

await step("Hesabım: e-posta bildirimleri kapatılıp açılır, ayar sunucuda kalır", async () => {
  const { page, go } = seller;
  await go("/hesabim/");
  const panel = page.getByRole("region", { name: "E-posta bildirimleri" });
  const box = panel.getByRole("checkbox");
  await visible(box);
  if (!(await box.isChecked())) throw new Error("bildirimler varsayılan olarak açık değil");
  await box.click();
  await visible(page.getByText("E-posta bildirimleri kapatıldı"));
  await page.reload({ waitUntil: "networkidle" });
  if (await page.getByRole("region", { name: "E-posta bildirimleri" }).getByRole("checkbox").isChecked()) throw new Error("kapatma kaydedilmedi");
  await page.getByRole("region", { name: "E-posta bildirimleri" }).getByRole("checkbox").click();
  await visible(page.getByText("E-posta bildirimleri açıldı"));
});

await step("Fiyat alarmı: girişliyken tek dokunuşla kurulur, Hesabım'da görünür, kaldırılır", async () => {
  const { page, go } = seller;
  await go(`/ilan/?id=${listingId}`);
  await visible(page.getByRole("heading", { name: LISTING }));
  await shotBoth(page, "fiyat-alarmi-dugme", page.getByRole("heading", { name: LISTING }).locator(".."));
  await page.getByRole("button", { name: "Fiyat düşerse haber ver" }).click();
  await visible(page.getByText(`Fiyat düşerse ${SELLER_EMAIL} adresine e-posta göndereceğiz`));
  await visible(page.getByText("Fiyat alarmı kurulu"));
  await shotBoth(page, "fiyat-alarmi-kurulu", page.getByRole("heading", { name: LISTING }).locator(".."));

  const outsider = await open();
  await outsider.go(`/ilan/?id=${listingId}`);
  await visible(outsider.page.getByRole("link", { name: "Fiyat alarmı için giriş yap" }));
  await outsider.context.close();

  await go("/hesabim/");
  const section = page.getByRole("region", { name: "Fiyat alarmlarım" });
  await visible(section.getByRole("link", { name: LISTING }));
  await shotBoth(page, "hesabim-alarmlar", section);
  await section.getByRole("button", { name: `Alarmı kaldır: ${LISTING}` }).click();
  await section.waitFor({ state: "detached", timeout: 8000 });
  await go(`/ilan/?id=${listingId}`);
  await visible(page.getByRole("button", { name: "Fiyat düşerse haber ver" }));
});

await step("Görme zamanı: ziyaretçi seçer, yönetici onaylar, Hesabım'da görünür", async () => {
  const PLACE = "Test buluşma noktası";
  await admin.go("/yonetim/ayarlar/");
  const meetingPanel = admin.page.locator("section", { has: admin.page.getByRole("heading", { name: "Buluşma", exact: true }) });
  for (const day of ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]) {
    await meetingPanel.getByRole("checkbox", { name: day, exact: true }).check({ force: true });
  }
  await meetingPanel.getByRole("checkbox", { name: "Akşam", exact: true }).check({ force: true });
  await meetingPanel.getByLabel("Buluşma yeri").fill(PLACE);
  await shotBoth(admin.page, "ayarlar-bulusma", meetingPanel);
  await meetingPanel.getByRole("button", { name: "Buluşmayı kaydet" }).click();
  await visible(admin.page.getByText("Buluşma ayarı kaydedildi"));

  const { page, go } = seller;
  await go(`/ilan/?id=${listingId}`);
  await visible(page.getByRole("heading", { name: LISTING }));
  await page.getByRole("button", { name: "İlgileniyorum" }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog");
  if ((await dialog.getByLabel("Cep telefonu").inputValue()) !== "0532 111 22 33") throw new Error("ilgi formunda hesaptaki numara dolu gelmedi");
  if (!(await dialog.getByLabel("Cep telefonu").isEditable())) throw new Error("ilgi formundaki numara değiştirilemiyor");
  if ((await dialog.getByLabel("Adın").inputValue()) !== "Satıcı Kişi") throw new Error("ilgi formunda hesaptaki ad dolu gelmedi");
  const wants = dialog.getByRole("checkbox", { name: /Görmeye gelmek istiyorum/ });
  if (await wants.isChecked()) throw new Error("görmeye gelme kutusu önceden işaretli");
  await wants.check();
  const firstSlot = dialog.getByRole("checkbox", { name: / · Akşam$/ }).first();
  const slotLabel = await firstSlot.getAttribute("aria-label");
  await firstSlot.check();
  await visible(dialog.getByText(`Buluşma yeri: ${PLACE}`));
  await shotBoth(page, "ilgi-gorme-zamani", dialog);
  await dialog.getByRole("checkbox", { name: /aydınlatma metnini/ }).check();
  await dialog.getByRole("button", { name: "İlgimi bildir" }).click();
  await visible(dialog.getByText("Görme zamanını onaylayınca haber vereceğiz."));
  await dialog.getByRole("button", { name: "Tamam" }).click();

  await go("/hesabim/");
  const section = page.locator("#ilgilerim");
  await visible(section.getByRole("link", { name: LISTING }));
  await visible(section.getByText("Zaman bekleniyor"));

  await admin.go("/yonetim/ilgi/");
  const card = admin.page.locator("article", { hasText: "Satıcı Kişi" });
  await visible(card.getByText(slotLabel));
  await shotBoth(admin.page, "yonetim-gorme-zamani", card);
  await card.getByRole("button", { name: `Onayla: ${slotLabel}` }).click();
  await saved(admin.page);
  await visible(card.getByText(`Onaylandı: ${slotLabel}`));

  await go("/hesabim/");
  await visible(section.getByText(`Onaylandı: ${slotLabel}`));
  await visible(section.getByText(`Buluşma yeri: ${PLACE}`));
  if (await page.getByRole("navigation", { name: "Hesap bölümleri" }).getByRole("link", { name: "İlgilendiğim ilanlar" }).count() !== 1) {
    throw new Error("bölüm menüsünde İlgilendiğim ilanlar yok");
  }
  await shotBoth(page, "hesabim-ilgilerim", section);

  // "Görmeye Gel" on the listing page: the same form, with the viewing times asked for from the start.
  await go(`/ilan/?id=${listingId}`);
  await page.getByRole("button", { name: "Görmeye Gel" }).click();
  const visitDialog = page.getByRole("dialog", { name: "Görmeye Gel" });
  if (!(await visitDialog.getByRole("checkbox", { name: /Görmeye gelmek istiyorum/ }).isChecked())) throw new Error("Görmeye Gel penceresinde zaman seçimi kapalı");
  await visible(visitDialog.getByRole("checkbox", { name: / · Akşam$/ }));
  await shotBoth(page, "gormeye-gel", visitDialog);
  await visitDialog.getByRole("button", { name: "Vazgeç" }).click();
  await page.getByRole("button", { name: "İlgileniyorum" }).filter({ visible: true }).first().click();
  if (await page.getByRole("dialog").getByRole("checkbox", { name: /Görmeye gelmek istiyorum/ }).isChecked()) throw new Error("İlgileniyorum penceresinde zaman seçimi önceden işaretli");
  await page.keyboard.press("Escape");
  // Signed out, the same button asks for sign-in.
  await visitor.go(`/ilan/?id=${listingId}`);
  await visitor.page.getByRole("button", { name: "Görmeye Gel" }).click();
  await visible(visitor.page.getByRole("dialog", { name: "Görmeye Gel" }).getByText("Görmeye gelmek için giriş yap."));
  await visitor.page.keyboard.press("Escape");
});

await step("Birlikte al: üye iki ilanı listeye ekler, tek istek gönderir; panel paket fiyatı yazar; üyeye e-posta gider, Hesabım'da görünür", async () => {
  const at = new Date().toISOString();
  const item = (id, title, price) => ({
    id, title, category: "ram", condition: "iyi", price, summary: "", brand: "", hasBox: false, description: "", specs: [], photos: [],
    status: "yayinda", featured: false, isSample: false, createdAt: at, updatedAt: at, soldAt: null,
  });
  const items = [item("paket_a", "Paket Testi 16 GB RAM", 1500), item("paket_b", "Paket Testi 1 TB SSD", 2000)];
  const sync = (changes) => admin.page.evaluate((body) =>
    fetch("/api/?r=admin/sync", { method: "POST", headers: { "content-type": "application/json", "x-kurozen": "1" }, body: JSON.stringify(body) }).then((r) => r.status), { changes });
  if ((await sync(items.map((data) => ({ kind: "listing", id: data.id, op: "put", base: null, data })))) !== 200) throw new Error("paket ilanları yazılamadı");

  const { page, go } = seller;
  for (const data of items) {
    await go(`/ilan/?id=${data.id}`);
    await visible(page.getByRole("heading", { name: data.title }));
    await page.getByRole("button", { name: "Birlikte al", exact: true }).click();
    await visible(page.getByRole("button", { name: "Birlikte al listende" }));
  }
  await page.getByRole("region", { name: "Birlikte al listesi" }).getByRole("link", { name: "Listeyi gör" }).click();
  await page.waitForURL(/\/birlikte-al\//);
  await visible(page.getByText("₺3.500"));
  await shotBoth(page, "birlikte-al", page.locator("main"));
  await page.getByRole("button", { name: "Birlikte almak istiyorum" }).click();
  const dialog = page.getByRole("dialog");
  if ((await dialog.getByLabel("Adın").inputValue()) !== "Satıcı Kişi") throw new Error("birlikte al formunda hesaptaki ad dolu gelmedi");
  await dialog.getByRole("checkbox", { name: /aydınlatma metnini/ }).check();
  const before = smtp.messages.length;
  await dialog.getByRole("button", { name: "Paket fiyatı iste" }).click();
  await visible(dialog.getByText("İsteğin iletildi"));
  await dialog.getByRole("button", { name: "Tamam" }).click();
  await visible(page.getByRole("heading", { name: "Birlikte Al Listen Boş" }));
  for (let i = 0; i < 30 && !smtp.messages.slice(before).some((m) => m.to.includes(SELLER_EMAIL)); i++) await page.waitForTimeout(200);
  if (!smtp.messages.slice(before).some((m) => m.to.includes(SELLER_EMAIL) && decodeSubject(m.data) === "Birlikte alma isteğini aldık: 2 ilan")) {
    throw new Error("üyeye 'isteğini aldık' e-postası gitmedi");
  }

  await admin.go("/yonetim/ilgi/");
  const card = admin.page.locator("article", { hasText: "Birlikte alım · 2 ilan" }).first();
  await visible(card.getByText("Paket Testi 1 TB SSD"));
  await card.getByLabel("Paket fiyatı (₺)").fill("3200");
  await card.getByLabel(/Not \(isteğe bağlı/).fill("İkisi birlikte");
  const beforeQuote = smtp.messages.length;
  await card.getByRole("button", { name: "Paket fiyatını kaydet" }).click();
  await saved(admin.page);
  await visible(card.getByText("Paket fiyatı: ₺3.200"));
  await shotBoth(admin.page, "yonetim-birlikte-al", card);
  for (let i = 0; i < 30 && !smtp.messages.slice(beforeQuote).some((m) => m.to.includes(SELLER_EMAIL)); i++) await page.waitForTimeout(200);
  if (!smtp.messages.slice(beforeQuote).some((m) => m.to.includes(SELLER_EMAIL) && decodeSubject(m.data) === "Paket fiyatımız: ₺3.200")) {
    throw new Error("üyeye paket fiyatı e-postası gitmedi");
  }

  await go("/hesabim/");
  const section = page.locator("#ilgilerim");
  await visible(section.getByText("Birlikte alım · 2 ilan"));
  await visible(section.getByText("Paket fiyatı: ₺3.200"));
  await visible(section.getByText("İkisi birlikte"));
  await shotBoth(page, "hesabim-birlikte-al", section);

  const versions = await admin.page.evaluate(() => fetch("/api/?r=admin/snapshot", { headers: { "x-kurozen": "1" } }).then((r) => r.json()).then((d) => d.versions));
  await sync(items.map((data) => ({ kind: "listing", id: data.id, op: "delete", base: versions[`listing:${data.id}`] })));
});

let buildLinkPath = "";
await step("Sistem topla: girişsiz ziyaretçiye giriş istenir; üye talep gönderir, Hesabım'dan açar, başka tarayıcıda açılmaz", async () => {
  await visitor.go("/sistem-topla/");
  await visible(visitor.page.getByRole("heading", { name: /sistem talebi göndermek için giriş yap/i }));
  if (await visitor.page.getByLabel("Bütçen (₺)").count()) throw new Error("girişsiz ziyaretçiye sistem formu açıldı");
  await shotBoth(visitor.page, "sistem-topla-giris-iste", visitor.page.locator("main"));

  const { page, go } = seller;
  await go("/sistem-topla/");
  await page.getByLabel("Bütçen (₺)").fill("42000");
  await page.getByRole("radio", { name: "Yayın ve içerik üretimi" }).check();
  await page.getByLabel("Adın").fill("Yayıncı Kişi");
  await page.getByRole("checkbox", { name: /aydınlatma metnini/ }).check();
  await shotBoth(page, "sistem-topla-form", page.locator("main"));
  await page.getByRole("button", { name: "Talebi gönder" }).click();
  await visible(page.getByRole("heading", { name: "Talebin alındı" }));
  if (await page.getByText("Demo sürüm").count()) throw new Error("demo uyarısı görünüyor");
  if (await page.getByLabel("Takip bağlantısı").count()) throw new Error("üyeye anahtarlı takip bağlantısı gösterildi");
  await page.getByRole("link", { name: "Talebimi gör" }).click();
  await page.waitForURL(/\/hesabim\/sistem\/\?id=/);
  const target = new URL(page.url());
  buildLinkPath = `${target.pathname}${target.search}`;
  await visible(page.getByText("₺42.000"));
  await visible(page.getByText("Önerimizi hazırlıyoruz."));
  await shotBoth(page, "sistem-takip", page.locator("main"));
  const stranger = await open();
  await stranger.go(buildLinkPath);
  await stranger.page.waitForLoadState("networkidle");
  if (await stranger.page.getByText("₺42.000").count()) throw new Error("talep başka tarayıcıda açıldı");
  await stranger.context.close();
  await admin.go("/yonetim/sistem/");
  await visible(admin.page.locator("article", { hasText: "Yayıncı Kişi" }));
  await shotBoth(admin.page, "yonetim-sistem", admin.page.locator("article", { hasText: "Yayıncı Kişi" }));
});

await step("Sistem topla: yönetici öneri yazar, uyumsuzluğu görür; müşteri öneriyi, ilanı ve uyumluluğu görür", async () => {
  // Two parts that do not fit (AM4 processor, AM5 motherboard), removed again at the end of the step.
  const at = new Date().toISOString();
  const part = (id, title, category, attributes) => ({
    id, title, category, condition: "iyi", price: 5000, summary: "", brand: "", hasBox: false, description: "", specs: [], photos: [],
    status: "yayinda", featured: false, isSample: false, createdAt: at, updatedAt: at, soldAt: null, attributes,
  });
  const compatParts = [part("uyum_cpu", "Uyum Testi Ryzen 5 5600", "islemci", { socket: "AM4" }), part("uyum_board", "Uyum Testi B650 anakart", "anakart", { socket: "AM5", memoryType: "DDR5" })];
  const sync = (changes) => admin.page.evaluate((body) =>
    fetch("/api/?r=admin/sync", { method: "POST", headers: { "content-type": "application/json", "x-kurozen": "1" }, body: JSON.stringify(body) }).then((r) => r.status), { changes });
  const added = await sync(compatParts.map((data) => ({ kind: "listing", id: data.id, op: "put", base: null, data })));
  if (added !== 200) throw new Error(`uyum ilanları yazılamadı: ${added}`);
  await admin.go("/yonetim/sistem/");

  const card = admin.page.locator("article", { hasText: "Yayıncı Kişi" });
  await card.getByRole("button", { name: "Öneri yaz" }).click();
  await card.getByLabel("Öneri metni").fill("Yayın için dengeli bir sistem.\nEkran kartı bu ilandan.");
  const pick = card.getByRole("checkbox", { name: /^(?!Uyum Testi).* · ₺/ }).first();
  const picked = ((await pick.getAttribute("aria-label")) ?? "").split(" · ")[0];
  await pick.check();
  for (const item of compatParts) await card.getByRole("checkbox", { name: new RegExp(`^${item.title} · ₺`) }).check();
  const compat = card.locator("section", { has: admin.page.getByRole("heading", { name: "Uyumluluk" }) });
  await visible(compat.getByText("1 uyumsuzluk var"));
  await visible(compat.getByText(/İşlemci AM4, anakart AM5\./));
  await shotBoth(admin.page, "yonetim-sistem-oneri", card);
  await card.getByRole("button", { name: "Öneriyi gönder" }).click();
  await saved(admin.page);
  await visible(card.getByText("Öneri gönderildi"));
  // The member opens the request from Hesabım.
  const { page, go } = seller;
  await go(buildLinkPath);
  await visible(page.getByText("Yayın için dengeli bir sistem."));
  await visible(page.getByRole("link", { name: picked }));
  const shown = page.locator("section", { has: page.getByRole("heading", { name: "Uyumluluk" }) });
  await visible(shown.getByText("Uyumsuz.", { exact: true }));
  await visible(shown.getByText(/İşlemci AM4, anakart AM5\./));
  await visible(page.getByRole("link", { name: "Eski sistemini teklif et" }));
  await shotBoth(page, "sistem-oneri", page.locator("main"));

  const versions = await admin.page.evaluate(() => fetch("/api/?r=admin/snapshot", { headers: { "x-kurozen": "1" } }).then((r) => r.json()).then((data) => data.versions));
  const removed = await sync(compatParts.map((data) => ({ kind: "listing", id: data.id, op: "delete", base: versions[`listing:${data.id}`] })));
  if (removed !== 200) throw new Error(`uyum ilanları silinemedi: ${removed}`);
});

await step("Soru-Cevap: üye ilana soru sorar, panel yanıtlar ve sık soru ekler; ilanda adsız görünür, üyeye e-posta gider, Hesabım'da görünür", async () => {
  const QUESTION = "Kartın faturası ve kutusu duruyor mu?";
  const ANSWER = "Evet, faturası ve kutusu duruyor; teslimde birlikte veriyoruz.";
  // A visitor without an account reads and is asked to sign in.
  await visitor.go(`/ilan/?id=${listingId}`);
  const visitorQa = visitor.page.locator("details[data-fold='sorular']");
  await visitorQa.locator("summary").click();
  await visible(visitorQa.getByText("Bu ilana henüz soru sorulmadı."));
  await visible(visitorQa.getByRole("link", { name: "Giriş Yap" }));

  // The member asks; a link is refused in the browser before it is sent.
  await seller.go(`/ilan/?id=${listingId}`);
  const qa = seller.page.locator("details[data-fold='sorular']");
  await qa.locator("summary").click();
  await qa.getByLabel("Bu ilan hakkında sor").fill("Şu ilana bakar mısın www.ornek.com/ilan");
  await qa.getByRole("button", { name: "Soruyu Gönder" }).click();
  await visible(qa.getByText("Soruya bağlantı ekleyemezsin."));
  await qa.getByLabel("Bu ilan hakkında sor").fill(QUESTION);
  await qa.getByRole("button", { name: "Soruyu Gönder" }).click();
  await visible(qa.getByText("Sorun bize ulaştı."));
  await visible(qa.getByText("Yanıt bekliyor"));
  await shotBoth(seller.page, "soru-gonderildi", qa);
  await visitor.go(`/ilan/?id=${listingId}`);
  await visitorQa.locator("summary").click();
  await visible(visitorQa.getByText("Bu ilana henüz soru sorulmadı."));
  if (await visitor.page.getByText(QUESTION).count()) throw new Error("yanıtsız soru ziyaretçiye görünüyor");

  // The panel: the menu counts it, the admin answers.
  const { page, go } = admin;
  await go("/yonetim/sorular/");
  await visible(page.getByRole("heading", { name: "İlan Soruları", exact: true }));
  const menuLink = page.getByRole("link", { name: /İlan Soruları/ }).first();
  for (let i = 0; i < 40 && !/1/.test(await menuLink.innerText()); i++) await page.waitForTimeout(250);
  if (!/1/.test(await menuLink.innerText())) throw new Error(`menüde yanıt bekleyen sayısı yok: ${await menuLink.innerText()}`);
  const card = page.locator("article", { hasText: QUESTION });
  await visible(card.getByText("Satıcı K."));
  await card.getByLabel("Yanıtın").fill(ANSWER);
  await shotBoth(page, "panel-sorular");
  const before = smtp.messages.length;
  await card.getByRole("button", { name: "Yanıtla ve Yayımla" }).click();
  await visible(page.getByText("Yanıt yayımlandı, üyeye e-posta gidiyor"));
  const answerMail = () => smtp.messages.slice(before).find((m) => m.to.includes(SELLER_EMAIL) && decodeSubject(m.data).startsWith("Sorun yanıtlandı"));
  for (let i = 0; i < 40 && !answerMail(); i++) await page.waitForTimeout(250);
  if (!answerMail()) throw new Error("soru yanıtlandı e-postası gitmedi");
  if (answerMail().data.includes("Rule the dark")) throw new Error("soru e-postasında slogan var");
  if (!decodeParts(answerMail().data).text.includes("teslimde birlikte")) throw new Error("e-postada yanıt yok");

  // The panel's own common question.
  await page.getByRole("button", { name: "Sık Soru Ekle" }).click();
  const dialog = page.getByRole("dialog", { name: "Sık Soru Ekle" });
  await dialog.getByLabel("İlan").selectOption(listingId);
  await dialog.getByLabel("Soru").fill("Kargo ile gönderiyor musunuz?");
  await dialog.getByLabel("Yanıt").fill("Hayır, yalnızca Antalya içinde elden teslim ediyoruz.");
  await dialog.getByRole("button", { name: "Soruyu Ekle" }).click();
  await visible(page.getByText("Sık soru ilana eklendi"));

  // Everyone sees both, without the asker's name; the common question first.
  await visitor.go(`/ilan/?id=${listingId}`);
  await visitorQa.locator("summary").click();
  const list = visitorQa.getByTestId("soru-listesi");
  await visible(list.getByText(ANSWER));
  await visible(list.getByText("Sık sorulan"));
  const order = await list.locator("li").allInnerTexts();
  if (!order[0]?.includes("Kargo ile")) throw new Error(`sık soru üstte değil: ${order.join(" | ")}`);
  if (await visitorQa.getByText("Satıcı K.").count()) throw new Error("soranın adı ilanda görünüyor");
  await visitorQa.scrollIntoViewIfNeeded();
  await shotBoth(visitor.page, "ilan-soru-cevap", visitorQa);

  // Hesabım lists the question with the answer.
  await seller.go("/hesabim/");
  const mine = seller.page.locator("section#sorularim");
  await visible(mine.getByText(QUESTION));
  await visible(mine.getByText(ANSWER));
  await shotBoth(seller.page, "hesabim-sorularim", mine);
});

await step("Satış: yönetici satışı kaydeder, teslim tutanağı yazdırılır, alıcı Satın aldıklarım'da onaylar", async () => {
  const { page, go } = admin;
  await go(`/yonetim/ilan/?id=${listingId}`);
  await page.getByRole("radio", { name: "Satıldı", exact: true }).check();
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  await saved(page);
  const panel = page.locator("section", { has: page.getByRole("heading", { name: "Satış kaydı" }) });
  await panel.getByLabel("Alıcının adı").fill("Satıcı Kişi");
  await panel.getByLabel("Alıcının telefonu").fill("0532 111 22 33");
  for (const name of [/çalışırken gösterildi/, /raporu birlikte incelendi/, /Garanti koşulları anlatıldı/]) await panel.getByRole("checkbox", { name }).check();
  await panel.getByLabel("Teslim edilen aksesuarlar").fill("Kutu, güç kablosu");
  await shotBoth(page, "panel-satis-kaydi", panel);
  await panel.getByRole("button", { name: "Satışı kaydet" }).click();
  await visible(page.getByText("Satış kaydedildi"));
  await visible(panel.getByText(/KZ-S-\d{4}-0001/));
  // No address typed: the buyer's number is an account's, so the panel suggests it; nothing is linked on its own.
  await visible(panel.getByText(/E-posta yazılmadı/));
  await visible(panel.getByText("Bu telefonla kayıtlı bir hesap var"));
  await visible(panel.getByText(SELLER_EMAIL, { exact: false }));
  await shotBoth(page, "panel-satis-hesap-onerisi", panel);
  await panel.getByRole("button", { name: "Bu hesaba bağla" }).click();
  await visible(panel.getByText(/hesabında görüyor/));
  if ((await panel.getByLabel("Alıcının e-postası").inputValue()) !== SELLER_EMAIL) throw new Error("öneri e-postayı doldurmadı");
  if (await panel.getByText("Bu telefonla kayıtlı bir hesap var").count()) throw new Error("bağlandıktan sonra öneri duruyor");
  await panel.getByRole("link", { name: "Teslim tutanağını yazdır" }).click();
  await page.waitForURL(/\/yonetim\/satis\/\?listingId=/);
  await visible(page.getByRole("heading", { level: 1, name: "Teslim tutanağı" }));
  await visible(page.getByText("Satıcı Kişi"));
  await visible(page.getByText("Kutu, güç kablosu"));
  await visible(page.getByText("Teslim alan"));
  // The printed days and the last day agree: 30 days counted from the day after delivery.
  await visible(page.getByText(/Teslimden itibaren 30 gün/));
  await shotBoth(page, "teslim-tutanagi");

  const buyer = seller;
  await buyer.go("/hesabim/");
  const purchases = buyer.page.locator("section#satin-aldiklarim");
  await visible(purchases.getByText(LISTING));
  await visible(purchases.getByText(/30 gün kaldı/));
  await purchases.getByRole("button", { name: "Teslim aldım, bilgiler doğru" }).click();
  await visible(purchases.getByText(/Teslimi onayladın/));
  await visible(purchases.getByRole("link", { name: "Kontrol raporu" }));
  await shotBoth(buyer.page, "satin-aldiklarim", purchases);
});

await step("Son Satılanlar: Daha Fazla menüsünden açılır, satılan ilan satış günüyle görünür", async () => {
  const { page, go } = visitor;
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/");
  await page.getByRole("navigation", { name: "Ana menü" }).getByRole("button", { name: "Daha Fazla" }).click();
  await page.locator("#daha-fazla-menu").getByRole("link", { name: /^Son Satılanlar/ }).click();
  await page.waitForURL(/\/son-satilanlar\/$/);
  await visible(page.getByRole("link", { name: LISTING }));
  await visible(page.getByText(/tarihinde satıldı/));
  await shotBoth(page, "son-satilanlar");
});

await step("Maliyet ve Raporlar: yönetici maliyeti girer, raporda bu ayın cirosu ve brüt kârı görünür; maliyet sitede yok", async () => {
  const { page, go } = admin;
  await go(`/yonetim/ilan/?id=${listingId}`);
  const panel = page.locator("section", { has: page.getByRole("heading", { name: "Maliyet (gizli)" }) });
  await panel.getByLabel("Alış maliyeti (₺)").fill("8.000");
  await panel.getByLabel(/Ek masraf/).fill("500");
  await panel.getByLabel("Not").fill("Termal macun yenilendi");
  await panel.getByRole("button", { name: "Maliyeti kaydet" }).click();
  await visible(page.getByText("Maliyet kaydedildi"));
  await shotBoth(page, "panel-maliyet", panel);

  const salePrice = await page.evaluate((id) =>
    fetch(`/api/?r=admin/sale&listingId=${encodeURIComponent(id)}`, { headers: { "x-kurozen": "1" } }).then((r) => r.json()).then((data) => data.sale.price), listingId);
  const tl = (value) => `${new Intl.NumberFormat("tr-TR").format(value)} ₺`;
  await page.getByRole("link", { name: "Raporlar" }).first().click();
  await page.waitForURL(/\/yonetim\/raporlar\//);
  await visible(page.getByRole("heading", { level: 1, name: "Raporlar" }));
  const month = page.locator("section", { has: page.getByRole("heading", { name: "Bu ay" }) });
  await visible(month.getByText(tl(salePrice), { exact: true }));
  await visible(month.getByText(tl(salePrice - 8500), { exact: true }));
  await visible(month.getByText(/1 satıştan/));
  await visible(page.getByRole("heading", { name: "Aylık özet" }));
  await visible(page.getByRole("heading", { name: "Stokta bekleyenler" }));
  await visible(page.getByRole("heading", { name: "Satış hızı" }));
  await visible(page.getByText(/kira, vergi/i));
  await shotBoth(page, "raporlar", page.locator("main"));

  // The cost never reaches the site.
  const text = await visitor.page.evaluate((id) =>
    Promise.all([fetch("/api/?r=data/public").then((r) => r.text()), fetch(`/api/?r=passport/view&id=${id}`).then((r) => r.text()), fetch(`/ilan/?id=${id}`).then((r) => r.text())]).then((parts) => parts.join(" ")), listingId);
  if (/Termal macun|purchaseCost|extraCost/.test(text)) throw new Error("maliyet sitede görünüyor");
});

await step("Garanti talebi: alıcı sorun bildirir, yönetici durumu günceller, alıcı e-postayla ve Hesabım'da görür", async () => {
  const purchases = seller.page.locator("section#satin-aldiklarim");
  // On a desktop where the owner is also signed in to the panel, Hesabım still shows their own purchases.
  await seller.page.setViewportSize({ width: 1280, height: 900 });
  await seller.page.context().addCookies(await admin.page.context().cookies());
  const panelFlag = await admin.page.evaluate(() => window.localStorage.getItem("kurozen:admin-demo"));
  if (!panelFlag) throw new Error("panel girişi tarayıcıda işaretli değil");
  await seller.page.evaluate((value) => window.localStorage.setItem("kurozen:admin-demo", value), panelFlag);
  await seller.go("/hesabim/");
  await visible(purchases.getByText(LISTING));
  await purchases.getByRole("button", { name: "Sorun bildir" }).click();
  const dialog = seller.page.getByRole("dialog", { name: "Sorun bildir" });
  await dialog.getByLabel("Sorunu anlat").fill("Oyunda 10 dakika sonra ekran kararıyor.");
  await dialog.locator('input[type="file"]').setInputFiles(photo);
  await visible(dialog.getByRole("list", { name: "Eklenen fotoğraflar" }).locator("img"), 10000);
  let before = smtp.messages.length;
  await dialog.getByRole("button", { name: "Talebi gönder" }).click();
  await visible(purchases.getByText("Alındı"));
  for (let i = 0; i < 40 && !smtp.messages.slice(before).some((m) => m.to.includes(SELLER_EMAIL)); i++) await seller.page.waitForTimeout(250);
  if (!smtp.messages.slice(before).some((m) => m.to.includes(SELLER_EMAIL) && /garanti talebini aldık/i.test(decodeSubject(m.data)))) throw new Error("talep alındı e-postası gitmedi");

  const { page, go } = admin;
  await go("/yonetim/garanti/");
  const card = page.locator("article", { hasText: "Oyunda 10 dakika sonra" });
  await visible(card.getByText("Satıcı Kişi"));
  await card.getByLabel("Durum").selectOption("inceleniyor");
  await card.getByLabel("Alıcıya not").fill("Yarın 14:00'te birlikte bakalım.");
  before = smtp.messages.length;
  await shotBoth(page, "panel-garanti-talebi", card);
  await card.getByRole("button", { name: "Kaydet ve bildir" }).click();
  await visible(page.getByText("Talep güncellendi"));
  for (let i = 0; i < 40 && !smtp.messages.slice(before).some((m) => m.to.includes(SELLER_EMAIL)); i++) await page.waitForTimeout(250);
  await seller.go("/hesabim/");
  await visible(purchases.getByText("İnceleniyor"));
  await visible(purchases.getByText(/Yarın 14:00/));
  await seller.page.evaluate(() => window.localStorage.removeItem("kurozen:admin-demo"));
  await seller.page.setViewportSize({ width: 390, height: 844 });
});

await step("Yorum: alıcı puan ve yorum yazar, yönetici yayımlar, ana sayfada 'Doğrulanmış alım' ile görünür", async () => {
  const purchases = seller.page.locator("section#satin-aldiklarim");
  // "Ürünü yorumla" in the thank-you mail: Hesabım opens this purchase's review form by itself.
  await seller.go(`/hesabim/?yorum=s-${encodeURIComponent(listingId)}#satin-aldiklarim`);
  const dialog = seller.page.getByRole("dialog", { name: "Yorum yaz" });
  await dialog.getByRole("radio", { name: "5 yıldız" }).check();
  await dialog.getByLabel("Yorumun").fill("Kart rapordaki gibi tertemiz geldi, teslimde her şeyi birlikte denedik.");
  await dialog.getByRole("button", { name: "Yorumu gönder" }).click();
  await visible(purchases.getByText(/Onay bekliyor/));

  const { page, go } = admin;
  await go("/yonetim/yorumlar/");
  await visible(page.getByText(/Olumsuz bir yorumu yalnızca olumsuz olduğu için gizleme/));
  const card = page.locator("article", { hasText: "rapordaki gibi tertemiz" });
  await visible(card.getByText("Satıcı K."));
  await card.getByRole("button", { name: "Yayımla" }).click();
  await visible(page.getByText("Yorum yayımlandı"));

  await visitor.go("/");
  const reviews = visitor.page.locator("section[aria-labelledby='alici-yorumlari']");
  await visible(reviews.getByText("rapordaki gibi tertemiz", { exact: false }));
  await visible(reviews.getByText("Doğrulanmış alım"));
  await visible(reviews.getByText("Satıcı K."));
  if (await reviews.getByText(/ortalama/i).count()) throw new Error("tek yorumla ortalama gösteriliyor");
  await shotBoth(visitor.page, "alici-yorumlari", reviews);

  // The same review under the listing it is about, marked as that item's buyer's.
  await visitor.go(`/ilan/?id=${encodeURIComponent(listingId)}`);
  const onListing = visitor.page.locator("section[aria-labelledby='alici-yorumlari']");
  await visible(onListing.getByText("rapordaki gibi tertemiz", { exact: false }));
  await visible(onListing.getByText("Bu ürünü alanın yorumu"));
  await shotBoth(visitor.page, "ilan-alici-yorumu", onListing);
});

await step("Ön değerleme: 5 kabul edilmiş alıştan sonra teklif formunda aralık görünür, bilinmeyen kartta görünmez", async () => {
  const at = new Date().toISOString();
  const offer = (id, gpu, price) => ({
    id, number: `KZ-T-E2E-${id}`, ownerPhone: "", createdAt: at, updatedAt: at, status: "kabul-edildi",
    fields: { title: "Oyun PC", cpu: "Ryzen 5 5600", gpu, ram: "16 GB", storage: "", motherboard: "", psu: "", caseAndOther: "", usage: "",
      knownIssues: "", hasBox: false, hasInvoice: false, accessories: "", expectedPrice: "", description: "" },
    photos: [], quotedPrice: price, events: [], isSample: false,
  });
  const changes = [offer("pv1", "RTX 2070 Super", 9000), offer("pv2", "MSI RTX 2070 SUPER", 10000), offer("pv3", "rtx2070 super", 11000),
    offer("pv5", "Gigabyte RTX 2070 Super", 9500), offer("pv6", "RTX 2070 Super 8 GB", 10500)]
    .map((data) => ({ kind: "offer", id: data.id, op: "put", base: null, data }));
  const synced = await admin.page.evaluate((body) =>
    fetch("/api/?r=admin/sync", { method: "POST", headers: { "content-type": "application/json", "x-kurozen": "1" }, body: JSON.stringify(body) }).then((r) => r.status), { changes });
  if (synced !== 200) throw new Error(`alışlar yazılamadı: ${synced}`);

  await seller.go("/teklif-olustur/");
  const asked = [];
  seller.page.on("request", (request) => request.url().includes("r=valuation") && asked.push(request.url()));
  const card = seller.page.locator("[data-testid='on-degerleme']");
  await seller.page.getByLabel("Ekran kartı").fill("Asus RTX 2070 Super 8GB");
  await visible(card.getByText(/9\.500\s*–\s*10\.500/), 10000);
  await visible(card.getByText(/kesin teklif değildir/));
  if (await card.getByText(/\d+ sistem/).count()) throw new Error("ön değerleme kayıt sayısını gösteriyor");
  await shotBoth(seller.page, "on-degerleme", card);
  // Typing more of the same card's name asks nothing new.
  await seller.page.getByLabel("Ekran kartı").fill("Asus RTX 2070 Super 8GB Dual OC");
  await seller.page.waitForTimeout(1500);
  if (asked.length !== 1) throw new Error(`aynı kart için ${asked.length} istek`);
  await seller.page.getByLabel("Ekran kartı").fill("RTX 5090");
  await seller.page.waitForTimeout(1500);
  if (await card.count()) throw new Error("verisi olmayan kartta ön değerleme gösteriliyor");

  // The admin sees the same data in detail while pricing a new offer for that card.
  const fresh = { ...offer("pv4", "Zotac RTX 2070 Super", null), status: "inceleniyor" };
  await admin.page.evaluate((body) =>
    fetch("/api/?r=admin/sync", { method: "POST", headers: { "content-type": "application/json", "x-kurozen": "1" }, body: JSON.stringify(body) }), { changes: [{ kind: "offer", id: "pv4", op: "put", base: null, data: fresh }] });
  await admin.go("/yonetim/teklif/?id=pv4");
  const data = admin.page.locator("section", { has: admin.page.getByRole("heading", { name: "Fiyat verisi" }) });
  await visible(data.getByText("rtx 2070 super"));
  await visible(data.getByText(/5 alış/));
  await visible(data.getByText(/9\.500\s*–\s*10\.500/));
  await visible(data.getByRole("link", { name: /KZ-T-E2E-pv1/ }));
  await shotBoth(admin.page, "panel-fiyat-verisi", data);
});

await step("Blog: yönetici yazar ve yayımlar, menüde masaüstü ve mobilde News&Blog, hesaplı müşteri beğenir ve yorum yapar, yorum onaydan sonra görünür", async () => {
  const BLOG_TITLE = "Sunucu Testi Blog Yazısı";
  const { page, go } = admin;
  await go("/yonetim/blog/");
  await visible(page.getByRole("heading", { name: "Blog", exact: true }));
  // The four ready guides arrive as drafts on the first visit; nothing is published on its own.
  await visible(page.getByText("Ekran kartı", { exact: false }));
  if ((await page.getByText("Taslak", { exact: true }).count()) < 4) throw new Error("hazır taslaklar listede yok");
  await shotBoth(page, "panel-blog");
  await page.getByRole("link", { name: "Yeni Yazı" }).click();
  await page.waitForURL(/\/yonetim\/blog\/yazi\//);
  await page.getByRole("textbox", { name: "Başlık", exact: true }).fill(BLOG_TITLE);
  await page.getByLabel("Yazı", { exact: true }).fill("## İlk bölüm\n\nBu yazı **sunucu testinde** yazıldı.\n\n- birinci madde\n- ikinci madde");
  await page.locator("input[type=file][aria-label='Kapak görseli seç']").setInputFiles(photo);
  await page.getByLabel("Görsel açıklaması").fill("Test kapak görseli");
  await page.getByRole("tab", { name: "Önizleme" }).click();
  await visible(page.getByRole("heading", { name: "İlk Bölüm" }).or(page.getByRole("heading", { name: "İlk bölüm" })));
  await shotBoth(page, "panel-blog-editor");
  await page.getByRole("button", { name: "Yayımla" }).click();
  await visible(page.getByText("Yazı yayımlandı"));
  await visible(page.getByText("Yayında", { exact: true }));

  // Desktop header: News&Blog is a top-level button.
  await visitor.page.setViewportSize({ width: 1280, height: 900 });
  await visitor.go("/");
  const desktopNav = visitor.page.getByRole("navigation", { name: "Ana menü" });
  await visible(desktopNav.getByRole("link", { name: "News&Blog", exact: true }));
  // Signed out, with News&Blog in the bar too: every item still on one line.
  for (const item of await desktopNav.getByRole("listitem").all()) {
    if ((await item.boundingBox()).height > 44) throw new Error(`menü öğesi iki satıra kaydı: ${await item.innerText()}`);
  }
  await desktopNav.getByRole("link", { name: "News&Blog", exact: true }).click();
  await visitor.page.waitForURL(/\/blog\/$/);
  await visible(visitor.page.getByRole("heading", { level: 1, name: "Kurozen News&Blog" }));
  const card = visitor.page.getByRole("link", { name: new RegExp(BLOG_TITLE) }).first();
  await visible(card);
  if (!(await imagesLoaded(visitor.page, "main"))) throw new Error("blog listesinde kapak görseli yüklenmedi");
  await shotBoth(visitor.page, "blog-liste");
  await card.click();
  await visitor.page.waitForURL(/\/blog\/sunucu-testi-blog-yazisi\/$/);
  await visible(visitor.page.getByRole("heading", { level: 1, name: BLOG_TITLE }));
  await visible(visitor.page.getByText("sunucu testinde"));
  await visible(visitor.page.getByRole("link", { name: /Beğenmek için giriş yap/ }));
  await visible(visitor.page.getByText("Yorum yazmak için Kurozen hesabınla giriş yap."));
  const title = await visitor.page.title();
  if (!title.startsWith(BLOG_TITLE)) throw new Error(`yazı sayfası başlığı: ${title}`);

  // Mobile menu: News&Blog is listed too.
  const phone = await open({ width: 390, height: 844 });
  await phone.go("/");
  await phone.page.getByRole("button", { name: "Menüyü aç" }).click();
  const mobileNav = phone.page.getByRole("navigation", { name: "Mobil menü" });
  await visible(mobileNav.getByRole("link", { name: "News&Blog", exact: true }));
  if (SHOTS) await phone.page.screenshot({ path: `${SHOTS}/menu-blog-telefon.png` });
  await mobileNav.getByRole("link", { name: "News&Blog", exact: true }).click();
  await phone.page.waitForURL(/\/blog\/$/);
  await phone.context.close();

  // A signed-in customer likes and comments.
  await seller.go("/blog/sunucu-testi-blog-yazisi/");
  await seller.page.getByRole("button", { name: "Beğen", exact: true }).click();
  await visible(seller.page.getByRole("button", { name: "Beğen", exact: true, pressed: true }));
  await visible(seller.page.getByTestId("tepkiler").getByText("1 beğeni"));
  // The newsletter box under the post starts unticked; the customer ticks it themselves.
  const newsletter = seller.page.getByTestId("bulten").getByRole("checkbox", { name: /Yeni blog yazısı yayımlanınca/ });
  await visible(newsletter);
  if (await newsletter.isChecked()) throw new Error("bülten kutusu önceden işaretli geldi");
  await newsletter.check();
  await visible(seller.page.getByText("Blog bültenine katıldın"));
  await seller.page.getByLabel(/Yorumun/).fill("Çok faydalı bir yazı olmuş, teşekkürler.");
  await seller.page.getByRole("button", { name: /Yorumu gönder/i }).click();
  const comments = seller.page.locator("section[aria-labelledby='yorumlar']");
  await visible(comments.getByText("Çok faydalı bir yazı olmuş"));
  await visible(comments.getByText("Onay bekliyor"));
  await shotBoth(seller.page, "blog-yazi");

  await visitor.go("/blog/sunucu-testi-blog-yazisi/");
  await visible(visitor.page.getByRole("heading", { level: 1, name: BLOG_TITLE }));
  if (await visitor.page.getByText("Çok faydalı bir yazı olmuş").count()) throw new Error("onaysız yorum ziyaretçiye görünüyor");

  await go("/yonetim/blog/?sekme=yorumlar");
  const row = page.locator("article", { hasText: "Çok faydalı bir yazı olmuş" });
  await visible(row.getByText(BLOG_TITLE));
  await row.getByRole("button", { name: "Yayımla" }).click();
  await visible(page.getByText("Yorum yayımlandı"));

  await visitor.go("/blog/sunucu-testi-blog-yazisi/");
  await visible(visitor.page.getByText("Çok faydalı bir yazı olmuş"));
  await visible(visitor.page.getByText("Satıcı K."));
  const commentMail = async () => smtp.messages.find((m) => m.to.includes(SELLER_EMAIL) && decodeSubject(m.data) === "Yorumun yayımlandı");
  for (let i = 0; i < 40 && !(await commentMail()); i++) await page.waitForTimeout(250);
  if (!(await commentMail())) throw new Error("yorum yayımlandı e-postası gitmedi");

  // A second post goes out to the subscriber once, with a stop link that works from the page.
  const before = smtp.messages.length;
  await go("/yonetim/blog/yazi/");
  await page.getByRole("textbox", { name: "Başlık", exact: true }).fill("Sunucu Testi Bülten Yazısı");
  await page.getByLabel("Yazı", { exact: true }).fill("Bülten testi için kısa bir yazı.");
  await page.getByRole("button", { name: "Yayımla" }).click();
  await visible(page.getByText("Yazı yayımlandı"));
  const newsMail = () => smtp.messages.slice(before).find((m) => m.to.includes(SELLER_EMAIL) && decodeSubject(m.data) === "Yeni yazı: Sunucu Testi Bülten Yazısı");
  for (let i = 0; i < 40 && !newsMail(); i++) await page.waitForTimeout(250);
  if (!newsMail()) throw new Error("bülten e-postası gitmedi");
  if (newsMail().data.includes("Rule the dark")) throw new Error("bülten e-postasında slogan var");
  const stopLink = decodeParts(newsMail().data).text.match(/https:\/\/\S+\/bulten\/\?iptal=\S+/)?.[0];
  if (!stopLink) throw new Error("bültende durdurma bağlantısı yok");
  await seller.go(stopLink.replace(/^https:\/\/[^/]+/, ""));
  await seller.page.getByRole("button", { name: "Bültenden Çık" }).click();
  await visible(seller.page.getByRole("heading", { name: "Bültenden Çıktın" }));
  await shotBoth(seller.page, "bulten-iptal");
  await seller.go("/hesabim/");
  const accountBox = seller.page.getByTestId("bulten").getByRole("checkbox");
  await visible(accountBox);
  if (await accountBox.isChecked()) throw new Error("bültenden çıkınca Hesabım'da hâlâ açık");
});

await step("PC Sihirbazı: menüde masaüstü ve mobilde; yönetici parça ve oyun görseli ekler; müşteri sistemi hesabına kaydeder ve talep gönderir; yönetici parçaları görür", async () => {
  const CUSTOM_GPU = "Sunucu Testi RX 9999";
  // Admin: a store part and a game image.
  await admin.go("/yonetim/sihirbaz/");
  await visible(admin.page.getByRole("heading", { name: "PC Sihirbazı", exact: true }));
  await admin.page.getByRole("button", { name: "Parça Ekle" }).first().click();
  const form = admin.page.getByRole("dialog");
  await form.getByLabel("Parça türü").selectOption("gpu");
  await form.getByLabel("Model adı").fill(CUSTOM_GPU);
  await form.getByLabel("Video belleği (GB)").fill("16");
  await form.getByLabel("Kart gücü (W)").fill("250");
  await form.getByLabel("Performansça benzer model").selectOption("radeon-rx-7700-xt");
  await form.getByRole("button", { name: "Kaydet" }).click();
  await visible(admin.page.getByText("Parça eklendi"));
  await visible(admin.page.getByText(CUSTOM_GPU));
  await admin.page.getByRole("button", { name: /^Oyunlar/ }).click();
  // A Steam game starts on its built-in cover; an upload replaces it.
  await visible(admin.page.locator("[data-game=cs2]").getByText("Hazır kapak"));
  await admin.page.getByLabel("Counter-Strike 2 kapak görseli seç").setInputFiles(photo);
  await visible(admin.page.getByText("Görsel kaydedildi"));
  if (await admin.page.locator("[data-game=cs2]").getByText("Hazır kapak").count()) throw new Error("yüklenen kapak hazır kapağın yerine geçmedi");
  // The panel replaces a game's requirements when the publisher changes them.
  await admin.page.getByRole("button", { name: "Counter-Strike 2 gereksinimlerini düzenle" }).click();
  const reqForm = admin.page.getByRole("dialog", { name: /Counter-Strike 2/ });
  await visible(reqForm.getByLabel("En düşük: İşlemci"));
  if (!(await reqForm.getByLabel("En düşük: İşlemci").inputValue()).includes("i5 750")) throw new Error("varsayılan gereksinim forma gelmedi");
  await reqForm.getByLabel("Önerilen: Ekran kartı").fill("Sunucu Testi Önerilen Kart");
  await reqForm.getByRole("button", { name: "Kaydet" }).click();
  await visible(admin.page.getByText("Gereksinimler kaydedildi"));
  await visible(admin.page.locator("[data-game=cs2]").getByText("Panelden düzenlendi"));
  await shotBoth(admin.page, "panel-sihirbaz");

  // Desktop and mobile menus both carry the wizard.
  await visitor.page.setViewportSize({ width: 1280, height: 900 });
  await visitor.go("/");
  await visitor.page.getByRole("navigation", { name: "Ana menü" }).getByRole("link", { name: "PC Sihirbazı", exact: true }).click();
  await visitor.page.waitForURL(/\/pc-toplama\/$/);
  await visible(visitor.page.getByRole("link", { name: "Kaydetmek İçin Giriş Yap" }));
  const phone = await open({ width: 390, height: 844 });
  await phone.go("/");
  await phone.page.getByRole("button", { name: "Menüyü aç" }).click();
  const mobileNav = phone.page.getByRole("navigation", { name: "Mobil menü" });
  await visible(mobileNav.getByRole("link", { name: "PC Sihirbazı", exact: true }));
  if (SHOTS) await phone.page.screenshot({ path: `${SHOTS}/menu-sihirbaz-telefon.png` });
  await mobileNav.getByRole("link", { name: "PC Sihirbazı", exact: true }).click();
  await phone.page.waitForURL(/\/pc-toplama\/$/);

  // The signed-in customer builds a system with the store part.
  const { page, go } = seller;
  await go("/pc-toplama/");
  const pick = async (slot, search, name) => {
    await page.getByRole("button", { name: new RegExp(`^${slot} (seç|değiştir)$`) }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("searchbox").fill(search);
    const option = dialog.getByRole("button", { name: new RegExp(`^${name}`) }).first();
    await visible(option);
    await option.click();
    await dialog.waitFor({ state: "hidden" });
  };
  await pick("İşlemci", "5600", "AMD Ryzen 5 5600 ");
  await pick("Anakart", "B550 Tomahawk", "MSI MAG B550 Tomahawk");
  await pick("Bellek \\(RAM\\)", "Fury Beast 16", "Kingston Fury Beast 16");
  await page.getByRole("button", { name: "Ekran Kartı seç" }).click();
  const gpuDialog = page.getByRole("dialog");
  await gpuDialog.getByRole("searchbox").fill("Sunucu Testi");
  await visible(gpuDialog.getByText("Mağazadan"));
  await gpuDialog.getByRole("button", { name: new RegExp(`^${CUSTOM_GPU}`) }).click();
  await gpuDialog.waitFor({ state: "hidden" });
  await pick("Depolama", "990 Pro", "Samsung 990 Pro");
  await pick("Güç Kaynağı", "RM750e", "Corsair RM750e");
  await visible(page.getByText("Uyumsuzluk yok"));
  await visible(page.locator("[data-game=cs2] img"));
  await shotBoth(page, "sihirbaz-sunucu");
  await page.locator("[data-game=cs2]").getByRole("button", { name: /^Counter-Strike 2/ }).click();
  const reqs = page.getByRole("dialog", { name: "Counter-Strike 2" });
  // Table on wide screens, stacked rows on phones: check whichever is on screen.
  await visible(reqs.getByText("Sunucu Testi Önerilen Kart").filter({ visible: true }));
  await visible(reqs.getByText(CUSTOM_GPU, { exact: true }).filter({ visible: true }));
  await visible(reqs.locator("img"));
  await shotBoth(page, "oyun-gereksinimleri");
  await page.keyboard.press("Escape");
  await reqs.waitFor({ state: "hidden" });

  await page.getByRole("button", { name: "Hesabıma Kaydet" }).click();
  await page.getByRole("dialog").getByLabel("Sistemin adı").fill("Test Oyun Sistemim");
  await page.getByRole("dialog").getByRole("button", { name: "Kaydet" }).click();
  await visible(page.getByText("Sistem hesabına kaydedildi"));
  await visible(page.getByRole("button", { name: "Kaydı Güncelle" }));

  await go("/hesabim/");
  const savedList = page.locator("#kayitli-sistemlerim");
  await visible(savedList.getByRole("link", { name: "Test Oyun Sistemim" }));
  await shotBoth(page, "kayitli-sistemler", savedList);
  await savedList.getByRole("link", { name: "Test Oyun Sistemim" }).click();
  await page.waitForURL(/\/pc-toplama\/\?/);
  await visible(page.locator("[data-slot=gpu]").getByText(CUSTOM_GPU));

  await page.getByRole("button", { name: "Bu Sistemi Talep Et" }).first().click();
  const request = page.getByRole("dialog");
  await visible(request.getByText("Seçtiğin Parçalar"));
  await request.getByLabel("Bütçen (₺)").fill("38000");
  if (!(await request.getByLabel("Adın").inputValue())) await request.getByLabel("Adın").fill("Satıcı Kişi");
  if (!(await request.getByLabel("Cep telefonu").inputValue())) await request.getByLabel("Cep telefonu").fill("0533 111 22 33");
  await request.getByRole("checkbox", { name: /aydınlatma metnini/ }).check();
  await request.getByRole("button", { name: "Talebi gönder" }).click();
  await visible(page.getByRole("heading", { name: "Talebin alındı" }));

  await admin.go("/yonetim/sistem/");
  const card = admin.page.locator("article", { hasText: "₺38.000" });
  await visible(card.getByText("Sihirbazda Seçilen Parçalar"));
  await visible(card.getByText(CUSTOM_GPU));
  await shotBoth(admin.page, "yonetim-sistem-sihirbaz", card);

  // The customer removes the saved build.
  await go("/hesabim/");
  await savedList.getByRole("button", { name: "Sil: Test Oyun Sistemim" }).click();
  await savedList.getByRole("link", { name: "Test Oyun Sistemim" }).waitFor({ state: "detached", timeout: 8000 });
  await phone.context.close();
});

await step("Masaüstü menü: İlanlar'ın hemen yanında Sistemini Sat; tablet genişliğinde sağdaki düğme", async () => {
  const { page, go } = visitor;
  await page.setViewportSize({ width: 1280, height: 900 });
  await go("/");
  const items = await page.getByRole("navigation", { name: "Ana menü" }).getByRole("listitem").allInnerTexts();
  if (items[0]?.trim() !== "İlanlar" || items[1]?.trim() !== "Sistemini Sat") throw new Error(`menü sırası: ${items.join(" | ")}`);
  const header = await page.evaluate(() => document.documentElement.scrollWidth);
  if (header > 1280) throw new Error(`başlık taşıyor: ${header}px`);
  await page.setViewportSize({ width: 1024, height: 800 });
  await visible(page.getByRole("banner").getByRole("link", { name: "Sistemini Sat" }));
  await page.setViewportSize({ width: 1280, height: 900 });
});

await step("News&Blog: anahtarla gelen haber panelde ve News&Blog'da; sekmeler adresi değiştirir, /haberler/ yönlenir; üye habere beğeni, beğenmeme ve yorum bırakır, panel onaylar; üretici görseli kapakta ve sayfada, panelden kaldırılır; gizlenince kalkar", async () => {
  const NEWS_TITLE = "Sunucu Testi: Yeni ekran kartı serisi duyuruldu";
  const { page, go } = admin;
  await go("/yonetim/haberler/");
  await visible(page.getByRole("heading", { name: "KurozenNews", exact: true }));
  await visible(page.getByText("Anahtar henüz oluşturulmadı"));
  await page.getByRole("button", { name: "Anahtar Oluştur" }).click();
  const keyBox = page.getByLabel("Haber anahtarı");
  await visible(keyBox);
  const key = await keyBox.inputValue();
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error(`anahtar biçimi: ${key.length} karakter`);
  await shotBoth(page, "panel-haberler-anahtar");

  // The scheduled writer sends one news item with the key (no cookies).
  const sent = await fetch(`${BASE}/api/?r=news/ingest`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-kurozen": "1", "x-news-key": key },
    body: JSON.stringify({
      items: [
        {
          title: NEWS_TITLE,
          summary: "Bir ekran kartı üreticisi yeni serisini duyurdu; çıkış tarihi ve fiyat bilgisi kaynakta yer alıyor.",
          body: "Üretici yeni serisini duyurdu. Açıklamaya göre seri, önceki nesle göre daha düşük güç tüketimi hedefliyor ve aynı fiyat aralığında daha yüksek performans vaat ediyor.\n\n## Neler Biliniyor?\n\n- Çıkış tarihi açıklandı\n- Fiyat bölgeye göre değişecek",
          meaning: "İkinci elde bir önceki neslin fiyatı genelde yeni kart rafa çıkınca bir süre düşer; alım için birkaç hafta beklemek mantıklı olabilir.",
          tags: ["ekran-karti"],
          brands: ["NVIDIA"],
          sources: [{ name: "Örnek Kaynak", url: "https://example.com/haber/sunucu-testi" }],
        },
      ],
    }),
  }).then((response) => response.json());
  if (sent.created?.length !== 1) throw new Error(`haber eklenmedi: ${JSON.stringify(sent)}`);
  const slug = sent.created[0].slug;

  await go("/yonetim/haberler/");
  await visible(page.getByRole("link", { name: NEWS_TITLE }));
  await visible(page.getByText("Anahtar kurulu"));
  if ((await page.getByLabel("Haber anahtarı").count()) > 0) throw new Error("anahtar yeniden gösterildi");
  await visible(page.getByText(/1 haber eklendi/));
  await shotBoth(page, "panel-haberler");

  // Visitor, desktop: News&Blog in the bar → the Haberler tab (in the address) → back to Tümü.
  await visitor.page.setViewportSize({ width: 1280, height: 900 });
  await visitor.go("/");
  const mainNav = visitor.page.getByRole("navigation", { name: "Ana menü" });
  await mainNav.getByRole("button", { name: "Daha Fazla" }).click();
  if ((await visitor.page.locator("#daha-fazla-menu").getByRole("link", { name: /KurozenNews/ }).count()) > 0) throw new Error("Daha Fazla menüsünde hâlâ KurozenNews var");
  await visitor.page.keyboard.press("Escape");
  await mainNav.getByRole("link", { name: "News&Blog", exact: true }).click();
  await visitor.page.waitForURL(/\/blog\/$/);
  await visible(visitor.page.getByRole("heading", { level: 1, name: "Kurozen News&Blog" }));
  await visible(visitor.page.getByText("Haber", { exact: true }));
  await visitor.page.getByRole("button", { name: /^Haberler/ }).click();
  await visitor.page.waitForURL(/\/blog\/\?tur=haberler$/);
  await visible(visitor.page.getByRole("button", { name: /^Haberler/, pressed: true }));
  await visible(visitor.page.getByRole("link", { name: NEWS_TITLE }));
  await shotBoth(visitor.page, "news-blog-haberler");
  await visitor.page.goBack();
  await visitor.page.waitForURL(/\/blog\/$/);
  await visible(visitor.page.getByRole("button", { name: /^Tümü/, pressed: true }));
  await shotBoth(visitor.page, "news-blog");
  // The old list address moves to the news tab with a 301, its topic kept. (Checked over HTTP: the CSP route
  // above fetches documents itself and would follow the redirect without the address bar changing.)
  const moved = await fetch(`${BASE}/haberler/?etiket=ekran-karti`, { redirect: "manual" });
  if (moved.status !== 301 || moved.headers.get("location") !== "/blog/?tur=haberler&etiket=ekran-karti") {
    throw new Error(`/haberler/ yönlendirmesi: ${moved.status} ${moved.headers.get("location")}`);
  }
  await visitor.go(moved.headers.get("location"));
  await visible(visitor.page.getByRole("button", { name: /^Haberler/, pressed: true }));
  await visitor.page.getByRole("link", { name: NEWS_TITLE }).first().click();
  await visitor.page.waitForURL(new RegExp(`/haberler/${slug}/$`));
  await visible(visitor.page.getByRole("heading", { level: 1, name: NEWS_TITLE }));
  await visible(visitor.page.getByRole("link", { name: "News&Blog", exact: true }).and(visitor.page.locator("main a")));
  await visible(visitor.page.getByRole("heading", { name: "Bu Ne Demek?" }));
  await visible(visitor.page.getByText(/yapay zekâ yardımıyla Türkçe özetlendi/));
  const source = visitor.page.getByRole("link", { name: "Örnek Kaynak" });
  if ((await source.getAttribute("href")) !== "https://example.com/haber/sunucu-testi") throw new Error("kaynak bağlantısı yanlış");
  if (!(await source.getAttribute("rel"))?.includes("noopener")) throw new Error("kaynak bağlantısında noopener yok");
  if ((await visitor.page.locator("main").innerText()).includes("Rule the dark")) throw new Error("haber sayfasında slogan var");
  if (!(await visitor.page.title()).startsWith(NEWS_TITLE)) throw new Error(`haber sayfası başlığı: ${await visitor.page.title()}`);
  // Signed out: the buttons ask to sign in.
  await visible(visitor.page.getByRole("link", { name: /Beğenmek için giriş yap/ }));
  await visible(visitor.page.getByText("Yorum yazmak için Kurozen hesabınla giriş yap."));

  // A member likes, then dislikes: one reaction at a time, and no dislike count on the page.
  await seller.go(`/haberler/${slug}/`);
  const reactions = seller.page.getByTestId("tepkiler");
  await reactions.getByRole("button", { name: "Beğen", exact: true }).click();
  await visible(reactions.getByRole("button", { name: "Beğen", exact: true, pressed: true }));
  await visible(reactions.getByText("1 beğeni"));
  await reactions.getByRole("button", { name: "Beğenmedim", exact: true }).click();
  await visible(reactions.getByRole("button", { name: "Beğenmedim", exact: true, pressed: true }));
  await visible(reactions.getByRole("button", { name: "Beğen", exact: true, pressed: false }));
  await visible(reactions.getByText("0 beğeni"));
  if (/1/.test(await reactions.innerText())) throw new Error(`beğenmeme sayısı sayfada görünüyor: ${await reactions.innerText()}`);
  // …and comments; it waits for approval.
  await seller.page.getByLabel(/Yorumun/).fill("Haber için teşekkürler, merakla bekliyorum.");
  await seller.page.getByRole("button", { name: /Yorumu gönder/i }).click();
  const newsComments = seller.page.locator("section[aria-labelledby='yorumlar']");
  await visible(newsComments.getByText("Haber için teşekkürler"));
  await visible(newsComments.getByText("Onay bekliyor"));
  await shotBoth(seller.page, "haber-tepki-yorum", reactions);
  await visitor.go(`/haberler/${slug}/`);
  await visible(visitor.page.getByRole("heading", { level: 1, name: NEWS_TITLE }));
  if (await visitor.page.getByText("Haber için teşekkürler").count()) throw new Error("onaysız haber yorumu ziyaretçiye görünüyor");
  // The admin approves it in Blog → Yorumlar, where it is marked as a news comment.
  await go("/yonetim/blog/?sekme=yorumlar");
  const commentRow = page.locator("article", { hasText: "Haber için teşekkürler" });
  await visible(commentRow.getByText("Haber", { exact: true }));
  await visible(commentRow.getByText(NEWS_TITLE));
  await shotBoth(page, "panel-yorumlar-haber");
  await commentRow.getByRole("button", { name: "Yayımla" }).click();
  await visible(page.getByText("Yorum yayımlandı"));
  await visitor.go(`/haberler/${slug}/`);
  await visible(visitor.page.getByText("Haber için teşekkürler"));
  await visible(visitor.page.getByText("Satıcı K."));

  // The writer sends the maker's image: it shows on the card and the page, credited.
  const image = await fetch(`${BASE}/api/?r=news/image&${new URLSearchParams({ slug, credit: "NVIDIA", source: "https://www.nvidia.com/tr-tr/geforce/" })}`, {
    method: "POST",
    headers: { "content-type": "image/webp", "x-kurozen": "1", "x-news-key": key },
    body: readFileSync(path.join(root, "public", "kategoriler", "ekran-karti.webp")),
  }).then((response) => response.json());
  if (!image.image?.id) throw new Error(`görsel yüklenmedi: ${JSON.stringify(image)}`);
  await visitor.go("/blog/?tur=haberler");
  await visible(visitor.page.locator("article", { hasText: NEWS_TITLE }).locator("img[src*='photos%2Fget']"));
  if (!(await imagesLoaded(visitor.page, "main"))) throw new Error("haber kapağındaki görsel yüklenmedi");
  await visitor.go(`/haberler/${slug}/`);
  await visible(visitor.page.getByText("Görsel: NVIDIA"));
  await shotBoth(visitor.page, "haber-sayfasi");
  // The panel shows the counts and takes the image off.
  await go("/yonetim/haberler/");
  const newsRow = page.locator("li", { hasText: NEWS_TITLE });
  await visible(newsRow.getByText("1 beğenmeme"));
  await visible(newsRow.getByText("1 yorum"));
  await visible(newsRow.getByText("Görsel: NVIDIA"));
  await newsRow.getByRole("button", { name: `Görseli kaldır: ${NEWS_TITLE}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Görseli Kaldır" }).click();
  await visible(page.getByText("Görsel kaldırıldı"));
  await visitor.go(`/haberler/${slug}/`);
  await visible(visitor.page.getByRole("heading", { level: 1, name: NEWS_TITLE }));
  if (await visitor.page.getByText("Görsel: NVIDIA").count()) throw new Error("kaldırılan görsel hâlâ sayfada");

  // Mobile menu lists News&Blog.
  const phone = await open({ width: 390, height: 844 });
  await phone.go("/");
  await phone.page.getByRole("button", { name: "Menüyü aç" }).click();
  const mobileNav = phone.page.getByRole("navigation", { name: "Mobil menü" });
  await visible(mobileNav.getByRole("link", { name: "News&Blog", exact: true }));
  if ((await mobileNav.getByRole("link", { name: "KurozenNews", exact: true }).count()) > 0) throw new Error("mobil menüde ayrı KurozenNews kaldı");
  await phone.context.close();

  // The admin hides it: gone from the site.
  await page.getByRole("button", { name: `Gizle: ${NEWS_TITLE}` }).click();
  await visible(page.getByText("Haber gizlendi"));
  await visitor.go("/blog/?tur=haberler");
  await visible(visitor.page.getByText("İlk haberler yolda"));
});

await step("Hesap silme: 10 sn sayaç, kod e-postayla gelir, hesap silinir, aynı adrese 'hesap bulunamadı' gider", async () => {
  const GONE = "silinecek@ornek.com";
  const { context, page, go } = await open({ width: 390, height: 844 });
  await go("/kayit/");
  await page.getByLabel("Ad soyad").fill("Silinecek Kişi");
  await page.getByLabel("E-posta adresin").fill(GONE);
  await page.getByLabel("Cep telefonu numaran").fill("0536 444 55 66");
  await page.getByRole("checkbox", { name: /Kullanım koşullarını/ }).check();
  let before = smtp.messages.length;
  await page.getByRole("button", { name: "Doğrulama kodu gönder" }).click();
  await page.getByLabel("Doğrulama kodu").fill(await mailedCode(page, GONE, before));
  await page.getByRole("button", { name: "Doğrula ve hesabı aç" }).click();
  await page.waitForURL(/\/hesabim\//);

  await page.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }).click();
  const dialog = page.getByRole("dialog", { name: "Hesabını kalıcı olarak sil" });
  await visible(dialog.getByText(/adın, e-posta adresin ve telefon numaran silinir/));
  const send = dialog.getByRole("button", { name: /Silme kodunu gönder/ });
  if (!(await send.isDisabled())) throw new Error("sayaç sırasında gönder butonu etkin");
  await visible(dialog.getByRole("button", { name: "Silme kodunu gönder (10)" }));
  await shotBoth(page, "hesap-silme-sayac", dialog);
  await page.waitForTimeout(10500);
  if (await send.isDisabled()) throw new Error("10 saniye sonra gönder butonu hâlâ kapalı");
  before = smtp.messages.length;
  await send.click();
  const code = await mailedCode(page, GONE, before);
  const mail = smtp.messages.slice(before).find((m) => m.to.includes(GONE));
  if (!/hesap silme kodun/i.test(decodeParts(mail.data).text + mail.data)) throw new Error("silme e-postası beklenen içerikte değil");
  await dialog.getByLabel("Silme kodu").fill(code);
  await shotBoth(page, "hesap-silme-kod", dialog);
  await dialog.getByRole("button", { name: "Hesabımı sil" }).click();
  await page.waitForURL(`${BASE}/`);
  await visible(page.getByText("Hesabın silindi"));
  const me = await page.evaluate(() => fetch("/api/?r=customer/me").then((r) => r.json()));
  if (me.customer) throw new Error("silinen hesabın oturumu sürüyor");

  await go("/giris/");
  before = smtp.messages.length;
  await page.getByLabel("E-posta adresin").fill(GONE);
  await page.getByRole("button", { name: "Giriş kodu gönder" }).click();
  for (let i = 0; i < 40 && !smtp.messages.slice(before).some((m) => m.to.includes(GONE)); i++) await page.waitForTimeout(250);
  const missing = smtp.messages.slice(before).find((m) => m.to.includes(GONE));
  if (!missing || !decodeParts(missing.data).text.includes("/kayit/")) throw new Error("silinen adrese 'hesap bulunamadı' e-postası gitmedi");
  await context.close();
});

await step("Yönetici ilanı siler, ziyaretçiden kalkar", async () => {
  const { page, go } = admin;
  await go("/yonetim/ilanlar/");
  const row = page.locator("[data-listing]", { hasText: LISTING }).filter({ visible: true }).first();
  await row.getByRole("button", { name: /sil/i }).click();
  await page.getByRole("dialog").getByRole("button", { name: /sil/i }).last().click();
  await saved(page);
  await visitor.go("/ilanlar/");
  await visible(visitor.page.getByText("0 ilan", { exact: true }));
  const html = await sharePage(listingId);
  if (html.includes(LISTING)) throw new Error("silinen ilan önizlemede görünüyor");
});

await step("Panel Müşteriler: liste, sayaçlar, geçmiş; silinen müşterinin teklifi açılır; yasakla ve kaldır", async () => {
  // A customer signs up, leaves an offer, then deletes the account.
  const OLD = "eski@ornek.com";
  const gone = await open();
  await gone.go("/kayit/");
  await gone.page.getByLabel("Ad soyad").fill("Eski Müşteri");
  await gone.page.getByLabel("E-posta adresin").fill(OLD);
  await gone.page.getByLabel("Cep telefonu numaran").fill("0537 555 66 77");
  await gone.page.getByRole("checkbox", { name: /Kullanım koşullarını/ }).check();
  let before = smtp.messages.length;
  await gone.page.getByRole("button", { name: "Doğrulama kodu gönder" }).click();
  await gone.page.getByLabel("Doğrulama kodu").fill(await mailedCode(gone.page, OLD, before));
  await gone.page.getByRole("button", { name: "Doğrula ve hesabı aç" }).click();
  await gone.page.waitForURL(/\/hesabim\//);
  const post = (route, body) =>
    gone.page.evaluate(
      ([r, b]) => fetch(`/api/?r=${r}`, { method: "POST", headers: { "content-type": "application/json", "x-kurozen": "1" }, body: JSON.stringify(b) }).then((x) => x.json()),
      [route, body],
    );
  const photo = await gone.page.evaluate(async () => {
    const bytes = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    return fetch("/api/?r=photos/upload", { method: "POST", headers: { "content-type": "image/png", "x-kurozen": "1" }, body: bytes }).then((x) => x.json());
  });
  const fields = {
    title: "Eski Müşteri Sistemi", cpu: "Ryzen 5 5600", gpu: "RTX 3060", ram: "16 GB", storage: "1 TB NVMe", motherboard: "",
    psu: "", caseAndOther: "", usage: "Günlük oyun", knownIssues: "", hasBox: false, hasInvoice: false, accessories: "",
    expectedPrice: "25.000", description: "",
  };
  const created = await post("offers/create", { phone: "", fields, photos: [photo] });
  if (!created.offer?.id) throw new Error(`teklif oluşmadı: ${JSON.stringify(created)}`);
  before = smtp.messages.length;
  await post("customer/delete-code", {});
  const deleted = await post("customer/delete", { code: await mailedCode(gone.page, OLD, before) });
  if (deleted.result !== "deleted") throw new Error(`hesap silinmedi: ${JSON.stringify(deleted)}`);
  await gone.context.close();

  const { page, go } = admin;
  await go("/yonetim/musteriler/");
  await visible(page.getByRole("heading", { name: "Müşteriler" }));
  const stat = (name) => page.locator(`[data-stat="${name}"]`).innerText();
  if ((await stat("deleted")).trim() !== "2") throw new Error(`silinmiş sayacı ${await stat("deleted")}`);
  if ((await stat("total")).trim() !== "1") throw new Error(`toplam sayacı ${await stat("total")}`);
  await visible(page.getByText(SELLER_EMAIL));
  if (await page.getByText(OLD).count()) throw new Error("silinen adres listede görünüyor");
  await shotBoth(page, "musteriler", page.locator("main"));
  await page.getByRole("group", { name: "Duruma göre" }).getByRole("button", { name: /Silinmiş/ }).click();
  await visible(page.getByText("Silinmiş hesap").first());
  if (await page.getByText(SELLER_EMAIL).count()) throw new Error("Silinmiş sekmesinde etkin müşteri var");
  await page.getByRole("group", { name: "Duruma göre" }).getByRole("button", { name: /Tümü/ }).click();

  await page.getByRole("link", { name: /Satıcı Kişi/ }).first().click();
  await page.waitForURL(/\/yonetim\/musteriler\/\?id=\d+/);
  await visible(page.getByRole("heading", { name: "Satıcı Kişi" }));
  await visible(page.getByRole("link", { name: new RegExp(TITLE) }));
  await shotBoth(page, "musteri-detay", page.locator("main"));

  // The anonymized offer still opens in the panel (no name, no number).
  await go(`/yonetim/teklif/?id=${created.offer.id}`);
  await visible(page.getByText("Eski Müşteri Sistemi").first());

  // Ban: the seller's open page falls back to sign-in; lifting it lets them sign in again.
  await go("/yonetim/musteriler/");
  await page.getByRole("link", { name: /Satıcı Kişi/ }).first().click();
  await page.getByRole("button", { name: "Yasakla" }).click();
  const confirm = page.getByRole("dialog", { name: /yasakla/i });
  await visible(confirm.getByText(/e-posta adresi ve telefon numarası/));
  await confirm.getByRole("button", { name: "Yasakla" }).click();
  await visible(page.getByText("Yasaklı", { exact: true }).first());
  await seller.go("/hesabim/");
  await visible(seller.page.getByRole("heading", { name: "Hesabını görmek için giriş yap" }));
  await page.getByRole("button", { name: "Yasağı kaldır" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yasağı kaldır" }).click();
  await visible(page.getByText("Etkin", { exact: true }).first());

  // IP block options carry the shared-address warning.
  await page.getByRole("button", { name: "IP'yi engelle" }).click();
  const block = page.getByRole("dialog", { name: /IP/ });
  await visible(block.getByText(/Aynı IP'yi başka müşteriler de paylaşıyor olabilir/));
  for (const option of ["1 gün", "7 gün", "30 gün", "Süresiz"]) await visible(block.getByRole("radio", { name: option }));
  await block.getByRole("button", { name: "Vazgeç" }).click();
});

await browser.close();
await smtp.close();
const failed = results.filter((result) => !result.ok);
if (consoleErrors.length) console.log(`\nKonsol hataları:\n${consoleErrors.join("\n")}`);
console.log(`\n${results.length - failed.length}/${results.length} adım geçti.`);
process.exit(failed.length || consoleErrors.length ? 1 : 0);
