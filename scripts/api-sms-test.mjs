import { readFileSync, existsSync } from "node:fs";
/**
 * SMS sign-in and notifications of the PHP API, against a fresh, empty database and a test config.php with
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
const lastCode = () => lastSms("login")?.text.match(/(\d{6})/)?.[1];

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
const photo1 = (await seller.upload(PNG)).data;
check(
  "SMS açıkken girişsiz teklif reddedilir",
  (await seller.call("offers/create", { body: { phone: "5321112233", fields: offerFields, photos: [photo1] } })).status === 401,
);
check("yurt dışı numaraya kod gönderilmez", (await seller.call("customer/otp/send", { body: { phone: "+4915123456789" } })).status === 422);
check("geçersiz numara reddedilir", (await seller.call("customer/otp/send", { body: { phone: "123" } })).status === 422);
const sent = await seller.call("customer/otp/send", { body: { phone: "5321112233" } });
check("giriş kodu SMS ile gönderilir", sent.status === 200 && /^\d{6}$/.test(lastCode() ?? ""));
check("SMS metni kodu ve uyarıyı içerir", /giriş kodun: \d{6}\. Kodu kimseyle paylaşma/.test(lastSms("login").text));
check("bir dakika dolmadan yeni kod istenemez", (await seller.call("customer/otp/send", { body: { phone: "5321112233" } })).status === 429);
const code = lastCode();
const wrongCode = code === "000000" ? "111111" : "000000";
const wrong = await seller.call("customer/otp/verify", { body: { phone: "5321112233", code: wrongCode } });
check("yanlış kod kalan hakkı söyler", wrong.data?.result === "wrong" && wrong.data.attemptsLeft === 4);
check("başka numarayla kod geçmez", (await stranger.call("customer/otp/verify", { body: { phone: "5329998877", code } })).data?.result === "none");
const ok = await seller.call("customer/otp/verify", { body: { phone: "5321112233", code } });
check("doğru kodla giriş yapılır, çerez HttpOnly", ok.data?.result === "ok" && seller.jar.has("kz_customer"));
check("kod bir kez kullanılır", (await stranger.call("customer/otp/verify", { body: { phone: "5321112233", code } })).data?.result === "none");
const me = (await seller.call("customer/records", { body: { offers: [], requests: [] } })).data;
check("giriş yapan müşteri tanınır", me.customer === "5321112233" && me.offers.length === 0);
check("girişsiz ziyaretçi tanınmaz", (await stranger.call("customer/records", { body: {} })).data?.customer === null);

const created = await seller.call("offers/create", { body: { phone: "5550001111", fields: offerFields, photos: [photo1] } });
const offer = created.data?.offer;
check("teklif doğrulanmış numarayla oluşur", created.status === 200 && offer.ownerPhone === "5321112233" && offer.phoneVerified === true);
check("yönetici SMS'i varsayılan kapalı", !smsLines().some((sms) => sms.to === "5329990000"));
check("teklif alındı SMS'i varsayılan kapalı", !smsLines().some((sms) => sms.purpose === "offer-received"));
const records = (await seller.call("customer/records", { body: {} })).data;
check("müşteri teklifini anahtarsız görür (her cihazdan)", records.offers.length === 1 && records.offers[0].id === offer.id);
check("başkası teklifi göremez", (await stranger.call("customer/records", { body: {} })).data.offers.length === 0);
check("müşteri kendi teklif fotoğrafını görür", (await seller.raw(`photos/get&id=${photo1.id}`)).status === 200);
check("başkası teklif fotoğrafını göremez", (await stranger.raw(`photos/get&id=${photo1.id}`)).status === 404);

// Admin asks for more information: the seller gets an SMS with the offer link.
let snapshot = (await ali.call("admin/snapshot")).data;
check("panel SMS'in açık olduğunu bilir", snapshot.meta?.sms === true);
const serverOffer = snapshot.offers.find((item) => item.id === offer.id);
const asked = { ...serverOffer, status: "bilgi-bekleniyor", events: [...serverOffer.events, { id: "e1", at: new Date().toISOString(), kind: "durum", status: "bilgi-bekleniyor", message: "İç fotoğraf?" }] };
await ali.call("admin/sync", { body: { changes: [{ kind: "offer", id: offer.id, op: "put", base: snapshot.versions[`offer:${offer.id}`], data: asked }] } });
const statusSms = lastSms("offer-info");
check("durum değişince satıcıya SMS gider", statusSms?.to === "5321112233" && statusSms.text.includes(offer.number) && statusSms.text.includes(`/hesabim/teklif/?id=${offer.id}`));
check("SMS'te takip anahtarı yok", !statusSms.text.includes("&k="));
snapshot = (await ali.call("admin/snapshot")).data;
check("panelde SMS sonucu görünür", snapshot.meta.notifications.some((n) => n.record === `offer:${offer.id}` && n.status === "sent"));
const before = smsLines().length;
const touched = { ...asked, updatedAt: new Date().toISOString() };
await ali.call("admin/sync", { body: { changes: [{ kind: "offer", id: offer.id, op: "put", base: snapshot.versions[`offer:${offer.id}`], data: touched }] } });
check("durum değişmezse SMS gitmez", smsLines().length === before);
const reply = await seller.call("offers/reply", { body: { id: offer.id, message: "Ekledim." } });
check("giriş yapan müşteri anahtarsız yanıt verir", reply.status === 200 && reply.data.offer.status === "inceleniyor");
check("başkası anahtarsız yanıt veremez", (await stranger.call("offers/reply", { body: { id: offer.id, message: "x" } })).status === 404);

// An offer whose number was never verified gets no status SMS.
snapshot = (await ali.call("admin/snapshot")).data;
const current = snapshot.offers.find((item) => item.id === offer.id);
const unverifiedCount = smsLines().length;
await ali.call("admin/sync", {
  body: { changes: [{ kind: "offer", id: offer.id, op: "put", base: snapshot.versions[`offer:${offer.id}`], data: { ...current, phoneVerified: false, status: "reddedildi" } }] },
});
check("doğrulanmamış numaraya durum SMS'i gitmez", smsLines().length === unverifiedCount);

// Part request and "part found" SMS.
check(
  "girişsiz parça talebi reddedilir",
  (await browser().call("requests/create", { body: { part: "RTX 3080", category: "ekran-karti", maxBudget: null, note: "", name: "Biri", phone: "5550001111" } })).status === 401,
);
const request = await seller.call("requests/create", { body: { part: "RTX 3080", category: "ekran-karti", maxBudget: null, note: "", name: "Satıcı", phone: "5550001111" } });
check("talep doğrulanmış numarayla oluşur", request.status === 200 && request.data.request.phone === "5321112233" && !("handled" in request.data.request));
const listing = {
  id: "ilan_sms", title: "RTX 3080 10 GB", category: "ekran-karti", condition: "iyi", price: 15000, summary: "", description: "",
  specs: [], photos: [], status: "yayinda", featured: false, isSample: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), soldAt: null,
};
await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: listing.id, op: "put", base: null, data: listing }] } });
check("ziyaretçi parça bulundu SMS'i gönderemez", (await stranger.call("admin/request-notify", { body: { requestId: request.data.request.id, listingId: listing.id } })).status === 401);
const notified = await ali.call("admin/request-notify", { body: { requestId: request.data.request.id, listingId: listing.id } });
const foundSms = lastSms("part-found");
check("parça bulununca müşteriye SMS gider", notified.status === 200 && notified.data?.sent?.sms === true && foundSms?.to === "5321112233" && foundSms.text.includes("/ilan/?id=ilan_sms"));
const interest = await seller.call("interests/create", { body: { listingId: listing.id, name: "Satıcı", phone: "5321112233", message: "" } });
const savedInterest = (await ali.call("admin/snapshot")).data.interests.find((item) => item.listingId === listing.id);
check("girişli müşterinin ilgi bildirimi doğrulanmış sayılır", interest.status === 200 && savedInterest?.phoneVerified === true);
check("aynı eşleşme iki kez gönderilmez", (await ali.call("admin/request-notify", { body: { requestId: request.data.request.id, listingId: listing.id } })).status === 409);
check("müşteri talebini görür ve geri çeker", (await seller.call("customer/records", { body: {} })).data.requests.length === 1
  && (await seller.call("requests/withdraw", { body: { id: request.data.request.id } })).status === 200);

// Price alert: a signed-in customer follows a listing by SMS.
{
  const sync = async (data) => {
    const versions = (await ali.call("admin/snapshot")).data.versions;
    return ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: data.id, op: "put", base: versions[`listing:${data.id}`] ?? null, data }] } });
  };
  const alertSms = () => smsLines().filter((sms) => sms.purpose === "price-drop");
  const made = await seller.call("alerts/create", { body: { listingId: listing.id } });
  check(
    "girişli müşteri fiyat alarmı kurar (SMS)",
    made.status === 200 && made.data?.channel === "sms" && made.data.alert?.baseline === 15000 && typeof made.data.key === "string",
    JSON.stringify(made),
  );
  const again = await seller.call("alerts/create", { body: { listingId: listing.id } });
  check("aynı ilana ikinci alarm yeni kayıt açmaz", again.status === 200 && again.data?.alert?.id === made.data?.alert?.id);
  check("girişsiz ve e-postasız alarm 422", (await stranger.call("alerts/create", { body: { listingId: listing.id } })).status === 422);
  check("olmayan ilana alarm 404", (await seller.call("alerts/create", { body: { listingId: "yok_boyle" } })).status === 404);
  await sync({ ...listing, price: 14000 });
  const first = alertSms().at(-1);
  check(
    "fiyat düşünce alarm SMS'i gider",
    alertSms().length === 1 && first?.to === "5321112233" && first.text.includes("RTX 3080 10 GB: ₺14.000") && first.text.includes("/ilan/?id=ilan_sms"),
    JSON.stringify(first),
  );
  await sync({ ...listing, price: 14500 });
  await sync({ ...listing, price: 14200 });
  check("son bildirilen fiyatın altına inmeyen düşüş SMS göndermez", alertSms().length === 1);
  await sync({ ...listing, price: 13000 });
  check("artıştan sonra daha düşük fiyatta yeniden SMS gider", alertSms().length === 2);
  await sync({ ...listing, price: 12000, status: "taslak" });
  check("taslağa alınan ilanda fiyat düşüşü SMS göndermez", alertSms().length === 2);
  const mine = await seller.call("alerts/mine", { body: { items: [] } });
  check(
    "müşteri alarmını oturumla görür; yayında olmayan ilanın fiyatı yok",
    mine.status === 200 && mine.data?.alerts?.length === 1 && mine.data.alerts[0].price === null && mine.data.alerts[0].channel === "sms",
    JSON.stringify(mine.data),
  );
  check("başkası alarmı göremez", (await stranger.call("alerts/mine", { body: { items: [] } })).data?.alerts?.length === 0);
  const id = made.data?.alert?.id;
  check("anahtarsız alarm silinemez", (await stranger.call("alerts/remove", { body: { id } })).status === 404);
  check("yanlış anahtarla alarm silinemez", (await stranger.call("alerts/remove", { body: { id, key: "yanlis-anahtar" } })).status === 404);
  // Setting the same alert again gave this device a fresh key; the first one no longer works.
  check("eski anahtar geçersiz olur", (await stranger.call("alerts/remove", { body: { id, key: made.data?.key } })).status === 404);
  check("anahtarla alarm silinir", (await stranger.call("alerts/remove", { body: { id, key: again.data?.key } })).status === 200);
  check("silinen alarm listelenmez", (await seller.call("alerts/mine", { body: { items: [] } })).data?.alerts?.length === 0);
}

// Visit times: the admin confirms or proposes a time; only a number confirmed with a code hears about it.
{
  const istanbulDay = (offset) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  await ali.call("admin/settings", { body: { meeting: { days: [1, 2, 3, 4, 5, 6, 7], slots: ["sabah", "aksam"], place: "Test buluşma noktası" } } });
  const visitListing = { ...listing, id: "ilan_gorme", title: "RX 6700 XT", price: 11000, status: "yayinda" };
  await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: visitListing.id, op: "put", base: null, data: visitListing }] } });
  const visitSms = (purpose) => smsLines().filter((sms) => sms.purpose === purpose);
  const stored = async (id) => (await ali.call("admin/snapshot")).data.interests.find((item) => item.id === id);
  const saveInterest = async (data) => {
    const versions = (await ali.call("admin/snapshot")).data.versions;
    return ali.call("admin/sync", { body: { changes: [{ kind: "interest", id: data.id, op: "put", base: versions[`interest:${data.id}`], data }] } });
  };
  const evening = { date: istanbulDay(1), slot: "aksam" };
  const morning = { date: istanbulDay(2), slot: "sabah" };
  const left = await seller.call("interests/create", { body: { listingId: visitListing.id, name: "Ali", phone: "5321112233", visitOptions: [evening, morning] } });
  check("girişli müşteri seçenekli ilgi bırakır", left.status === 200 && left.data?.interest?.visit?.options?.length === 2, JSON.stringify(left.data));
  const id = left.data?.interest?.id;
  const first = await stored(id);
  const confirmedAt = new Date().toISOString();
  const saved = await saveInterest({ ...first, visit: { ...first.visit, status: "onaylandi", time: evening, changedAt: confirmedAt } });
  const confirmedSms = visitSms("visit-confirmed");
  check(
    "onaylanan görme zamanı doğrulanmış numaraya SMS ile gider",
    saved.status === 200 && confirmedSms.length === 1 && confirmedSms[0].to === "5321112233"
      && confirmedSms[0].text.includes('"RX 6700 XT" için görme zamanın onaylandı:') && confirmedSms[0].text.includes("Akşam")
      && confirmedSms[0].text.includes("/hesabim/#ilgilerim") && !confirmedSms[0].text.includes("Ali"),
    JSON.stringify(confirmedSms),
  );
  await saveInterest(await stored(id));
  check("değişmeden yeniden kaydedince yeni SMS gitmez", visitSms("visit-confirmed").length === 1 && visitSms("visit-proposed").length === 0);
  const second = await stored(id);
  await saveInterest({ ...second, visit: { ...second.visit, status: "onerildi", time: morning, changedAt: new Date().toISOString() } });
  const proposedSms = visitSms("visit-proposed");
  check(
    "başka zaman önerilince SMS gider",
    proposedSms.length === 1 && proposedSms[0].text.includes("görme zamanı önerdik:") && proposedSms[0].text.includes("Sabah") && proposedSms[0].text.includes("Uymuyorsa bize yaz."),
    JSON.stringify(proposedSms),
  );
  const own = await seller.call("customer/records", { body: {} });
  check(
    "müşteri kendi ilgisini ve önerilen zamanı oturumla görür",
    own.data?.interests?.some((item) => item.id === id && item.visit?.status === "onerildi" && item.visit.time?.slot === "sabah"),
    JSON.stringify(own.data?.interests),
  );

  // A visitor who is not signed in types someone else's number.
  const typed = await stranger.call("interests/create", { body: { listingId: visitListing.id, name: "Başkası", phone: "5384445566", visitOptions: [evening] } });
  check("girişsiz yazılan numaralı ilgi kaydedilir", typed.status === 200 && typeof typed.data?.key === "string");
  const owner = browser();
  await owner.call("customer/otp/send", { body: { phone: "5384445566" } });
  await owner.call("customer/otp/verify", { body: { phone: "5384445566", code: lastCode() } });
  const ownerRecords = await owner.call("customer/records", { body: {} });
  check(
    "başkasının yazdığı ilgi numaranın sahibinin Hesabım'ında görünmez",
    ownerRecords.data?.customer === "5384445566" && Array.isArray(ownerRecords.data.interests) && ownerRecords.data.interests.length === 0,
    JSON.stringify(ownerRecords.data),
  );
  const typedStored = await stored(typed.data?.interest?.id);
  await saveInterest({ ...typedStored, visit: { ...typedStored.visit, status: "onaylandi", time: evening, changedAt: new Date().toISOString() } });
  check("doğrulanmamış numaraya görme zamanı SMS'i gitmez", visitSms("visit-confirmed").length === 1);
  // The panel cannot turn a typed number into a confirmed one: the server keeps what it stored.
  const forged = await stored(typed.data?.interest?.id);
  await saveInterest({ ...forged, phoneVerified: true, visit: { ...forged.visit, status: "onerildi", time: morning, changedAt: new Date().toISOString() } });
  check(
    "panelden gelen phoneVerified yok sayılır, SMS gitmez",
    visitSms("visit-proposed").length === 1 && (await stored(forged.id))?.phoneVerified === false
      && (await owner.call("customer/records", { body: {} })).data?.interests?.length === 0,
  );
}

// A reserved listing back on sale: only those who asked while it was reserved hear about it, once.
{
  const reserved = { ...listing, id: "ilan_rezerve", title: "RTX 3060 Ti", price: 9000, status: "yayinda" };
  const syncListing = async (data) => {
    const versions = (await ali.call("admin/snapshot")).data.versions;
    return ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: data.id, op: "put", base: versions[`listing:${data.id}`] ?? null, data }] } });
  };
  const availableSms = () => smsLines().filter((sms) => sms.purpose === "listing-available");
  await syncListing(reserved);
  const early = await seller.call("interests/create", { body: { listingId: reserved.id, name: "Ali", phone: "5321112233" } });
  await syncListing({ ...reserved, status: "rezerve" });
  const waiting = await seller.call("interests/create", { body: { listingId: reserved.id, name: "Ali", phone: "5321112233" } });
  check("rezerve ilana bırakılan ilgi sıraya girer", early.data?.interest?.queued === false && waiting.data?.interest?.queued === true, JSON.stringify(waiting.data));
  await syncListing({ ...reserved, status: "yayinda" });
  const sent = availableSms();
  check(
    "ilan yeniden satışa çıkınca yalnızca sıradaki ilgiye SMS gider",
    sent.length === 1 && sent[0].to === "5321112233" && sent[0].text === `Kurozen Gear: sırada beklediğin "RTX 3060 Ti" yeniden satışta. ${sent[0].text.split(" ").at(-1)}`
      && sent[0].text.includes("/ilan/?id=ilan_rezerve"),
    JSON.stringify(sent),
  );
  await syncListing({ ...reserved, status: "rezerve" });
  await syncListing({ ...reserved, status: "yayinda" });
  check("aynı sıra ikinci kez haber almaz", availableSms().length === 1);
}

// "Bana sistem topla": the signed-in customer hears when the proposal is ready, once.
{
  const buildSms = () => smsLines().filter((sms) => sms.purpose === "build-ready");
  const body = { budget: 25000, usage: "yayin", apps: "OBS", includeMonitor: true, includePeripherals: false, note: "", name: "Ali" };
  check("SMS açıkken girişsiz sistem talebi bırakılamaz", (await stranger.call("builds/create", { body: { ...body, phone: "5384445566" } })).status >= 400);
  const made = await seller.call("builds/create", { body });
  check("girişli müşteri sistem talebi bırakır", made.status === 200 && typeof made.data?.key === "string", JSON.stringify(made.data));
  const id = made.data?.build?.id;
  const save = async (proposal) => {
    const snap = (await ali.call("admin/snapshot")).data;
    const stored = snap.builds.find((item) => item.id === id);
    return ali.call("admin/sync", { body: { changes: [{ kind: "build-request", id, op: "put", base: snap.versions[`build-request:${id}`], data: { ...stored, ...(proposal ? { proposal } : {}) } }] } });
  };
  await save({ text: "Yayın için dengeli bir sistem.", listingIds: [], at: new Date().toISOString() });
  const sent = buildSms();
  check(
    "öneri yazılınca SMS gider; bağlantıda anahtar yok",
    sent.length === 1 && sent[0].to === "5321112233" && sent[0].text.startsWith("Kurozen Gear: sistem önerimiz hazır. ") && sent[0].text.includes(`/hesabim/sistem/?id=${id}`) && !sent[0].text.includes("&k="),
    JSON.stringify(sent),
  );
  await save(null);
  check("aynı öneri yeniden kaydedilince yeni SMS gitmez", buildSms().length === 1);
  check("müşteri talebini oturumla görür", (await seller.call("customer/records", { body: {} })).data?.builds?.some((item) => item.id === id && item.proposal?.text));
}

// Lockout: five wrong codes cancel the code.
const other = browser();
await other.call("customer/otp/send", { body: { phone: "5324445566" } });
let result;
for (let i = 0; i < 5; i += 1) result = (await other.call("customer/otp/verify", { body: { phone: "5324445566", code: wrongCode } })).data;
check("beş yanlış denemede kod iptal edilir", result?.result === "locked");
check("iptal edilen kod artık geçmez", (await other.call("customer/otp/verify", { body: { phone: "5324445566", code: lastCode() } })).data?.result === "none");

check("çıkış yapınca müşteri oturumu kapanır", (await seller.call("customer/logout", { body: {} })).status === 200
  && (await seller.call("customer/records", { body: {} })).data.customer === null);

// Switching SMS off again: number-only sign-in, and a leftover session never claims another number.
const leftover = browser();
await leftover.call("customer/otp/send", { body: { phone: "5361112233" } });
await leftover.call("customer/otp/verify", { body: { phone: "5361112233", code: lastCode() } });
await ali.call("admin/sms-switch", { body: { on: false } });
const leftoverPhoto = (await leftover.upload(PNG)).data;
const typed = await leftover.call("offers/create", { body: { phone: "5369998877", fields: offerFields, photos: [leftoverPhoto] } });
check("SMS kapalıyken eski oturum başka numarayı sahiplenemez", typed.status === 200 && typed.data.offer.phoneVerified !== true && typed.data.offer.ownerPhone === "5369998877");
check("SMS kapatılınca kod istenmez", (await browser().call("auth/config")).data?.sms === false);
const plain = browser();
const plainPhoto = (await plain.upload(PNG)).data;
const plainOffer = await plain.call("offers/create", { body: { phone: "5357778899", fields: offerFields, photos: [plainPhoto] } });
check("SMS kapalıyken numarayla teklif gönderilir", plainOffer.status === 200 && typeof plainOffer.data.key === "string" && plainOffer.data.offer.phoneVerified !== true);

console.log(failures ? `\n${failures} kontrol başarısız.` : "\nTüm SMS kontrolleri geçti.");
process.exit(failures ? 1 : 0);
