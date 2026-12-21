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
const ADMIN_MAIL = "yonetici@ornek.com";
await ali.call("auth/password", { body: { current: "GeciciSifre-123", next: "AliYeniSifre-2027" } });
await ali.call("auth/profile", { body: { email: ADMIN_MAIL, notify: true } });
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
    sent.status === 200 && sent.data?.status === "sent" && Boolean(mail) && /^Hesap silme kodun: \d{6}$/.test(decodeSubject(mail.data)),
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
  await wait(300);
  const deletedMail = mailsTo(ADMIN_MAIL).find((m) => decodeSubject(m.data) === "Bir müşteri hesabını sildi");
  check("hesap silme yöneticiye e-postayla bildirilir, müşterinin adresi yazmaz", Boolean(deletedMail) && !decodeParts(deletedMail.data).text.includes(GONE), JSON.stringify(mailsTo(ADMIN_MAIL).map((m) => decodeSubject(m.data))));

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

// ---- Admin: the Customers tab
{
  check("yöneticisiz müşteri listesi açılmaz", (await browser().call("admin/customers")).status === 401);
  const BUYER = "alici@ornek.com";
  const buyer = await signUp(BUYER, "Alıcı Kişi", "0534 111 22 33");
  await buyer.call("interests/create", { body: { listingId: listing.id, name: "Alıcı Kişi", phone: "05341112233", message: "" } });
  await buyer.call("alerts/create", { body: { listingId: listing.id } });
  const list = (await ali.call("admin/customers")).data;
  const row = list?.customers?.find((c) => c.email === BUYER);
  check("kayıtlı müşteri listede, online ve bilgileriyle", row?.online === true && row?.status === "active" && row?.phone === "5341112233" && row?.name === "Alıcı Kişi", JSON.stringify(row));
  const gone = list?.customers?.filter((c) => c.status === "deleted") ?? [];
  check("silinen hesap listede adsız, adressiz", gone.length === 1 && gone[0].email === null && gone[0].name === "" && gone[0].online === false && typeof gone[0].deletedAt === "string" && row?.deletedAt === null, JSON.stringify(gone));
  check("silinen adres başka bir satırda kalmadı", !list?.customers?.some((c) => c.email === GONE));
  check("sayaçlar doğru", list?.counts?.total === 1 && list?.counts?.deleted === 1 && list?.counts?.online === 1 && list?.counts?.banned === 0, JSON.stringify(list?.counts));

  const detail = (await ali.call(`admin/customer&id=${row?.id}`)).data;
  const kinds = (detail?.records ?? []).map((r) => r.kind).sort();
  check("detayda ilgi ve alarm geçmişi", JSON.stringify(kinds) === JSON.stringify(["alert", "interest"]) && detail.records.every((r) => r.title === listing.title), JSON.stringify(detail?.records));
  check("bilinmeyen müşteri 404", (await ali.call("admin/customer&id=99999")).status === 404);

  // Started before the ban: a sign-up with the buyer's number (code already mailed) and another account.
  const pending = browser();
  await pending.call("customer/register", { body: { name: "Bekleyen Kişi", email: "bekleyen@ornek.com", phone: "0534 111 22 33", terms: true } });
  await wait(200);
  const pendingCode = codeIn(lastTo("bekleyen@ornek.com"));
  const other = await signUp("diger@ornek.com", "Diğer Kişi", "0538 777 88 99");

  const banned = await ali.call("admin/customer-ban", { body: { id: row?.id } });
  check("yasaklanan müşteri 'banned' olur", banned.data?.customer?.status === "banned", JSON.stringify(banned.data));
  check("yasaklananın açık oturumu biter", (await buyer.call("customer/me")).data?.customer === null);
  check("yasaklı adresle giriş istenemez", (await browser().call("customer/login", { body: { email: BUYER } })).status === 403);
  const sameNumber = await browser().call("customer/register", { body: { name: "Başka Ad", email: "baska@ornek.com", phone: "+90 534 111 22 33", terms: true } });
  check("yasaklı numarayla başka adresle kayıt olunamaz", sameNumber.status === 403, JSON.stringify(sameNumber));
  const late = await pending.call("customer/verify", { body: { email: "bekleyen@ornek.com", code: pendingCode } });
  check("yasaktan önce istenen kayıt kodu yasaklı numarayla hesap açmaz", late.status === 403, JSON.stringify(late));
  const swap = await other.call("customer/profile", { body: { name: "Diğer Kişi", phone: "+90 534 111 22 33" } });
  check("profilde telefon yasaklı numarayla değiştirilemez", swap.status === 403, JSON.stringify(swap));
  const keep = await other.call("customer/profile", { body: { name: "Diğer Kişi Yeni", phone: "0538 777 88 99" } });
  check("kendi numarasıyla profil kaydı sürer", keep.status === 200 && keep.data?.customer?.phone === "5387778899", JSON.stringify(keep));
  check("sayaçta yasaklı 1", (await ali.call("admin/customers")).data?.counts?.banned === 1);
  const unbanned = await ali.call("admin/customer-unban", { body: { id: row?.id } });
  check("yasak kalkınca durum 'active'", unbanned.data?.customer?.status === "active");
  const login = await browser().call("customer/login", { body: { email: BUYER } });
  check("yasak kalkınca giriş kodu istenebilir", login.status === 200 || login.status === 429, JSON.stringify(login));

  const again = await signUp("ip@ornek.com", "Ip Kişi", "0535 222 33 44");
  const ipRow = (await ali.call("admin/customers")).data?.customers?.find((c) => c.email === "ip@ornek.com");
  check("geçersiz engel süresi reddedilir", (await ali.call("admin/ip-block", { body: { id: ipRow?.id, days: 5 } })).status === 422);
  const blocked = await ali.call("admin/ip-block", { body: { id: ipRow?.id, days: 7 } });
  check("IP engeli kurulur", blocked.data?.customer?.ipBlocked === true, JSON.stringify(blocked.data));
  check("engelli IP'den müşteri isteği 403", (await again.call("customer/me")).status === 403);
  check("engelli IP'den herkese açık veri 403", (await browser().call("data/public")).status === 403);
  check("yönetici engelden etkilenmez", (await ali.call("admin/customers")).status === 200 && (await ali.call("data/public")).status === 200);
  const unblocked = await ali.call("admin/ip-unblock", { body: { id: ipRow?.id } });
  check("IP engeli kaldırılır", unblocked.data?.customer?.ipBlocked === false && (await again.call("customer/me")).status === 200);

  const audit = JSON.stringify((await ali.call("admin/audit")).data ?? {});
  check("işlem geçmişinde yasak ve IP engeli", ["customer-ban", "customer-unban", "ip-block", "ip-unblock", "customer-delete"].every((a) => audit.includes(a)));
}

await smtp.close();
if (failures > 0) {
  console.log(`\n${failures} kontrol başarısız.`);
  process.exit(1);
}
console.log("\nTüm müşteri yönetimi kontrolleri geçti.");
