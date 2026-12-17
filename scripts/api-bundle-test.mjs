/**
 * "Birlikte almak istiyorum": one interest for 2-5 listings, the package price from the panel, the e-mails on both
 * sides and what the customer sees. Fresh, empty database with the e-mail test config.php.
 *
 *   php -S 127.0.0.1:8090 -t out scripts/php-router.php
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-bundle-test.mjs
 *
 * Never point this at the live site: it runs setup and writes records.
 */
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
await ali.call("auth/profile", { body: { email: "panel@kurozen.tr", notify: true } });

const signUp = async (email, name, phone) => {
  const who = browser();
  await who.call("customer/register", { body: { name, email, phone, terms: true } });
  await wait(200);
  await who.call("customer/verify", { body: { email, code: codeIn(lastTo(email)) } });
  return who;
};
const anon = browser();

const sync = async (kind, id, data) => {
  const versions = (await ali.call("admin/snapshot")).data.versions;
  const result = await ali.call("admin/sync", { body: { changes: [{ kind, id, op: "put", base: versions[`${kind}:${id}`] ?? null, data }] } });
  await wait(400);
  return result;
};
const stored = async (plural, id) => (await ali.call("admin/snapshot")).data[plural].find((item) => item.id === id);
const listingBase = (id, extra = {}) => ({
  id, title: `Test ${id}`, category: "ekran-karti", condition: "iyi", price: 15000, summary: "", description: "",
  specs: [], photos: [], status: "yayinda", featured: false, isSample: false,
  createdAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: new Date().toISOString(), soldAt: null, ...extra,
});
await sync("listing", "b1", listingBase("b1", { title: "RTX 3060 12GB", price: 9000 }));
await sync("listing", "b2", listingBase("b2", { title: "Ryzen 5 5600", category: "islemci", price: 3500 }));
await sync("listing", "b3", listingBase("b3", { title: "B550 anakart", category: "anakart", price: 2500 }));
await sync("listing", "b4", listingBase("b4", { status: "taslak" }));
await sync("listing", "b5", listingBase("b5", { title: "Kingston 16 GB", category: "ram", status: "rezerve" }));
for (const id of ["b6", "b7", "b8"]) await sync("listing", id, listingBase(id));

const ayse = await signUp("ayse@ornek.com", "Ayşe Yılmaz", "5321112233");
const send = (who, listingIds, extra = {}) =>
  who.call("interests/create", { body: { listingIds, name: "Ayşe", phone: "5321112233", message: "Hepsini alırım", ...extra } });

/* ------------------------------- Sending ------------------------------- */

check("tek ilanla birlikte alım 422", (await send(ayse, ["b1"])).status === 422);
check("aynı ilan iki kez sayılmaz", (await send(ayse, ["b1", "b1"])).status === 422);
check("en fazla 5 ilan", (await send(ayse, ["b1", "b2", "b3", "b6", "b7", "b8"])).status === 422);
check("liste olmayan değer 422", (await send(ayse, "b1,b2")).status === 422);
check("taslak ilan 404", (await send(ayse, ["b1", "b4"])).status === 404);
check("olmayan ilan 404", (await send(ayse, ["b1", "yok"])).status === 404);
const reserved = await send(ayse, ["b1", "b5"]);
check("rezerve ilan 409, adıyla", reserved.status === 409 && reserved.data?.error?.includes("Kingston 16 GB"), JSON.stringify(reserved.data));
check("geçersiz telefon 422", (await send(ayse, ["b1", "b2"], { phone: "123" })).status === 422);

const mailsBefore = smtp.messages.length;
const created = await send(ayse, ["b1", "b2", "b3"]);
const interest = created.data?.interest;
check("birlikte alım isteği kaydolur", created.status === 200 && interest?.listingId === "b1" && interest?.bundle?.length === 3, JSON.stringify(created.data));
check("ilanların adı ve fiyatı o anki haliyle saklanır", interest?.bundle?.map((item) => `${item.listingId}:${item.title}:${item.price}`).join("|") === "b1:RTX 3060 12GB:9000|b2:Ryzen 5 5600:3500|b3:B550 anakart:2500", JSON.stringify(interest?.bundle));
check("kısa başlık ilk iki ilanı ve kalan sayısını söyler", interest?.listingTitle === "RTX 3060 12GB + Ryzen 5 5600 + 1 ilan daha", interest?.listingTitle);
check("hesaba bağlı", created.data?.email?.status === "account");
await wait(600);
const newMails = smtp.messages.slice(mailsBefore);
const adminMail = newMails.find((m) => m.to.includes("panel@kurozen.tr"));
check("yöneticiye 'Birlikte alım isteği' e-postası, toplamla", adminMail && decodeSubject(adminMail.data) === "Birlikte alım isteği: 3 ilan" && decodeParts(adminMail.data).text.includes("₺15.000"), newMails.map((m) => decodeSubject(m.data)).join(" | "));
const customerMail = newMails.find((m) => m.to.includes("ayse@ornek.com"));
check("müşteriye 'isteğini aldık' e-postası, ödeme alınmaz notuyla", customerMail && decodeSubject(customerMail.data) === "Birlikte alma isteğini aldık: 3 ilan" && decodeParts(customerMail.data).text.includes("ödeme alınmaz"), customerMail ? decodeSubject(customerMail.data) : "yok");
check("müşteri e-postasında üç ilan da var", customerMail && ["RTX 3060 12GB", "Ryzen 5 5600", "B550 anakart"].every((title) => decodeParts(customerMail.data).text.includes(title)));

/* ------------------------------- Panel ------------------------------- */

const row = await stored("interests", interest.id);
check("panel isteği ilanlarıyla görür", row?.bundle?.length === 3 && row.phone === "5321112233");
const tampered = { ...row, bundle: [{ listingId: "b1", title: "Bedava", price: 1 }, { listingId: "b2", title: "x", price: 1 }], bundleQuote: { price: 14000, note: "Üçü birlikte 14.000", at: "2000-01-01T00:00:00Z" } };
const beforeQuote = smtp.messages.length;
check("paket fiyatı kaydolur", (await sync("interest", row.id, tampered)).status === 200);
const quoted = await stored("interests", row.id);
check("panel ilan listesini değiştiremez", quoted.bundle.length === 3 && quoted.bundle[0].title === "RTX 3060 12GB");
check("paket fiyatının zamanı sunucuda yazılır", quoted.bundleQuote.price === 14000 && quoted.bundleQuote.at !== "2000-01-01T00:00:00Z");
await wait(400);
const quoteMail = smtp.messages.slice(beforeQuote).find((m) => m.to.includes("ayse@ornek.com"));
const quoteText = quoteMail ? decodeParts(quoteMail.data).text : "";
check("müşteriye 'Paket fiyatımız' e-postası gider", quoteMail && decodeSubject(quoteMail.data) === "Paket fiyatımız: ₺14.000", quoteMail ? decodeSubject(quoteMail.data) : "yok");
check("e-postada not, ayrı ayrı toplam ve paket fiyatı var", quoteText.includes("Üçü birlikte 14.000") && quoteText.includes("₺15.000") && quoteText.includes("₺14.000"));

const quiet = smtp.messages.length;
await sync("interest", row.id, { ...(await stored("interests", row.id)), bundleQuote: { price: 14000, note: "Not değişti", at: "" } });
await sync("interest", row.id, { ...(await stored("interests", row.id)), handled: true });
await wait(400);
check("yalnızca not değişince ve işaretlenince e-posta gitmez", smtp.messages.length === quiet);
await sync("interest", row.id, { ...(await stored("interests", row.id)), bundleQuote: { price: 13500, note: "Son fiyat", at: "" } });
await wait(400);
check("fiyat değişince yeni e-posta gider", smtp.messages.slice(quiet).some((m) => decodeSubject(m.data) === "Paket fiyatımız: ₺13.500"));
check("geçersiz paket fiyatı 422", (await sync("interest", row.id, { ...(await stored("interests", row.id)), bundleQuote: { price: "13.000", note: "" } })).status === 422);
check("uzun not 422", (await sync("interest", row.id, { ...(await stored("interests", row.id)), bundleQuote: { price: 13000, note: "a".repeat(501) } })).status === 422);

const single = (await ayse.call("interests/create", { body: { listingId: "b6", name: "Ayşe", phone: "5321112233", message: "" } })).data.interest;
const singleRow = await stored("interests", single.id);
await sync("interest", single.id, { ...singleRow, bundle: [{ listingId: "b6", title: "x", price: 1 }, { listingId: "b7", title: "y", price: 1 }], bundleQuote: { price: 10, note: "" } });
const singleAfter = await stored("interests", single.id);
check("tek ilanlık bildirime panelden paket eklenemez", singleAfter.bundle === undefined && singleAfter.bundleQuote === undefined, JSON.stringify(singleAfter));

/* ------------------------------- Customer ------------------------------- */

const records = (await ayse.call("customer/records", { body: { offers: [], requests: [], interests: [], builds: [] } })).data;
const mine = records?.interests?.find((item) => item.id === interest.id);
check("Hesabım: müşteri ilanları ve paket fiyatını görür", mine?.bundle?.length === 3 && mine?.bundleQuote?.price === 13500 && mine?.bundleQuote?.note === "Son fiyat", JSON.stringify(mine));
check("Hesabım: telefon ve işaret görünmez", mine && mine.phone === undefined && mine.handled === undefined);
const settings = (await ali.call("admin/settings")).data;
check("bildirim merkezinde paket fiyatı olayı var", JSON.stringify(settings).includes("bundle-quote"));

await smtp.close();
console.log(failures === 0 ? "\nBirlikte alım testleri geçti." : `\n${failures} test başarısız.`);
process.exit(failures === 0 ? 0 : 1);
