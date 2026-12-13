import { readFileSync, existsSync } from "node:fs";
/**
 * SMS of the PHP API (team notifications only; customers sign in and hear news by e-mail), against a fresh, empty database and a test config.php with
 *   'sms' => ['provider' => 'log', 'file' => '/tmp/…/sms.jsonl']
 * (messages are written to that file instead of being sent).
 *
 *   php -S 127.0.0.1:8090 -t out
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... SMS_LOG=/tmp/…/sms.jsonl node scripts/api-sms-test.mjs
 *
 * Never point this at the live site: it runs setup and creates accounts.
 */
const BASE = process.env.API_BASE ?? "http://127.0.0.1:8090/api";
const DB_PASS = process.env.DB_PASS;
if (!DB_PASS) {
  console.error("DB_PASS ortam değişkeni gerekli: test veritabanının config.php'deki şifresi.");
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

/** Minimal cookie jar per simulated browser. */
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
  const call = async (route, { body, method = body === undefined ? "GET" : "POST", headers = {} } = {}) => {
    const response = await fetch(`${BASE}/?r=${route}`, {
      method,
      headers: {
        cookie: cookie(),
        ...(method === "POST" ? { "content-type": "application/json", "x-kurozen": "1" } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    store(response);
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  const upload = async (bytes, query = "", type = "image/png") => {
    const response = await fetch(`${BASE}/?r=photos/upload${query}`, {
      method: "POST",
      headers: { cookie: cookie(), "content-type": type, "x-kurozen": "1" },
      body: bytes,
    });
    store(response);
    return { status: response.status, data: await response.json().catch(() => null) };
  };
  const raw = async (route) => {
    const response = await fetch(`${BASE}/?r=${route}`, { headers: { cookie: cookie() } });
    return { status: response.status, type: response.headers.get("content-type"), cache: response.headers.get("cache-control") };
  };
  return { call, upload, raw, jar };
};

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const form = (fields) => new URLSearchParams(fields).toString();
const postSetup = (fields) =>
  fetch(`${BASE}/setup.php`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form(fields) }).then((r) =>
    r.text(),
  );

// ---- SMS mode (config.php: 'sms' => ['provider' => 'log', 'file' => SMS_LOG]) on a fresh database.
const SMS_LOG = process.env.SMS_LOG;
if (!SMS_LOG) {
  console.error("SMS_LOG ortam değişkeni gerekli (config.php'deki test SMS dosyası).");
  process.exit(1);
}
const smsLines = () => (existsSync(SMS_LOG) ? readFileSync(SMS_LOG, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const lastSms = (purpose) => smsLines().filter((sms) => sms.purpose === purpose).at(-1);

await postSetup({
  db_pass: DB_PASS,
  u1: "alierenconba", n1: "Ali Eren", p1: "GeciciSifre-123", r1: "GeciciSifre-123",
});
const ali = browser();
await ali.call("auth/login", { body: { username: "alierenconba", password: "GeciciSifre-123" } });
await ali.call("auth/password", { body: { current: "GeciciSifre-123", next: "AliYeniSifre-2027" } });

const profiled = await ali.call("auth/profile", { body: { email: "", notify: true, phone: "5329990000" } });
check("yönetici profiline cep telefonu ekler", profiled.status === 200 && profiled.data?.user?.phone === "5329990000", JSON.stringify(profiled.data));
check("geçersiz yönetici telefonu reddedilir", (await ali.call("auth/profile", { body: { email: "", notify: true, phone: "123" } })).status === 422);

const seller = browser();
const stranger = browser();
check("SMS ayarlı olsa da panelden açılana kadar kapalıdır", (await seller.call("auth/config")).data?.sms === false);
check("ziyaretçi SMS'i açamaz", (await stranger.call("admin/sms-switch", { body: { on: true } })).status === 401);
const switched = await ali.call("admin/sms-switch", { body: { on: true } });
check("yönetici SMS'i panelden açar", switched.status === 200 && switched.data.sms.on === true && switched.data.sms.changedBy === "Ali Eren");
check("SMS açık bilgisi döner", (await seller.call("auth/config")).data?.sms === true);
const offerFields = {
  title: "SMS sistemi", cpu: "Ryzen 5 5600", gpu: "RTX 3060", ram: "16 GB", storage: "1 TB NVMe", motherboard: "",
  psu: "", caseAndOther: "", usage: "Günlük oyun", knownIssues: "", hasBox: false, hasInvoice: false, accessories: "",
  expectedPrice: "25.000", description: "",
};
check("SMS ile giriş artık yok", (await seller.call("customer/otp/send", { body: { phone: "5321112233" } })).status === 404);
check("e-posta ayarı yokken hesap sistemi kapalı", (await seller.call("auth/config")).data?.accounts === false
  && (await seller.call("customer/register", { body: { name: "Ayşe Yılmaz", email: "a@ornek.com", phone: "05321112233", terms: true } })).status === 503);

// Without e-mail there are no accounts: an offer takes the number typed in the form, which is never confirmed.
const photo1 = (await seller.upload(PNG)).data;
const created = await seller.call("offers/create", { body: { phone: "0532 111 22 33", fields: offerFields, photos: [photo1] } });
const offer = created.data?.offer;
check("hesapsız teklif yazılan numarayla oluşur, doğrulanmış sayılmaz", created.status === 200 && offer.ownerPhone === "5321112233" && offer.phoneVerified === false, JSON.stringify(created.data));
check("yönetici SMS'i varsayılan kapalı", !smsLines().some((sms) => sms.to === "5329990000"));

let snapshot = (await ali.call("admin/snapshot")).data;
check("panel SMS'in açık olduğunu bilir", snapshot.meta?.sms === true);
const serverOffer = snapshot.offers.find((item) => item.id === offer.id);
const asked = { ...serverOffer, status: "bilgi-bekleniyor", events: [...serverOffer.events, { id: "e1", at: new Date().toISOString(), kind: "durum", status: "bilgi-bekleniyor", message: "İç fotoğraf?" }] };
await ali.call("admin/sync", { body: { changes: [{ kind: "offer", id: offer.id, op: "put", base: snapshot.versions[`offer:${offer.id}`], data: asked }] } });
check("doğrulanmamış müşteri numarasına SMS gitmez", !smsLines().some((sms) => sms.to === "5321112233"));

// Team SMS: switched on for an event, it reaches the admin's own number.
await ali.call("admin/settings", { body: { events: { "admin-new-offer": { sms: true } } } });
const second = await seller.call("offers/create", { body: { phone: "05321112233", fields: offerFields, photos: [(await seller.upload(PNG)).data] } });
const adminSms = lastSms("admin-new-offer");
check("açılan olayda yöneticiye SMS gider", second.status === 200 && adminSms?.to === "5329990000" && adminSms.text.includes(second.data.offer.number), JSON.stringify(adminSms));
snapshot = (await ali.call("admin/snapshot")).data;
check("panelde SMS sonucu görünür", snapshot.meta.notifications.some((n) => n.channel === "sms" && n.purpose === "admin-new-offer" && n.status === "sent"));
await ali.call("admin/sms-switch", { body: { on: false } });
const third = await seller.call("offers/create", { body: { phone: "05321112233", fields: offerFields, photos: [(await seller.upload(PNG)).data] } });
check("SMS kapatılınca SMS gitmez", third.status === 200 && lastSms("admin-new-offer")?.text === adminSms?.text && (await seller.call("auth/config")).data?.sms === false);

if (failures > 0) {
  console.log(`\n${failures} kontrol başarısız.`);
  process.exit(1);
}
console.log("\nTüm SMS kontrolleri geçti.");
