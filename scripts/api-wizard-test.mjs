/**
 * PC Toplama Sihirbazı API: parts and game images from the panel, customers' saved builds, and a build request sent
 * with the wizard's parts. Fresh, empty database with the e-mail test config.php (accounts need e-mail).
 *
 *   php -S 127.0.0.1:8090 -t out scripts/php-router.php
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-wizard-test.mjs
 *
 * Never point this at the live site: it runs setup and writes records.
 */
import { execFileSync } from "node:child_process";
import { decodeParts, decodeSubject, startFakeSmtp } from "./fake-smtp.mjs";

const BASE = process.env.API_BASE ?? "http://127.0.0.1:8090/api";
const SITE = BASE.replace(/\/api$/, "");
const DB_PASS = process.env.DB_PASS;
if (!DB_PASS) {
  console.error("DB_PASS ortam değişkeni gerekli.");
  process.exit(1);
}

let failures = 0;
const check = (name, condition, detail = "") => {
  if (condition) console.log(`✓ ${name}`);
  else {
    failures += 1;
    console.log(`✗ ${name} ${detail}`);
  }
};

const browser = () => {
  const jar = new Map();
  const store = (response) => {
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(";");
      const [name, value] = pair.split("=");
      if (/expires=Thu, 01 Jan 1970|Max-Age=0/i.test(line) || value === "" || value === "deleted") jar.delete(name);
      else jar.set(name, value);
    }
  };
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const call = async (route, { body, method = body === undefined ? "GET" : "POST" } = {}) => {
    const response = await fetch(`${BASE}/?r=${route}`, {
      method,
      headers: { cookie: cookie(), ...(method === "POST" ? { "content-type": "application/json", "x-kurozen": "1" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    store(response);
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  const upload = async (bytes, query = "") => {
    const response = await fetch(`${BASE}/?r=photos/upload${query}`, {
      method: "POST",
      headers: { cookie: cookie(), "content-type": "image/png", "x-kurozen": "1" },
      body: bytes,
    });
    store(response);
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  return { call, upload };
};

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const smtp = await startFakeSmtp(2525);
const lastTo = (address) => smtp.messages.filter((m) => m.to.includes(address)).at(-1);
const codeIn = (msg) => (msg ? decodeParts(msg.data).text.match(/\b(\d{6})\b/)?.[1] : undefined);

await fetch(`${BASE}/setup.php`, {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ db_pass: DB_PASS, u1: "alierenconba", n1: "Ali Eren", p1: "GeciciSifre-123", r1: "GeciciSifre-123" }).toString(),
});
const ali = browser();
await ali.call("auth/login", { body: { username: "alierenconba", password: "GeciciSifre-123" } });
await ali.call("auth/password", { body: { current: "GeciciSifre-123", next: "AliYeniSifre-2027" } });
await ali.call("admin/mail-switch", { body: { on: true } });

const signUp = async (email, name, phone) => {
  const who = browser();
  await who.call("customer/register", { body: { name, email, phone, terms: true } });
  await wait(200);
  await who.call("customer/verify", { body: { email, code: codeIn(lastTo(email)) } });
  return who;
};
const anon = browser();


/* ----------------------------- Panel parts ----------------------------- */

const gpuPart = { slot: "gpu", name: "Sapphire Pulse RX 7700 XT", brand: "Sapphire", vram: 12, power: 245, equivalent: "radeon-rx-7700-xt" };
check("girişsiz parça eklenemez", (await anon.call("admin/pc-part", { body: { part: gpuPart } })).status === 401);
const added = await ali.call("admin/pc-part", { body: { part: gpuPart } });
check("panel ekran kartı ekler", added.status === 200 && added.data.part.id.startsWith("pp") && added.data.part.custom === true && added.data.part.equivalent === "radeon-rx-7700-xt", JSON.stringify(added.data));
check("benzer model olmadan ekran kartı 422", (await ali.call("admin/pc-part", { body: { part: { ...gpuPart, equivalent: undefined } } })).status === 422);
check("bilinmeyen soket 422", (await ali.call("admin/pc-part", { body: { part: { slot: "board", name: "X", brand: "", socket: "AM9", chipset: "B650", form: "ATX", memory: "DDR5" } } })).status === 422);
check("yazıyla sayı 422", (await ali.call("admin/pc-part", { body: { part: { ...gpuPart, vram: "12" } } })).status === 422);
const cooler = await ali.call("admin/pc-part", { body: { part: { slot: "cooler", name: "ID-Cooling SE-224-XTS", brand: "ID-Cooling", kind: "Hava", sockets: ["AM4", "AM5", "AM4"] } } });
check("soğutucu soketleri tekilleşir", cooler.status === 200 && JSON.stringify(cooler.data.part.sockets) === JSON.stringify(["AM4", "AM5"]), JSON.stringify(cooler.data));
const edited = await ali.call("admin/pc-part", { body: { part: { ...added.data.part, name: "Sapphire Pulse Radeon RX 7700 XT" } } });
check("parça düzenlenir", edited.status === 200 && edited.data.part.id === added.data.part.id && edited.data.part.name.startsWith("Sapphire Pulse Radeon"));
const catalog = (await anon.call("wizard/catalog")).data;
check("katalog herkese açık, panel parçalarıyla", catalog.parts.length === 2 && catalog.parts.some((p) => p.name === "Sapphire Pulse Radeon RX 7700 XT"), JSON.stringify(catalog));
await ali.call("admin/pc-part-delete", { body: { id: cooler.data.part.id } });
check("parça silinir", (await anon.call("wizard/catalog")).data.parts.length === 1);

/* ----------------------------- Game images ----------------------------- */

const image = (await ali.upload(PNG, "&scope=listing")).data;
check("girişsiz oyun görseli değiştirilemez", (await anon.call("admin/game-image", { body: { game: "cs2", photoId: image.id } })).status === 401);
const set = await ali.call("admin/game-image", { body: { game: "cs2", photoId: image.id } });
check("oyun görseli kaydedilir", set.status === 200 && set.data.games.cs2 === image.id, JSON.stringify(set.data));
check("katalogda oyun görseli", (await anon.call("wizard/catalog")).data.games.cs2 === image.id);
check("oyun görseli herkese açık", (await fetch(`${BASE}/?r=photos/get&id=${image.id}`)).status === 200);
check("geçersiz oyun anahtarı 422", (await ali.call("admin/game-image", { body: { game: "../x", photoId: image.id } })).status === 422);
const replacement = (await ali.upload(PNG, "&scope=listing")).data;
await ali.call("admin/game-image", { body: { game: "cs2", photoId: replacement.id } });
check("değiştirilen eski görsel silinir", (await fetch(`${BASE}/?r=photos/get&id=${image.id}`)).status === 404);
const cleared = await ali.call("admin/game-image", { body: { game: "cs2", photoId: null } });
check("görsel kaldırılınca isim kartına döner", cleared.status === 200 && cleared.data.games.cs2 === undefined && (await fetch(`${BASE}/?r=photos/get&id=${replacement.id}`)).status === 404);

/* ----------------------------- Game requirements ----------------------------- */

const reqs = {
  min: { cpu: "  Intel i5-8400 ", gpu: "", ram: "8 GB" },
  rec: { os: " " },
  note: "Yeni sezonla güncellendi.",
  source: { label: "Steam", url: "https://store.steampowered.com/app/730/" },
  checked: "2027-01",
};
check("girişsiz gereksinim değiştirilemez", (await anon.call("admin/game-requirements", { body: { game: "cs2", requirements: reqs } })).status === 401);
const savedReqs = await ali.call("admin/game-requirements", { body: { game: "cs2", requirements: reqs } });
check(
  "gereksinim kaydedilir, boş alanlar atılır",
  savedReqs.status === 200 &&
    JSON.stringify(savedReqs.data.requirements.cs2) ===
      JSON.stringify({ min: { cpu: "Intel i5-8400", ram: "8 GB" }, note: "Yeni sezonla güncellendi.", source: { label: "Steam", url: "https://store.steampowered.com/app/730/" }, checked: "2027-01" }),
  JSON.stringify(savedReqs.data),
);
check("katalogda gereksinimler herkese açık", (await anon.call("wizard/catalog")).data.requirements.cs2?.checked === "2027-01");
check("https olmayan kaynak 422", (await ali.call("admin/game-requirements", { body: { game: "cs2", requirements: { ...reqs, source: { label: "x", url: "javascript:alert(1)" } } } })).status === 422);
check("uzun alan 422", (await ali.call("admin/game-requirements", { body: { game: "cs2", requirements: { ...reqs, min: { cpu: "x".repeat(201) } } } })).status === 422);
check("bozuk tarih 422", (await ali.call("admin/game-requirements", { body: { game: "cs2", requirements: { ...reqs, checked: "dün" } } })).status === 422);
check("geçersiz oyun 422", (await ali.call("admin/game-requirements", { body: { game: "../x", requirements: reqs } })).status === 422);
const resetReqs = await ali.call("admin/game-requirements", { body: { game: "cs2", requirements: null } });
check("varsayılana dönülür", resetReqs.status === 200 && resetReqs.data.requirements.cs2 === undefined);

/* ----------------------------- Saved builds ----------------------------- */

const selection = { cpu: "amd-ryzen-5-5600", gpu: added.data.part.id, board: "msi-mag-b550-tomahawk" };
check("girişsiz kaydetme 401", (await anon.call("wizard/save", { body: { build: { name: "Oyun", selection } } })).status === 401);
const ayse = await signUp("ayse@ornek.com", "Ayşe Yılmaz", "5321112233");
const saved = await ayse.call("wizard/save", { body: { build: { name: "Oyun Sistemim", selection } } });
check("hesaba sistem kaydedilir", saved.status === 200 && saved.data.build.id && JSON.stringify(saved.data.build.selection) === JSON.stringify(selection), JSON.stringify(saved.data));
check("boş seçim 422", (await ayse.call("wizard/save", { body: { build: { name: "Boş", selection: {} } } })).status === 422);
check("bilinmeyen parça türü 422", (await ayse.call("wizard/save", { body: { build: { name: "X", selection: { motor: "v8" } } } })).status === 422);
check("adsız kayıt 422", (await ayse.call("wizard/save", { body: { build: { name: "", selection } } })).status === 422);
const renamed = await ayse.call("wizard/save", { body: { build: { id: saved.data.build.id, name: "Yeni Ad", selection: { ...selection, ram: "kingston-fury-beast-16gb-2x8gb-ddr4-3200" } } } });
check("kayıtlı sistem güncellenir", renamed.status === 200 && renamed.data.build.id === saved.data.build.id && renamed.data.build.name === "Yeni Ad" && renamed.data.build.createdAt === saved.data.build.createdAt);
const mine = (await ayse.call("wizard/builds")).data.builds;
check("kayıtlı sistemler listelenir", mine.length === 1 && mine[0].name === "Yeni Ad");
const mert = await signUp("mert@ornek.com", "Mert Kaya", "5321112244");
check("başkasının sistemi görünmez", (await mert.call("wizard/builds")).data.builds.length === 0);
check("başkasının sistemi değiştirilemez", (await mert.call("wizard/save", { body: { build: { id: saved.data.build.id, name: "Benim", selection } } })).status === 404);
check("başkasının sistemi silinemez", (await mert.call("wizard/delete", { body: { id: saved.data.build.id } })).status === 404);
for (let i = 1; i < 20; i++) await mert.call("wizard/save", { body: { build: { name: `Sistem ${i}`, selection } } });
const twentieth = await mert.call("wizard/save", { body: { build: { name: "Sistem 20", selection } } });
const overflow = await mert.call("wizard/save", { body: { build: { name: "Sistem 21", selection } } });
check("en fazla 20 sistem", twentieth.status === 200 && overflow.status === 422, `${twentieth.status} ${overflow.status}`);
check("kendi sistemini siler", (await mert.call("wizard/delete", { body: { id: twentieth.data.build.id } })).status === 200 && (await mert.call("wizard/builds")).data.builds.length === 19);

/* ---------------------- Build request with parts ---------------------- */

const request = { budget: 35000, usage: "oyun", apps: "", includeMonitor: false, includePeripherals: false, note: "", name: "Ayşe", phone: "5321112233" };
const parts = [
  { slot: "cpu", name: "AMD Ryzen 5 5600" },
  { slot: "gpu", name: "Sapphire Pulse Radeon RX 7700 XT" },
];
const wizardQuery = `cpu=amd-ryzen-5-5600&gpu=${added.data.part.id}`;
const sent = await ayse.call("builds/create", { body: { ...request, parts, wizard: wizardQuery } });
check("sistem talebi parçalarla gönderilir", sent.status === 200 && sent.data.build.parts?.length === 2 && sent.data.build.wizard === wizardQuery, JSON.stringify(sent.data));
check("11 parça 422", (await ayse.call("builds/create", { body: { ...request, parts: Array(11).fill(parts[0]) } })).status === 422);
check("uzun parça adı 422", (await ayse.call("builds/create", { body: { ...request, parts: [{ slot: "cpu", name: "x".repeat(121) }] } })).status === 422);
check("geçersiz sihirbaz adresi 422", (await ayse.call("builds/create", { body: { ...request, parts, wizard: "<script>" } })).status === 422);
check("parçasız talep eskisi gibi", (await ayse.call("builds/create", { body: request })).status === 200);
const snapshot = JSON.stringify((await ali.call("admin/snapshot")).data);
check("panel talepte parçaları görür", snapshot.includes("Sapphire Pulse Radeon RX 7700 XT") && snapshot.includes(wizardQuery));

/* --------------------------- Account deletion --------------------------- */

await ayse.call("customer/delete-code", { body: {} });
await wait(300);
await ayse.call("customer/delete", { body: { code: codeIn(lastTo("ayse@ornek.com")) } });
// Saved builds are on no panel screen; the local test database (root, no password) is read directly.
const leftBuilds = execFileSync("mysql", ["-uroot", "kurozen", "-N", "-e", "SELECT COUNT(*) FROM records WHERE kind = 'pc-build'"]).toString().trim();
check("silinen hesabın kayıtlı sistemleri kalkar, diğerininki kalır", leftBuilds === "19", leftBuilds);

await smtp.close();
console.log(failures ? `\n${failures} kontrol başarısız.` : "\nTüm sihirbaz kontrolleri geçti.");
process.exit(failures ? 1 : 0);
