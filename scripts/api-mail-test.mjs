/**
 * E-mail, customer contacts and the notification centre of the PHP API, against a fresh, empty database and a
 * test config.php with:
 *
 *   'sms'  => ['provider' => 'log', 'file' => '/tmp/…/sms.jsonl'],
 *   'mail' => ['transport' => 'smtp', 'host' => '127.0.0.1', 'port' => 2525, 'secure' => 'none',
 *              'user' => 'test', 'password' => 'test', 'from' => 'bildirim@kurozen.tr'],
 *
 * This script starts the fake SMTP server on port 2525 itself.
 *
 *   php -S 127.0.0.1:8090 -t out
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... SMS_LOG=/tmp/…/sms.jsonl node scripts/api-mail-test.mjs
 *
 * Never point this at the live site: it runs setup and creates accounts.
 */
import { existsSync, readFileSync } from "node:fs";
import { decodeParts, decodeSubject, headersOf, startFakeSmtp } from "./fake-smtp.mjs";

const BASE = process.env.API_BASE ?? "http://127.0.0.1:8090/api";
const DB_PASS = process.env.DB_PASS;
const SMS_LOG = process.env.SMS_LOG;
if (!DB_PASS || !SMS_LOG) {
  console.error("DB_PASS ve SMS_LOG ortam değişkenleri gerekli.");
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
  const upload = async (bytes) => {
    const response = await fetch(`${BASE}/?r=photos/upload`, {
      method: "POST",
      headers: { cookie: cookie(), "content-type": "image/png", "x-kurozen": "1" },
      body: bytes,
    });
    store(response);
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  return { call, upload, jar };
};

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const postSetup = (fields) =>
  fetch(`${BASE}/setup.php`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  }).then((r) => r.text());
const smsLines = () => (existsSync(SMS_LOG) ? readFileSync(SMS_LOG, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

let smtp = await startFakeSmtp(2525);
const lastMail = () => smtp.messages.at(-1);
const mailsTo = (address) => smtp.messages.filter((m) => m.to.includes(address));

await postSetup({ db_pass: DB_PASS, u1: "alierenconba", n1: "Ali Eren", p1: "GeciciSifre-123", r1: "GeciciSifre-123" });
const ali = browser();
await ali.call("auth/login", { body: { username: "alierenconba", password: "GeciciSifre-123" } });
await ali.call("auth/password", { body: { current: "GeciciSifre-123", next: "AliYeniSifre-2027" } });
check("yönetici profiline e-posta ekler", (await ali.call("auth/profile", { body: { email: "ali@ornek.com", notify: true } })).status === 200);

const customer = browser();
const stranger = browser();
const offerFields = {
  title: "Posta sistemi", cpu: "Ryzen 5 5600", gpu: "RTX 3060", ram: "16 GB", storage: "1 TB NVMe", motherboard: "",
  psu: "", caseAndOther: "", usage: "Günlük oyun", knownIssues: "", hasBox: false, hasInvoice: false, accessories: "",
  expectedPrice: "25.000", description: "",
};
const newOffer = async (who = customer, extra = {}) => {
  const photo = (await who.upload(PNG)).data;
  return who.call("offers/create", { body: { phone: "5321112233", fields: offerFields, photos: [photo], ...extra } });
};

// ---- Task 1: transport
{
  const created = await newOffer();
  await wait(300);
  const msg = mailsTo("ali@ornek.com").at(-1);
  check("yönetici e-postası SMTP ile gider", Boolean(msg) && msg.from === "bildirim@kurozen.tr" && msg.auth === "test:test", JSON.stringify(msg?.from));
  check("konu UTF-8 kodlu ve teklif numarasını içerir", Boolean(msg) && decodeSubject(msg.data).startsWith(`Yeni teklif: ${created.data?.offer?.number}`));
  check(
    "ileti metin + HTML",
    Boolean(msg) && /Content-Type: multipart\/alternative/.test(headersOf(msg.data)) && decodeParts(msg.data).text.includes("/yonetim/teklif/?id="),
  );

  const injected = await customer.call("requests/create", {
    body: { part: "Test\r\nBcc: kotu@ornek.com", category: "ekran-karti", maxBudget: null, note: "", name: "Ayşe", phone: "5321112233" },
  });
  await wait(300);
  const injectedMail = lastMail();
  check(
    "başlığa satır sonuyla başlık eklenemez",
    injected.status === 200 && Boolean(injectedMail) && !/\r?\nBcc:/i.test(headersOf(injectedMail.data)) && !injectedMail.to.includes("kotu@ornek.com"),
  );

  await smtp.close();
  const downOffer = await newOffer();
  check("SMTP kapalıyken teklif yine kaydedilir", downOffer.status === 200);
  const snapshot = (await ali.call("admin/snapshot")).data;
  check(
    "başarısız e-posta loglanır",
    snapshot.meta.notifications.some((n) => n.channel === "mail" && n.status === "failed" && n.record === `offer:${downOffer.data?.offer?.id}`),
  );
  smtp = await startFakeSmtp(2525);
}

// ---- Task 2: customer e-mail (verification, linking to records, unsubscribe)
const VERIFY_SUBJECT = "E-posta adresini doğrula";
const verifyMailsTo = (address) => mailsTo(address).filter((m) => decodeSubject(m.data) === VERIFY_SUBJECT);
const tokenIn = (msg) => decodeParts(msg.data).text.match(/\/e-posta\/\?t=([a-f0-9]{64})/)?.[1];
const partRequest = (who, extra = {}) =>
  who.call("requests/create", { body: { part: "RTX 3070", category: "ekran-karti", maxBudget: null, note: "", name: "Ayşe", phone: "5321112233", ...extra } });
{
  check("ziyaretçi e-postayı açamaz", (await stranger.call("admin/mail-switch", { body: { on: true } })).status === 401);

  const offOffer = await newOffer(customer, { email: "ayse@ornek.com" });
  await wait(300);
  check("müşteri e-postası kapalıyken adres yok sayılır", offOffer.data?.email?.status === "off" && mailsTo("ayse@ornek.com").length === 0, JSON.stringify(offOffer.data?.email));
  check("e-posta yazılmayan kayıtta durum yok", (await partRequest(customer)).data?.email?.status === "none");
  check("müşteri e-postası kapalıyken doğrulama başlatılamaz", (await customer.call("contacts/start", { body: { email: "ayse@ornek.com" } })).status === 422);

  const switched = await ali.call("admin/mail-switch", { body: { on: true } });
  check("yönetici müşteri e-postalarını açar", switched.status === 200 && switched.data?.mail?.customersOn === true, JSON.stringify(switched.data));

  check("geçersiz e-posta teklifi durdurur", (await newOffer(customer, { email: "ayse@" })).status === 422);
  const pending = await newOffer(customer, { email: "  Ayse@Ornek.COM " });
  await wait(300);
  const verifyMail = verifyMailsTo("ayse@ornek.com").at(-1);
  check("e-posta küçük harfe çevrilir, doğrulama gider", pending.data?.email?.status === "pending" && Boolean(verifyMail), JSON.stringify(pending.data?.email));
  const verifyText = verifyMail ? decodeParts(verifyMail.data).text : "";
  check("doğrulama e-postasında kayıt numarası yok", Boolean(verifyMail) && !verifyText.includes(pending.data?.offer?.number ?? "KZ-") && !verifyText.includes("Posta sistemi"));
  check("doğrulama e-postası uyarıyla biter", verifyText.includes("İstemediysen bu e-postayı yok say."));

  const token = verifyMail ? tokenIn(verifyMail) : undefined;
  const confirmed = await customer.call("contacts/confirm", { body: { t: token } });
  check(
    "bağlantı doğrular ve kanıt verir",
    confirmed.status === 200 && confirmed.data?.email === "ayse@ornek.com" && (confirmed.data?.proof?.length ?? 0) >= 32,
    JSON.stringify(confirmed),
  );
  check("bağlantı ikinci kez kullanılamaz", (await customer.call("contacts/confirm", { body: { t: token } })).status === 410);
  check("uydurma bağlantı reddedilir", (await customer.call("contacts/confirm", { body: { t: "x".repeat(64) } })).status === 410);

  const proof = confirmed.data?.proof ?? "";
  const afterConfirm = mailsTo("ayse@ornek.com").length;
  const withProof = await newOffer(customer, { email: "ayse@ornek.com", emailProof: proof });
  await wait(300);
  check("kanıtla gelen adres hemen onaylanır", withProof.data?.email?.status === "confirmed" && mailsTo("ayse@ornek.com").length === afterConfirm, JSON.stringify(withProof.data?.email));
  const wrongProof = await newOffer(customer, { email: "ayse@ornek.com", emailProof: "y".repeat(64) });
  check("yanlış kanıt doğrulama ister", wrongProof.data?.email?.status === "pending");
  const otherProof = await partRequest(stranger, { email: "baska@ornek.com", emailProof: proof });
  check("bir adresin kanıtı başka adresi onaylamaz", otherProof.data?.email?.status === "pending");

  for (let i = 0; i < 4; i += 1) {
    const victim = await partRequest(stranger, { email: "kurban@ornek.com" });
    check(`yabancının ${i + 1}. talebi yine kaydedilir`, victim.status === 200 && victim.data?.email?.status === "pending");
  }
  await wait(300);
  check("başka adrese saatte en çok 3 doğrulama gider", verifyMailsTo("kurban@ornek.com").length === 3, String(verifyMailsTo("kurban@ornek.com").length));

  const started = await customer.call("contacts/start", { body: { email: "Mehmet@Ornek.com" } });
  await wait(300);
  check("kayıtsız doğrulama başlatılır", started.status === 200 && started.data?.status === "pending" && verifyMailsTo("mehmet@ornek.com").length === 1);

  const plain = await partRequest(customer);
  const linked = await customer.call("contacts/link", {
    body: { email: "ayse@ornek.com", proof, items: [{ kind: "request", id: plain.data?.request?.id, key: plain.data?.key }] },
  });
  check("anahtarla kayıtlar e-postaya bağlanır", linked.status === 200 && linked.data?.linked === 1, JSON.stringify(linked));
  check(
    "anahtarsız kayıt bağlanamaz",
    (await stranger.call("contacts/link", { body: { email: "ayse@ornek.com", proof, items: [{ kind: "offer", id: pending.data?.offer?.id, key: "yanlis" }] } })).status === 404,
  );
  check(
    "kanıtsız bağlama reddedilir",
    (await customer.call("contacts/link", { body: { email: "ayse@ornek.com", proof: "z".repeat(64), items: [{ kind: "request", id: plain.data?.request?.id, key: plain.data?.key }] } })).status === 403,
  );

  check("yanlış iptal bağlantısı reddedilir", (await stranger.call("contacts/unsubscribe", { body: { iptal: "1.yanlis" } })).status === 403);
  check("yanlış kanıtla iptal reddedilir", (await stranger.call("contacts/unsubscribe", { body: { email: "ayse@ornek.com", proof: "z".repeat(64) } })).status === 403);
  const unsubscribed = await customer.call("contacts/unsubscribe", { body: { email: "ayse@ornek.com", proof } });
  check("kanıtla bildirimler durdurulur", unsubscribed.status === 200 && unsubscribed.data?.ok === true);

  const audit = (await ali.call("admin/audit")).data;
  check("anahtar değişikliği işlem geçmişine yazılır", JSON.stringify(audit ?? {}).includes("eposta-ac"));
}

await smtp.close();
if (failures > 0) {
  console.log(`\n${failures} kontrol başarısız.`);
  process.exit(1);
}
console.log("\nTüm e-posta kontrolleri geçti.");
