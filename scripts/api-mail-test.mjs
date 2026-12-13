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
  const upload = async (bytes, query = "") => {
    const response = await fetch(`${BASE}/?r=photos/upload${query}`, {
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

// Offers need an account: the seller signs up with a code sent by e-mail. Records without an account (part
// requests, interests, builds, alerts) still take an address through the verification link.
const customer = browser();
const stranger = browser();
const anon = browser();
const codeOf = (address) => decodeParts(mailsTo(address).at(-1).data).text.match(/\b(\d{6})\b/)?.[1];
await customer.call("customer/register", { body: { name: "Satıcı Test", email: "satici@ornek.com", phone: "05321112233", terms: true } });
await wait(200);
check("satıcı e-posta koduyla hesap açar", (await customer.call("customer/verify", { body: { email: "satici@ornek.com", code: codeOf("satici@ornek.com") } })).data?.result === "ok");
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
const t2 = {};
const partRequest = (who, extra = {}) =>
  who.call("requests/create", { body: { part: "RTX 3070", category: "ekran-karti", maxBudget: null, note: "", name: "Ayşe", phone: "5321112233", ...extra } });
{
  check("ziyaretçi e-postayı açamaz", (await stranger.call("admin/mail-switch", { body: { on: true } })).status === 401);

  const offRequest = await partRequest(anon, { email: "ayse@ornek.com" });
  await wait(300);
  check("müşteri e-postası kapalıyken adres yok sayılır", offRequest.data?.email?.status === "off" && mailsTo("ayse@ornek.com").length === 0, JSON.stringify(offRequest.data?.email));
  check("e-posta yazılmayan kayıtta durum yok", (await partRequest(anon)).data?.email?.status === "none");
  check("müşteri e-postası kapalıyken doğrulama başlatılamaz", (await anon.call("contacts/start", { body: { email: "ayse@ornek.com" } })).status === 422);

  const switched = await ali.call("admin/mail-switch", { body: { on: true } });
  check("yönetici müşteri e-postalarını açar", switched.status === 200 && switched.data?.mail?.customersOn === true, JSON.stringify(switched.data));

  check("geçersiz e-posta talebi durdurur", (await partRequest(anon, { email: "ayse@" })).status === 422);
  const pending = await partRequest(anon, { email: "  Ayse@Ornek.COM ", part: "Bekleyen parça" });
  await wait(300);
  const verifyMail = verifyMailsTo("ayse@ornek.com").at(-1);
  check("e-posta küçük harfe çevrilir, doğrulama gider", pending.data?.email?.status === "pending" && Boolean(verifyMail), JSON.stringify(pending.data?.email));
  const verifyText = verifyMail ? decodeParts(verifyMail.data).text : "";
  check("doğrulama e-postasında kayıt bilgisi yok", Boolean(verifyMail) && !verifyText.includes("Bekleyen parça"));
  check("doğrulama e-postası uyarıyla biter", verifyText.includes("İstemediysen bu e-postayı yok say."));

  const token = verifyMail ? tokenIn(verifyMail) : undefined;
  const confirmed = await anon.call("contacts/confirm", { body: { t: token } });
  check(
    "bağlantı doğrular ve kanıt verir",
    confirmed.status === 200 && confirmed.data?.email === "ayse@ornek.com" && (confirmed.data?.proof?.length ?? 0) >= 32,
    JSON.stringify(confirmed),
  );
  check("bağlantı ikinci kez kullanılamaz", (await anon.call("contacts/confirm", { body: { t: token } })).status === 410);
  check("uydurma bağlantı reddedilir", (await anon.call("contacts/confirm", { body: { t: "x".repeat(64) } })).status === 410);

  const proof = confirmed.data?.proof ?? "";
  const verifiesBefore = verifyMailsTo("ayse@ornek.com").length;
  const withProof = await partRequest(anon, { email: "ayse@ornek.com", emailProof: proof, part: "Kanıtlı parça" });
  await wait(300);
  check("kanıtla gelen adres hemen onaylanır", withProof.data?.email?.status === "confirmed" && verifyMailsTo("ayse@ornek.com").length === verifiesBefore, JSON.stringify(withProof.data?.email));
  Object.assign(t2, { proof, pending: pending.data, withProof: withProof.data });
  const wrongProof = await partRequest(anon, { email: "ayse@ornek.com", emailProof: "y".repeat(64) });
  check("yanlış kanıt doğrulama ister", wrongProof.data?.email?.status === "pending");
  const otherProof = await partRequest(stranger, { email: "baska@ornek.com", emailProof: proof });
  check("bir adresin kanıtı başka adresi onaylamaz", otherProof.data?.email?.status === "pending");

  for (let i = 0; i < 4; i += 1) {
    const victim = await partRequest(stranger, { email: "kurban@ornek.com" });
    check(`yabancının ${i + 1}. talebi yine kaydedilir`, victim.status === 200 && victim.data?.email?.status === "pending");
  }
  await wait(300);
  check("başka adrese saatte en çok 3 doğrulama gider", verifyMailsTo("kurban@ornek.com").length === 3, String(verifyMailsTo("kurban@ornek.com").length));

  const started = await anon.call("contacts/start", { body: { email: "Mehmet@Ornek.com" } });
  await wait(300);
  check("kayıtsız doğrulama başlatılır", started.status === 200 && started.data?.status === "pending" && verifyMailsTo("mehmet@ornek.com").length === 1);

  const plain = await partRequest(anon);
  const linked = await anon.call("contacts/link", {
    body: { email: "ayse@ornek.com", proof, items: [{ kind: "request", id: plain.data?.request?.id, key: plain.data?.key }] },
  });
  check("anahtarla kayıtlar e-postaya bağlanır", linked.status === 200 && linked.data?.linked === 1, JSON.stringify(linked));
  check(
    "anahtarsız kayıt bağlanamaz",
    (await stranger.call("contacts/link", { body: { email: "ayse@ornek.com", proof, items: [{ kind: "request", id: pending.data?.request?.id, key: "yanlis" }] } })).status === 404,
  );
  check(
    "kanıtsız bağlama reddedilir",
    (await anon.call("contacts/link", { body: { email: "ayse@ornek.com", proof: "z".repeat(64), items: [{ kind: "request", id: plain.data?.request?.id, key: plain.data?.key }] } })).status === 403,
  );

  check("yanlış iptal bağlantısı reddedilir", (await stranger.call("contacts/unsubscribe", { body: { iptal: "1.yanlis" } })).status === 403);
  check("yanlış kanıtla iptal reddedilir", (await stranger.call("contacts/unsubscribe", { body: { email: "ayse@ornek.com", proof: "z".repeat(64) } })).status === 403);
  const unsubscribed = await anon.call("contacts/unsubscribe", { body: { email: "ayse@ornek.com", proof } });
  check("kanıtla bildirimler durdurulur", unsubscribed.status === 200 && unsubscribed.data?.ok === true);

  const audit = (await ali.call("admin/audit")).data;
  check("anahtar değişikliği işlem geçmişine yazılır", JSON.stringify(audit ?? {}).includes("eposta-ac"));
}

// ---- Task 3: notification centre (event × channel)
const subjectsTo = (address) => mailsTo(address).map((m) => decodeSubject(m.data));
const moveOffer = async (id, status) => {
  const snapshot = (await ali.call("admin/snapshot")).data;
  const current = snapshot.offers.find((item) => item.id === id);
  const next = { ...current, status, events: [...current.events, { id: `e${Date.now()}`, at: new Date().toISOString(), kind: "durum", status }] };
  const result = await ali.call("admin/sync", { body: { changes: [{ kind: "offer", id, op: "put", base: snapshot.versions[`offer:${id}`], data: next }] } });
  await wait(300);
  return result;
};
{
  // Records without an account: the address confirmed by the link (or this browser's proof) hears about them.
  check("kanıtla bırakılan talep için 'talebini aldık' e-postası gider", subjectsTo("ayse@ornek.com").includes("Parça talebini aldık: Kanıtlı parça"));
  check("bağlantıyla onaylanmadan bırakılan talep için 'aldık' e-postası gitmez", !subjectsTo("ayse@ornek.com").includes("Parça talebini aldık: Bekleyen parça"));
  const snapshot = (await ali.call("admin/snapshot")).data;
  check("yönetici e-postası olay adıyla loglanır", snapshot.meta.notifications.some((n) => n.purpose === "admin-new-offer" && n.channel === "mail" && n.status === "sent"));
  const relink = await anon.call("contacts/link", { body: { email: "ayse@ornek.com", proof: t2.proof, items: [{ kind: "request", id: t2.withProof.request.id, key: t2.withProof.key }] } });
  check("yeniden bağlama bildirimleri açar", relink.status === 200);

  // An offer of the signed-in seller: the account's address hears about it without a verification link.
  const offer = (await newOffer(customer)).data.offer;
  await moveOffer(offer.id, "teklif-verildi");
  const priceMail = mailsTo("satici@ornek.com").filter((m) => decodeSubject(m.data).includes("fiyat")).at(-1);
  check("fiyat teklifinde hesabın adresine e-posta gider", Boolean(priceMail) && decodeSubject(priceMail.data).includes(offer.number));
  const text = priceMail ? decodeParts(priceMail.data).text : "";
  check(
    "e-postada takip anahtarı yok, iptal bağlantısı var",
    Boolean(priceMail) && text.includes(`/hesabim/teklif/?id=${offer.id}`) && !text.includes("&k=") && text.includes("/e-posta/?iptal=")
      && /List-Unsubscribe: <https:\/\//.test(headersOf(priceMail.data)),
  );
  check("HTML e-postada iptal bağlantısı var", Boolean(priceMail) && decodeParts(priceMail.data).html.includes("bildirimleri durdur"));
  const priceHtml = priceMail ? decodeParts(priceMail.data).html : "";
  check(
    "teklif e-postası başlıklı yeni şablonda: ön yazı, başlık, kayıt numarası satırı",
    /<h1[^>]*>Fiyat teklifimiz hazır<\/h1>/.test(priceHtml) && priceHtml.includes("Kayıt numarası") && priceHtml.includes(offer.number) && /display:none[^"]*"[^>]*>[^<]*fiyat teklifimizi hazırladık/i.test(priceHtml),
    priceHtml.slice(0, 400),
  );
  check("teklifte yazılan başka adres yok sayılır", (await newOffer(customer, { email: "onaysiz@ornek.com" })).data?.email?.status === "account" && mailsTo("onaysiz@ornek.com").length === 0);

  const iptal = text.match(/\/e-posta\/\?iptal=(\d+\.[a-f0-9]{64})/)?.[1];
  check("iptal bağlantısı çalışır", (await stranger.call("contacts/unsubscribe", { body: { iptal } })).status === 200);
  const beforeUnsubscribe = mailsTo("satici@ornek.com").length;
  await moveOffer(offer.id, "bilgi-bekleniyor");
  check("iptal eden adrese bildirim gitmez", mailsTo("satici@ornek.com").length - beforeUnsubscribe === 0);

  const listing = {
    id: "ilan_posta", title: "RTX 3070 8 GB", category: "ekran-karti", condition: "iyi", price: 12000, summary: "", description: "",
    specs: [], photos: [], status: "yayinda", featured: false, isSample: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), soldAt: null,
  };
  await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: listing.id, op: "put", base: null, data: listing }] } });
  const mehmet = await anon.call("contacts/confirm", { body: { t: tokenIn(verifyMailsTo("mehmet@ornek.com").at(-1)) } });
  const mehmetRequest = await partRequest(anon, { part: "RTX 3070 Ti", email: "mehmet@ornek.com", emailProof: mehmet.data?.proof });
  await wait(300);
  check("talep alındı e-postası gider", subjectsTo("mehmet@ornek.com").some((s) => s.includes("talebini aldık")));
  const notify = (requestId) => ali.call("admin/request-notify", { body: { requestId, listingId: listing.id } });
  const found = await notify(mehmetRequest.data?.request?.id);
  check("parça bulundu: SMS kapalıyken e-postayla gider", found.status === 200 && found.data?.sent?.mail === 1 && found.data?.sent?.sms === false, JSON.stringify(found.data));
  const foundMail = mailsTo("mehmet@ornek.com").at(-1);
  check("parça bulundu e-postası ilan bağlantısı taşır", Boolean(foundMail) && decodeParts(foundMail.data).text.includes("/ilan/?id=ilan_posta"));
  check("panel e-postayla gönderilen eşleşmeyi bilir", (found.data?.notifications ?? []).some((n) => n.purpose === "part-found" && n.channel === "mail" && n.detail === "ilan ilan_posta"));
  check("aynı eşleşme iki kez gönderilmez", (await notify(mehmetRequest.data?.request?.id)).status === 409);
  const unreachable = await notify((await partRequest(anon, { part: "RTX 3070 Super" })).data?.request?.id);
  check("ulaşılamayan talep için 422", unreachable.status === 422, JSON.stringify(unreachable));
  check("panel e-postayla ulaşılabilen talepleri bilir", (await ali.call("admin/snapshot")).data.meta.emailRecords?.includes(`request:${mehmetRequest.data?.request?.id}`));

  const interest = await anon.call("interests/create", {
    body: { listingId: listing.id, name: "Mehmet", phone: "5321112233", message: "", email: "mehmet@ornek.com", emailProof: mehmet.data?.proof },
  });
  await wait(300);
  check("ilgi bildirimi alındı e-postası gider", interest.data?.email?.status === "confirmed" && subjectsTo("mehmet@ornek.com").some((s) => s.includes("RTX 3070 8 GB")));

  // The admin confirms a visit time: the confirmed address hears about it, with the meeting place when one is set.
  await ali.call("admin/settings", { body: { meeting: { days: [1, 2, 3, 4, 5, 6, 7], slots: ["aksam"], place: "Test buluşma noktası" } } });
  const snap = (await ali.call("admin/snapshot")).data;
  const stored = snap.interests.find((item) => item.id === interest.data?.interest?.id);
  const tomorrow = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date())}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const time = { date: tomorrow.toISOString().slice(0, 10), slot: "aksam" };
  await ali.call("admin/sync", {
    body: { changes: [{ kind: "interest", id: stored.id, op: "put", base: snap.versions[`interest:${stored.id}`], data: { ...stored, visit: { options: [], status: "onaylandi", time, changedAt: new Date().toISOString() } } }] },
  });
  await wait(300);
  const visitMail = mailsTo("mehmet@ornek.com").find((m) => decodeSubject(m.data).startsWith("Görme zamanın onaylandı:"));
  const visitText = visitMail ? decodeParts(visitMail.data).text : "";
  check(
    "görme zamanı onay e-postası yeri ve iptal bağlantısını taşır",
    Boolean(visitMail) && decodeSubject(visitMail.data) === "Görme zamanın onaylandı: RTX 3070 8 GB" && visitText.includes("Buluşma yeri: Test buluşma noktası")
      && visitText.includes("/hesabim/#ilgilerim") && visitText.includes("/e-posta/?iptal="),
    visitText,
  );

  // "Bana sistem topla": received, the admin's notice, and "proposal ready" to the confirmed address.
  const build = await anon.call("builds/create", {
    body: { budget: 30000, usage: "oyun", apps: "", includeMonitor: false, includePeripherals: false, note: "", name: "Mehmet", phone: "5321112233", email: "mehmet@ornek.com", emailProof: mehmet.data?.proof },
  });
  await wait(300);
  check(
    "sistem talebi alındı e-postası ve yöneticiye bildirim gider",
    build.data?.email?.status === "confirmed" && subjectsTo("mehmet@ornek.com").includes("Sistem talebini aldık") && subjectsTo("ali@ornek.com").includes("Yeni sistem talebi: ₺30.000"),
    JSON.stringify(build.data),
  );
  const buildSnap = (await ali.call("admin/snapshot")).data;
  const buildId = build.data?.build?.id;
  const storedBuild = buildSnap.builds.find((item) => item.id === buildId);
  await ali.call("admin/sync", {
    body: { changes: [{ kind: "build-request", id: buildId, op: "put", base: buildSnap.versions[`build-request:${buildId}`], data: { ...storedBuild, proposal: { text: "Öneri", listingIds: [], at: new Date().toISOString() } } }] },
  });
  await wait(300);
  const readyMail = mailsTo("mehmet@ornek.com").find((m) => decodeSubject(m.data) === "Sistem önerimiz hazır");
  const readyText = readyMail ? decodeParts(readyMail.data).text : "";
  check(
    "öneri hazır e-postası anahtarsız bağlantı ve iptal bağlantısı taşır",
    readyText.includes(`/hesabim/sistem/?id=${buildId}`) && !readyText.includes("&k=") && readyText.includes("/e-posta/?iptal="),
    readyText,
  );
}

// ---- Task 4: settings (event switches, limits, test mail, log)
{
  check("müşteri e-postası açık bilgisi sitede görünür", (await stranger.call("auth/config")).data?.mail === true);
  await ali.call("admin/settings", { body: { events: { "admin-new-offer": { mail: false } } } });
  const offer2 = (await newOffer(customer)).data?.offer;
  await wait(300);
  const mailsForOffer = (number) => smtp.messages.filter((m) => decodeSubject(m.data).includes(number)).length;
  check("kapatılan olay için e-posta gitmez", Boolean(offer2) && mailsForOffer(offer2.number) === 0);
  await ali.call("admin/settings", { body: { events: { "admin-new-offer": { mail: true } } } });

  const tested = await ali.call("admin/mail-test", { body: {} });
  const testMail = lastMail();
  check("test e-postası yöneticinin adresine gider", tested.status === 200 && Boolean(testMail) && testMail.to[0] === "ali@ornek.com" && decodeSubject(testMail.data).includes("Test"), JSON.stringify(tested));
  check("ziyaretçi test e-postası gönderemez", (await stranger.call("admin/mail-test", { body: {} })).status === 401);

  await ali.call("admin/settings", { body: { limits: { mailHourly: 1 } } });
  const before = smtp.messages.length;
  await ali.call("admin/mail-test", { body: {} });
  check("panelden düşürülen saatlik sınır uygulanır", smtp.messages.length === before);
  await ali.call("admin/settings", { body: { limits: { mailHourly: 1000 } } });

  await smtp.close();
  await ali.call("admin/mail-test", { body: {} });
  const settings = await ali.call("admin/settings");
  check("SMTP hatası ayar günlüğünde görünür", settings.data?.log?.some((l) => l.channel === "mail" && l.status === "failed" && l.purpose === "mail-test" && l.record === null));
  smtp = await startFakeSmtp(2525);
  const audit = JSON.stringify((await ali.call("admin/audit")).data ?? {});
  check("test e-postası işlem geçmişine yazılır", audit.includes("eposta-test"));
}

// ---- v0.10.0: price alert by e-mail
{
  const alertPhoto = (await ali.upload(PNG, "&scope=listing")).data;
  const alertListing = {
    id: "ilan_alarm", title: "RTX 4060 8 GB", category: "ekran-karti", condition: "iyi", price: 20000, summary: "", description: "",
    specs: [], photos: [{ kind: "server", id: alertPhoto?.id, alt: "kart" }], status: "yayinda", featured: false, isSample: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), soldAt: null,
  };
  const sync = async (data) => {
    const versions = (await ali.call("admin/snapshot")).data.versions;
    const result = await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: data.id, op: "put", base: versions[`listing:${data.id}`] ?? null, data }] } });
    await wait(300);
    return result;
  };
  const dropMails = () => mailsTo("alarm@ornek.com").filter((m) => decodeSubject(m.data) === "Fiyatı düştü: RTX 4060 8 GB");
  await sync(alertListing);
  const visitor = browser();
  const made = await visitor.call("alerts/create", { body: { listingId: alertListing.id, email: "alarm@ornek.com" } });
  await wait(300);
  check(
    "girişsiz ziyaretçi e-postayla alarm kurar, doğrulama gider",
    made.status === 200 && made.data?.channel === "mail" && made.data.email?.status === "pending" && verifyMailsTo("alarm@ornek.com").length === 1,
    JSON.stringify(made.data),
  );
  check("e-postasız girişsiz alarm 422", (await visitor.call("alerts/create", { body: { listingId: alertListing.id } })).status === 422);
  await sync({ ...alertListing, price: 19000 });
  check("doğrulanmadan önceki düşüş e-posta göndermez", dropMails().length === 0);
  const confirmed = await visitor.call("contacts/confirm", { body: { t: tokenIn(verifyMailsTo("alarm@ornek.com").at(-1)) } });
  await sync({ ...alertListing, price: 18000 });
  const drop = dropMails().at(-1);
  const dropText = drop ? decodeParts(drop.data).text : "";
  check(
    "doğrulamadan sonraki düşüşte 'Fiyatı düştü' e-postası gider, iptal bağlantılı",
    confirmed.status === 200 && dropMails().length === 1 && dropText.includes("/ilan/?id=ilan_alarm") && dropText.includes("₺18.000") && dropText.includes("/e-posta/?iptal="),
    dropText,
  );
  const dropHtml = drop ? decodeParts(drop.data).html : "";
  const photoUrl = `r=photos/card&amp;id=${alertPhoto?.id}`;
  check(
    "fiyat düşüşü e-postasında ilan kartı: fotoğraf, ad, yeni ve eski fiyat",
    dropHtml.includes(photoUrl) && dropHtml.includes('alt="RTX 4060 8 GB"') && dropHtml.includes("₺18.000") && dropHtml.includes("₺19.000") && dropHtml.includes("line-through"),
    dropHtml.slice(0, 300),
  );
  await ali.call("admin/mail-switch", { body: { on: false } });
  check("müşteri e-postası kapalıyken e-postalı alarm 422", (await browser().call("alerts/create", { body: { listingId: alertListing.id, email: "kapali@ornek.com" } })).status === 422);
  await ali.call("admin/mail-switch", { body: { on: true } });

  // The listing is sold: the alert says so once and closes.
  const soldMails = (title) => mailsTo("alarm@ornek.com").filter((m) => decodeSubject(m.data) === `Satıldı: ${title}`);
  await sync({ ...alertListing, price: 18000, status: "satildi" });
  const soldMail = soldMails("RTX 4060 8 GB").at(-1);
  const soldText = soldMail ? decodeParts(soldMail.data).text : "";
  check("alarmdaki ilan satılınca 'Satıldı' e-postası gider, iptal bağlantılı", soldMails("RTX 4060 8 GB").length === 1 && soldText.includes("/e-posta/?iptal="), soldText);
  const soldHtml = soldMail ? decodeParts(soldMail.data).html : "";
  check("satıldı e-postasında ilan kartı 'Satıldı' etiketiyle", soldHtml.includes(photoUrl) && />Satıldı</.test(soldHtml));
  check("satılan ilanın alarmı kapanır", (await visitor.call("alerts/mine", { body: { items: [{ id: made.data?.alert?.id, key: made.data?.key }] } })).data?.alerts?.length === 0);

  // Removed or deleted listings: the alerts go without a message.
  const proof = confirmed.data?.proof;
  const hidden = { ...alertListing, id: "ilan_kaldir", title: "RX 7600 8 GB", status: "yayinda" };
  const gone = { ...alertListing, id: "ilan_sil", title: "Arc A770 16 GB", status: "yayinda" };
  await sync(hidden);
  await sync(gone);
  const hiddenAlert = await visitor.call("alerts/create", { body: { listingId: hidden.id, email: "alarm@ornek.com", emailProof: proof } });
  const goneAlert = await visitor.call("alerts/create", { body: { listingId: gone.id, email: "alarm@ornek.com", emailProof: proof } });
  check("kanıtla alarmlar hemen doğrulanır", hiddenAlert.data?.email?.status === "confirmed" && goneAlert.data?.email?.status === "confirmed", JSON.stringify(hiddenAlert.data));
  await sync({ ...hidden, status: "kaldirildi" });
  const versions = (await ali.call("admin/snapshot")).data.versions;
  await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: gone.id, op: "delete", base: versions[`listing:${gone.id}`] }] } });
  await wait(300);
  const left = await visitor.call("alerts/mine", {
    body: { items: [{ id: hiddenAlert.data?.alert?.id, key: hiddenAlert.data?.key }, { id: goneAlert.data?.alert?.id, key: goneAlert.data?.key }] },
  });
  check(
    "kaldırılan ve silinen ilanın alarmı e-postasız silinir",
    left.data?.alerts?.length === 0 && soldMails("RX 7600 8 GB").length === 0 && soldMails("Arc A770 16 GB").length === 0,
    JSON.stringify(left.data),
  );
}

await smtp.close();
if (failures > 0) {
  console.log(`\n${failures} kontrol başarısız.`);
  process.exit(1);
}
console.log("\nTüm e-posta kontrolleri geçti.");
