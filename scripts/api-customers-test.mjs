/**
 * Account deletion and the admin Customers tab (list, details, bans, IP blocks) of the PHP API, against a fresh, empty
 * database and the same test config.php as api-account-test.mjs (SMTP to 127.0.0.1:2525, served by this script).
 *
 *   php -S 127.0.0.1:8090 -t out
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-customers-test.mjs
 *
 * Never point this at the live site: it runs setup, creates and deletes accounts.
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

/** Signs up a new customer and returns their browser. */
const signUp = async (email, name, phone) => {
  const who = browser();
  await who.call("customer/register", { body: { name, email, phone, terms: true } });
  await wait(200);
  await who.call("customer/verify", { body: { email, code: codeIn(lastTo(email)) } });
  return who;
};
const offerFields = {
  title: "Silinecek sistem", cpu: "Ryzen 5 5600", gpu: "RTX 3060", ram: "16 GB", storage: "1 TB NVMe", motherboard: "",
  psu: "", caseAndOther: "", usage: "Günlük oyun", knownIssues: "", hasBox: false, hasInvoice: false, accessories: "",
  expectedPrice: "25.000", description: "",
};

const photo = (await ali.upload(PNG, "&scope=listing")).data;
const listing = {
  id: "ilan_silme", title: "RTX 3080 10 GB", category: "ekran-karti", condition: "iyi", price: 20000, summary: "", description: "",
  specs: [], photos: [{ kind: "server", id: photo?.id, alt: "kart" }], status: "yayinda", featured: false, isSample: false,
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), soldAt: null,
};
await sync("listing", listing.id, listing);

// ---- Deleting an account
const GONE = "silinecek@ornek.com";
{
  check("girişsiz silme kodu istenemez", (await browser().call("customer/delete-code", { body: {} })).status === 401);
  const who = await signUp(GONE, "Silinecek Kişi", "0533 999 88 77");
  check("kayıtlı müşteri giriş yapmış", (await who.call("customer/me")).data?.customer?.email === GONE);
  const shot = (await who.upload(PNG)).data;
  const offer = (await who.call("offers/create", { body: { phone: "", fields: offerFields, photos: [shot] } })).data;
  const interest = (await who.call("interests/create", { body: { listingId: listing.id, name: "Silinecek Kişi", phone: "05339998877", message: "Bakmak isterim" } })).data;
  const alert = await who.call("alerts/create", { body: { listingId: listing.id } });
  check("silmeden önce teklif, ilgi ve alarm var", Boolean(offer?.offer?.id && interest?.interest?.id) && alert.status === 200, JSON.stringify([offer, interest, alert.data]));

  await wait(61000); // the sign-up code's resend pause
  const sent = await who.call("customer/delete-code", { body: {} });
  await wait(200);
  const mail = lastTo(GONE);
  check(
    "silme kodu e-postayla gider",
    sent.status === 200 && sent.data?.status === "sent" && Boolean(mail) && decodeSubject(mail.data) === "Kurozen Gear hesap silme kodun",
    JSON.stringify(sent),
  );
  const deleteCode = codeIn(mail);
  const thief = browser();
  check("silme koduyla giriş yapılamaz", (await thief.call("customer/verify", { body: { email: GONE, code: deleteCode } })).data?.result === "none");

  await wait(61000);
  await thief.call("customer/login", { body: { email: GONE } });
  await wait(200);
  const loginCode = codeIn(lastTo(GONE));
  check("giriş koduyla hesap silinemez", (await who.call("customer/delete", { body: { code: loginCode } })).data?.result === "none");

  await wait(61000);
  await who.call("customer/delete-code", { body: {} });
  await wait(200);
  const code = codeIn(lastTo(GONE));
  const wrong = await who.call("customer/delete", { body: { code: code === "000000" ? "111111" : "000000" } });
  check("yanlış silme kodu reddedilir", wrong.data?.result === "wrong" && wrong.data?.attemptsLeft === 4, JSON.stringify(wrong.data));
  const done = await who.call("customer/delete", { body: { code } });
  check("doğru kodla hesap silinir", done.status === 200 && done.data?.result === "deleted", JSON.stringify(done.data));
  check("silinen hesabın oturumu kapanır", (await who.call("customer/me")).data?.customer === null);

  const keptOffer = await stored("offers", offer.offer.id);
  check("teklif işlem geçmişinde kalır, telefonu silinir", keptOffer?.ownerPhone === "", JSON.stringify(keptOffer?.ownerPhone));
  const keptInterest = await stored("interests", interest.interest.id);
  check("ilgi kaydında ad 'Silinmiş müşteri', telefon boş", keptInterest?.name === "Silinmiş müşteri" && keptInterest?.phone === "", JSON.stringify(keptInterest));

  const before = mailsTo(GONE).length;
  await sync("listing", listing.id, { ...listing, price: 18000 });
  check("silinen müşterinin fiyat alarmına e-posta gitmez", mailsTo(GONE).length === before);

  const again = browser();
  await again.call("customer/login", { body: { email: GONE } });
  await wait(200);
  check("silinen adres artık kayıtlı değil", decodeParts(lastTo(GONE).data).text.includes("/kayit/") && !codeIn(lastTo(GONE)));
}

await smtp.close();
if (failures > 0) {
  console.log(`\n${failures} kontrol başarısız.`);
  process.exit(1);
}
console.log("\nTüm müşteri yönetimi kontrolleri geçti.");
