/**
 * Trust features of the PHP API (inspection report, device passport, sales, reviews, price data), against a fresh,
 * empty database and the e-mail test config.php (SMTP to 127.0.0.1:2525, served by this script).
 *
 *   php -S 127.0.0.1:8090 -t out
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-trust-test.mjs
 *
 * Never point this at the live site: it runs setup and writes records.
 */
import { decodeParts, decodeSubject, startFakeSmtp } from "./fake-smtp.mjs";

const BASE = process.env.API_BASE ?? "http://127.0.0.1:8090/api";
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
const mailsTo = (address) => smtp.messages.filter((m) => m.to.includes(address));
const lastTo = (address) => mailsTo(address).at(-1);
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

const sync = async (kind, id, data) => {
  const versions = (await ali.call("admin/snapshot")).data.versions;
  const result = await ali.call("admin/sync", { body: { changes: [{ kind, id, op: "put", base: versions[`${kind}:${id}`] ?? null, data }] } });
  await wait(300);
  return result;
};
const stored = async (plural, id) => (await ali.call("admin/snapshot")).data[plural].find((item) => item.id === id);


const photoOf = async () => (await ali.upload(PNG, "&scope=listing")).data;
const anon = browser();
const photoStatus = async (id) => (await fetch(`${BASE}/?r=photos/get&id=${id}`)).status;
const today = new Date().toISOString().slice(0, 10);
const listingBase = (id, extra = {}) => ({
  id, title: `Test ${id}`, category: "ekran-karti", condition: "iyi", price: 15000, summary: "", description: "",
  specs: [], photos: [], status: "yayinda", featured: false, isSample: false,
  createdAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: new Date().toISOString(), soldAt: null, ...extra,
});
const item = (over = {}) => ({ id: "stres", label: "Stres testi (30 dk)", result: "ok", value: "Sorunsuz", ...over });
const report = (over = {}) => ({ checkedAt: today, checkedBy: "Ali Eren", items: [item()], photos: [], ...over });

// ---- Inspection report
const tomorrow = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
check("gelecek tarihli rapor reddedilir", (await sync("listing", "r1", listingBase("r1", { inspection: report({ checkedAt: tomorrow }) }))).status === 422);
check("geçersiz sonuç reddedilir", (await sync("listing", "r1", listingBase("r1", { inspection: report({ items: [item({ result: "harika" })] }) }))).status === 422);
const many = Array.from({ length: 41 }, (_, i) => item({ id: `m${i}` }));
check("41 madde reddedilir", (await sync("listing", "r1", listingBase("r1", { inspection: report({ items: many }) }))).status === 422);
check("garanti günü 400 reddedilir", (await sync("listing", "r1", listingBase("r1", { kzWarrantyDays: 400 }))).status === 422);

const shot = await photoOf();
const sneaky = await sync("listing", "r1", listingBase("r1", { kzWarrantyDays: 30, inspection: report({ photos: [{ kind: "server", id: shot.id, alt: "x".repeat(300), key: "gizli-anahtar" }] }) }));
const sneakyPub = (await anon.call("data/public")).data.listings.find((l) => l.id === "r1");
check("rapor fotoğrafı yalnızca bilinen alanlarla saklanır", sneaky.status === 200 && !JSON.stringify(sneakyPub).includes("gizli-anahtar") && sneakyPub?.inspection?.photos?.[0]?.alt?.length <= 120, JSON.stringify(sneakyPub?.inspection?.photos));
check("dış adresli rapor fotoğrafı reddedilir", (await sync("listing", "r1", listingBase("r1", { inspection: report({ photos: [{ kind: "url", src: "https://kotu.example/x.png", alt: "" }] }) }))).status === 422);
const ok = await sync("listing", "r1", listingBase("r1", { kzWarrantyDays: 30, inspection: report({ photos: [{ kind: "server", id: shot.id, alt: "test" }], summary: "Temiz kart" }) }));
check("geçerli rapor kaydolur", ok.status === 200, JSON.stringify(ok.data));
const pub = (await anon.call("data/public")).data.listings.find((l) => l.id === "r1");
check("rapor ve garanti herkese açık ilanda", pub?.inspection?.items?.[0]?.value === "Sorunsuz" && pub?.kzWarrantyDays === 30 && pub?.inspection?.summary === "Temiz kart", JSON.stringify(pub));
check("rapor fotoğrafı herkese açık", (await photoStatus(shot.id)) === 200);
await sync("listing", "r1", listingBase("r1", { kzWarrantyDays: 30, inspection: report() }));
check("rapordan çıkan fotoğraf serbest kalır", (await photoStatus(shot.id)) === 404);

// ---- Device record and passport
check("yöneticisiz cihaz kaydı okunamaz", (await anon.call("admin/device&id=r1")).status === 401);
check("yöneticisiz cihaz kaydı yazılamaz", (await anon.call("admin/device", { body: { listingId: "r1", serial: "X" } })).status === 401);
check("geçersiz seri no reddedilir", (await ali.call("admin/device", { body: { listingId: "r1", serial: "<script>" } })).status === 422);
check("olmayan ilana cihaz yazılamaz", (await ali.call("admin/device", { body: { listingId: "yok", serial: "ABC-1" } })).status === 404);

// An older listing of the same card, sold, then the card comes back.
const soldAt = new Date(Date.now() - 20 * 86400000).toISOString();
await sync("listing", "r0", listingBase("r0", { status: "satildi", soldAt, createdAt: new Date(Date.now() - 40 * 86400000).toISOString() }));
const d0 = await ali.call("admin/device", { body: { listingId: "r0", serial: "ABC-1234", acquiredAt: "2026-10-01", notes: "Ali'den alındı" } });
check("cihaz kaydı yazılır", d0.status === 200 && d0.data?.device?.serial === "ABC-1234", JSON.stringify(d0.data));
await ali.call("admin/device", { body: { listingId: "r1", serial: " abc-1234 ", acquiredAt: today } });
const dev = (await ali.call("admin/device&id=r1")).data;
check("aynı seri no başka ilanda bulunur", dev?.duplicates?.length === 1 && dev.duplicates[0].listingId === "r0" && dev.duplicates[0].status === "satildi", JSON.stringify(dev));

const everything = JSON.stringify((await anon.call("data/public")).data);
check("seri no ve not herkese açık veride yok", !/1234/.test(everything.replace(/r1|r0/g, "")) && !everything.includes("Ali'den"));

const pass = await anon.call("passport/view&id=r1");
check("pasaport yalnızca son 4 haneyi verir", pass.status === 200 && pass.data?.serialTail === "1234" && !JSON.stringify(pass.data).includes("ABC") && !JSON.stringify(pass.data).includes("Ali'den"), JSON.stringify(pass.data));
const types = pass.data?.events?.map((e) => e.type) ?? [];
check("pasaport: geri dönen cihaz tek olay, ilana çıkış alıştan ve kontrolden önce olamaz", JSON.stringify(types) === JSON.stringify(["listed", "sold", "returned", "inspected", "listed"]), JSON.stringify(pass.data?.events));
check("eski ilanın olayları başlığıyla, yenininkiler başlıksız", pass.data?.events?.[0]?.title === "Test r0" && pass.data?.events?.[0]?.listingId === "r0" && pass.data?.events?.[4]?.listingId === undefined, JSON.stringify(pass.data?.events));
const dayAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
await sync("listing", "r5", listingBase("r5", { createdAt: new Date(Date.now() - 5 * 86400000).toISOString(), inspection: report({ checkedAt: dayAgo(1) }) }));
await ali.call("admin/device", { body: { listingId: "r5", serial: "AB12", acquiredAt: dayAgo(2) } });
const fresh = (await anon.call("passport/view&id=r5")).data;
check("taslak olarak erken açılan ilan: alındı → kontrol → ilana çıktı", JSON.stringify(fresh?.events?.map((e) => e.type)) === JSON.stringify(["acquired", "inspected", "listed"]), JSON.stringify(fresh?.events));
check("kısa seri numarası hiç gösterilmez", fresh?.serialTail === null, JSON.stringify(fresh));
check("pasaportta garanti günü", pass.data?.warrantyDays === 30);
await sync("listing", "taslak", listingBase("taslak", { status: "taslak" }));
check("yayında olmayan ilanın pasaportu 404", (await anon.call("passport/view&id=taslak")).status === 404);
check("bilinmeyen ilanın pasaportu 404", (await anon.call("passport/view&id=yok")).status === 404);

const cleared = await ali.call("admin/device", { body: { listingId: "r1", serial: "" } });
check("seri no boşaltılınca cihaz kaydı silinir", cleared.status === 200 && cleared.data?.device === null && (await anon.call("passport/view&id=r1")).data?.serialTail === null);

await smtp.close();
console.log(failures ? `\n${failures} kontrol başarısız.` : "\nTüm güven kontrolleri geçti.");
process.exit(failures ? 1 : 0);
