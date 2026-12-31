/**
 * End-to-end test for the PHP API (server/api) against a fresh, empty database.
 *
 *   php -S 127.0.0.1:8090 -t out   (with server/api copied to out/api and a test config.php)
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-test.mjs
 *
 * Never point this at the live site: it runs setup and creates accounts.
 */
import crypto from "node:crypto";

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

// ---- setup
const setupPage = await fetch(`${BASE}/setup.php`).then((r) => r.text());
check("kurulum formu açılır", setupPage.includes("Hesapları oluştur"));
const wrong = await postSetup({ db_pass: "yanlis", u1: "alierenconba", p1: "GeciciSifre-123", r1: "GeciciSifre-123" });
check("yanlış veritabanı şifresiyle kurulum reddedilir", wrong.includes("eşleşmiyor"));
const short = await postSetup({ db_pass: DB_PASS, u1: "alierenconba", p1: "kisa", r1: "kisa" });
check("kısa şifre reddedilir", short.includes("en az 10"));
const done = await postSetup({
  db_pass: DB_PASS,
  u1: "alierenconba", n1: "Ali Eren", p1: "GeciciSifre-123", r1: "GeciciSifre-123",
  u2: "atakananilates", n2: "Atakan", p2: "GeciciSifre-123", r2: "GeciciSifre-123",
});
check("kurulum iki hesap oluşturur", done.includes("Hesaplar oluşturuldu") && done.includes("atakananilates"));
const again = await postSetup({ db_pass: DB_PASS, u1: "saldirgan", p1: "GeciciSifre-123", r1: "GeciciSifre-123" });
check("kurulum ikinci kez çalışmaz", again.includes("zaten tamamlanmış"));

// ---- auth
const ali = browser();
check("oturum yokken me boş döner", (await ali.call("auth/me")).data?.user === null);
check("yanlış şifre 401", (await ali.call("auth/login", { body: { username: "alierenconba", password: "yanlis-sifre-1" } })).status === 401);
const noHeader = await fetch(`${BASE}/?r=auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
check("özel başlık olmadan POST reddedilir (CSRF)", noHeader.status === 403);
check(
  "başka siteden gelen istek reddedilir (Origin)",
  (await ali.call("auth/login", { body: { username: "x", password: "y" }, headers: { origin: "https://kotu.example" } })).status === 403,
);
const login = await ali.call("auth/login", { body: { username: "AliErenconba", password: "GeciciSifre-123" } });
check("doğru şifreyle giriş (kullanıcı adı büyük/küçük harf duyarsız)", login.status === 200 && login.data.user.username === "alierenconba");
check("ilk girişte şifre değiştirme zorunlu", login.data.user.mustChangePassword === true);
check("şifre değişmeden kullanıcı listesi kapalı", (await ali.call("users/list")).status === 403);
check("mevcut şifre yanlışsa değişmez", (await ali.call("auth/password", { body: { current: "yanlis", next: "AliYeniSifre-2027" } })).status === 422);
check("aynı şifre kabul edilmez", (await ali.call("auth/password", { body: { current: "GeciciSifre-123", next: "GeciciSifre-123" } })).status === 422);
const changed = await ali.call("auth/password", { body: { current: "GeciciSifre-123", next: "AliYeniSifre-2027" } });
check("şifre değişir ve oturum sürer", changed.status === 200 && changed.data.user.mustChangePassword === false);
check("kullanıcı listesi açılır", (await ali.call("users/list")).data?.users?.length === 2);

// ---- users
const created = await ali.call("users/create", { body: { username: "yeni.kisi", displayName: "Yeni Kişi", password: "YeniGecici-999" } });
check("yönetici yeni kullanıcı ekler", created.status === 200 && created.data.users.some((u) => u.username === "yeni.kisi" && u.mustChangePassword));
check("aynı kullanıcı adı eklenemez", (await ali.call("users/create", { body: { username: "yeni.kisi", displayName: "", password: "YeniGecici-999" } })).status === 409);
check("geçersiz kullanıcı adı reddedilir", (await ali.call("users/create", { body: { username: "Ö z", displayName: "", password: "YeniGecici-999" } })).status === 422);

const atakan = browser();
await atakan.call("auth/login", { body: { username: "atakananilates", password: "GeciciSifre-123" } });
await atakan.call("auth/password", { body: { current: "GeciciSifre-123", next: "AtakanSifre-2027" } });
const atakanMe = (await atakan.call("auth/me")).data.user;

// ---- messages
const aliMe = (await ali.call("auth/me")).data.user;
const sent = await ali.call("messages/send", { body: { to: atakanMe.id, body: "Selam, RTX 3070 ilanını yayınladım." } });
check("mesaj gönderilir", sent.status === 200 && sent.data.message.body.includes("RTX 3070"));
check("boş mesaj gönderilmez", (await ali.call("messages/send", { body: { to: atakanMe.id, body: "   " } })).status === 422);
check("kendine mesaj gönderilmez", (await ali.call("messages/send", { body: { to: aliMe.id, body: "x" } })).status === 400);
check("alıcıda okunmamış 1", (await atakan.call("messages/unread")).data.unread === 1);
const conversations = (await atakan.call("messages/conversations")).data.conversations;
check("sohbet listesinde gönderen ve son mesaj görünür", conversations[0]?.user.id === aliMe.id && conversations[0]?.unread === 1);
const thread = (await atakan.call(`messages/thread&with=${aliMe.id}`)).data.messages;
check("konuşma okunur", thread.length === 1 && thread[0].from === aliMe.id);
await atakan.call("messages/read", { body: { with: aliMe.id } });
check("okundu işaretlenir", (await atakan.call("messages/unread")).data.unread === 0);
await atakan.call("messages/send", { body: { to: aliMe.id, body: "Tamam, gördüm." } });
const newer = (await ali.call(`messages/thread&with=${atakanMe.id}&after=${thread[0].id}`)).data.messages;
check("yalnızca yeni mesajlar çekilebilir", newer.length === 1 && newer[0].body === "Tamam, gördüm.");
const outsider = browser();
check("oturumsuz mesaj okunamaz", (await outsider.call(`messages/thread&with=${aliMe.id}`)).status === 401);

// ---- deactivate and reset
const yeni = browser();
await yeni.call("auth/login", { body: { username: "yeni.kisi", password: "YeniGecici-999" } });
const yeniId = created.data.users.find((u) => u.username === "yeni.kisi").id;
check("kendi hesabını pasifleştiremez", (await ali.call("users/update", { body: { id: aliMe.id, active: false } })).status === 422);
await ali.call("users/update", { body: { id: yeniId, active: false } });
check("pasif kullanıcının oturumu kapanır", (await yeni.call("auth/me")).data.user === null);
check("pasif kullanıcı giriş yapamaz", (await yeni.call("auth/login", { body: { username: "yeni.kisi", password: "YeniGecici-999" } })).status === 401);
await ali.call("users/reset", { body: { id: atakanMe.id, password: "SifirlananSifre-1" } });
check("şifre sıfırlanınca eski oturum kapanır", (await atakan.call("auth/me")).data.user === null);
const relog = await atakan.call("auth/login", { body: { username: "atakananilates", password: "SifirlananSifre-1" } });
check("sıfırlanan şifreyle giriş, yeniden değiştirme zorunlu", relog.status === 200 && relog.data.user.mustChangePassword);

// ---- stats
const visitor = browser();
await visitor.call("stats/view", { body: { listing: "ornek-rtx-3070" } });
await visitor.call("stats/view", { body: { listing: "ornek-rtx-3070" } });
await visitor.call("stats/favorite", { body: { listing: "ornek-rtx-3070", on: true } });
await visitor.call("stats/favorite", { body: { listing: "ornek-rtx-3070", on: true } });
const publicStats = (await visitor.call("stats/get&ids=ornek-rtx-3070,ornek-i5-12400f")).data;
check("ziyaretçi favori sayısını görür, tekrarlar sayılmaz", publicStats.stats["ornek-rtx-3070"].favorites === 1);
check("ziyaretçi görüntülenme sayısını göremez", publicStats.stats["ornek-rtx-3070"].views === undefined && publicStats.admin === false);
const adminStats = (await ali.call("stats/get&ids=ornek-rtx-3070")).data;
check("yönetici görüntülenmeyi görür, aynı gün tekrar sayılmaz", adminStats.stats["ornek-rtx-3070"].views === 1);
await visitor.call("stats/favorite", { body: { listing: "ornek-rtx-3070", on: false } });
check("favoriden çıkınca sayı düşer", (await visitor.call("stats/get&ids=ornek-rtx-3070")).data.stats["ornek-rtx-3070"].favorites === 0);
check("geçersiz ilan kimliği reddedilir", (await visitor.call("stats/view", { body: { listing: "../x" } })).status === 400);

// ---- records: offers
const seller = browser();
const offerFields = {
  title: "Oyun sistemi", cpu: "Ryzen 5 5600", gpu: "RTX 3060", ram: "16 GB", storage: "1 TB NVMe", motherboard: "",
  psu: "", caseAndOther: "", usage: "Günlük oyun", knownIssues: "", hasBox: true, hasInvoice: false, accessories: "",
  expectedPrice: "25.000", description: "",
};
check("ziyaretçi ilan fotoğrafı yükleyemez", (await seller.upload(PNG, "&scope=listing")).status === 401);
check("resim olmayan dosya reddedilir", (await seller.upload(Buffer.from("merhaba"), "", "image/png")).status === 422);
const sellerPhoto = (await seller.upload(PNG)).data;
check("müşteri teklif fotoğrafı yükler", typeof sellerPhoto?.id === "string" && typeof sellerPhoto?.claim === "string");
check(
  "fotoğrafsız teklif reddedilir",
  (await seller.call("offers/create", { body: { phone: "5321234567", fields: offerFields, photos: [] } })).status === 422,
);
check(
  "yanlış talep koduyla fotoğraf eklenemez",
  (await seller.call("offers/create", { body: { phone: "5321234567", fields: offerFields, photos: [{ id: sellerPhoto.id, claim: "x" }] } })).status === 422,
);
check(
  "zorunlu alan boşsa reddedilir",
  (await seller.call("offers/create", { body: { phone: "5321234567", fields: { ...offerFields, cpu: " " }, photos: [{ ...sellerPhoto, alt: "ön" }] } })).status === 422,
);
const createdOffer = await seller.call("offers/create", {
  body: { phone: "5321234567", fields: offerFields, photos: [{ ...sellerPhoto, alt: "ön" }] },
});
const offerId = createdOffer.data?.offer?.id;
const offerKey = createdOffer.data?.key;
check("teklif oluşur, numara ve anahtar döner", createdOffer.status === 200 && /^KZ-\d{4}-0001$/.test(createdOffer.data.offer.number) && typeof offerKey === "string");
const mine = (await seller.call("offers/mine", { body: { items: [{ id: offerId, key: offerKey }, { id: offerId, key: "yanlis" }] } })).data;
check("müşteri kendi teklifini anahtarla görür, yanlış anahtar boş döner", mine.offers.length === 1 && mine.missing.length === 1);
check("özel fotoğraf anahtarsız açılmaz", (await outsider.raw(`photos/get&id=${sellerPhoto.id}`)).status === 404);
const keyed = await outsider.raw(`photos/get&id=${sellerPhoto.id}&k=${offerKey}`);
check("özel fotoğraf anahtarla açılır, metadata temizlenmiş webp", keyed.status === 200 && keyed.type === "image/webp" && keyed.cache.startsWith("private"));
check("yönetici özel fotoğrafı görür", (await ali.raw(`photos/get&id=${sellerPhoto.id}`)).status === 200);
check("ziyaretçi tüm verileri çekemez", (await outsider.call("admin/snapshot")).status === 401);
check("ziyaretçi kayıt yazamaz", (await outsider.call("admin/sync", { body: { changes: [] } })).status === 401);

let snapshot = (await ali.call("admin/snapshot")).data;
const serverOffer = snapshot.offers.find((offer) => offer.id === offerId);
check("yönetici teklifi telefonla birlikte görür", serverOffer?.ownerPhone === "5321234567" && snapshot.versions[`offer:${offerId}`] === 1);
const asked = {
  ...serverOffer,
  status: "bilgi-bekleniyor",
  updatedAt: new Date().toISOString(),
  events: [
    ...serverOffer.events,
    { id: `${offerId}_e1`, at: new Date().toISOString(), kind: "durum", status: "bilgi-bekleniyor", message: "Kasanın arka fotoğrafı?", note: "Fiyat yüksek" },
    { id: `${offerId}_e2`, at: new Date().toISOString(), kind: "dahili-not", note: "Gizli not" },
  ],
};
const synced = await ali.call("admin/sync", { body: { changes: [{ kind: "offer", id: offerId, op: "put", base: 1, data: asked }] } });
check("yönetici teklif durumunu değiştirir", synced.status === 200 && synced.data.versions[`offer:${offerId}`] === 2);
check(
  "eski sürüme dayalı değişiklik reddedilir (409)",
  (await ali.call("admin/sync", { body: { changes: [{ kind: "offer", id: offerId, op: "put", base: 1, data: serverOffer }] } })).status === 409,
);
const sellerSees = (await seller.call("offers/mine", { body: { items: [{ id: offerId, key: offerKey }] } })).data.offers[0];
check(
  "müşteri dahili notları göremez",
  sellerSees.status === "bilgi-bekleniyor" && !sellerSees.events.some((event) => event.kind === "dahili-not" || event.note),
);
const replyPhoto = (await seller.upload(PNG)).data;
const reply = await seller.call("offers/reply", { body: { id: offerId, key: offerKey, message: "Ekledim.", photos: [{ ...replyPhoto, alt: "arka" }] } });
check("müşteri istenen bilgiyi yanıtlar", reply.status === 200 && reply.data.offer.status === "inceleniyor" && reply.data.offer.photos.length === 2);
check("bilgi beklenmezken yanıt verilemez", (await seller.call("offers/reply", { body: { id: offerId, key: offerKey, message: "Tekrar" } })).status === 422);
check("yanlış anahtarla yanıt verilemez", (await outsider.call("offers/reply", { body: { id: offerId, key: "yanlis", message: "x" } })).status === 404);

check("NetGSM ayarı yokken SMS açılamaz", (await ali.call("admin/sms-switch", { body: { on: true } })).status === 422);

// Price offer: the seller accepts or declines it with the offer's key.
check("fiyat teklifi yokken karar verilemez", (await seller.call("offers/decide", { body: { id: offerId, key: offerKey, accept: true } })).status === 422);
snapshot = (await ali.call("admin/snapshot")).data;
const reviewed = snapshot.offers.find((offer) => offer.id === offerId);
const priced = {
  ...reviewed,
  status: "teklif-verildi",
  quotedPrice: 21000,
  events: [...reviewed.events, { id: `${offerId}_e9`, at: new Date().toISOString(), kind: "durum", status: "teklif-verildi", price: 21000 }],
};
await ali.call("admin/sync", { body: { changes: [{ kind: "offer", id: offerId, op: "put", base: snapshot.versions[`offer:${offerId}`], data: priced }] } });
check("yanlış anahtarla fiyat teklifi yanıtlanamaz", (await outsider.call("offers/decide", { body: { id: offerId, key: "yanlis", accept: true } })).status === 404);
const decided = await seller.call("offers/decide", { body: { id: offerId, key: offerKey, accept: false, message: "25 bin olur" } });
check(
  "satıcı fiyat teklifini reddeder",
  decided.status === 200 && decided.data.offer.status === "reddedildi" && decided.data.offer.events.at(-1).kind === "satici-karari" && decided.data.offer.events.at(-1).message === "25 bin olur",
);
check("karar bir kez verilir", (await seller.call("offers/decide", { body: { id: offerId, key: offerKey, accept: true } })).status === 422);

// ---- records: listings, interests, requests
const listingPhoto = (await ali.upload(PNG, "&scope=listing")).data;
const listing = {
  id: "ilan_test1", title: "RTX 3070", category: "ekran-karti", condition: "iyi", price: 12000, summary: "Temiz kart", brand: "NVIDIA", hasBox: true,
  description: "", specs: [], photos: [{ kind: "server", id: listingPhoto.id, alt: "kart" }], status: "yayinda", featured: false,
  isSample: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), soldAt: null,
};
const draft = { ...listing, id: "ilan_test2", status: "taslak", photos: [] };
const putListing = await ali.call("admin/sync", {
  body: { changes: [{ kind: "listing", id: listing.id, op: "put", base: null, data: listing }, { kind: "listing", id: draft.id, op: "put", base: null, data: draft }] },
});
check("yönetici ilan yayınlar", putListing.status === 200);
const publicData = (await outsider.call("data/public")).data;
check("ziyaretçi yalnızca yayındaki ilanı görür", publicData.listings.length === 1 && publicData.listings[0].id === listing.id);
check("marka ve kutu bilgisi ilanla saklanır", publicData.listings[0].brand === "NVIDIA" && publicData.listings[0].hasBox === true);
check("ilan fotoğrafı herkese açık", (await outsider.raw(`photos/get&id=${listingPhoto.id}`)).cache?.startsWith("public"));
{
  const card = await outsider.raw(`photos/card&id=${listingPhoto.id}`);
  check("e-posta için ilan fotoğrafının kırpılmış sürümü verilir", card.status === 200 && card.type === "image/jpeg" && card.cache?.startsWith("public"), JSON.stringify(card));
  check("özel fotoğrafın e-posta sürümü verilmez", (await ali.raw(`photos/card&id=${sellerPhoto.id}`)).status === 404);
}
check(
  "var olan kaydı yeni diye yazmak reddedilir",
  (await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: listing.id, op: "put", base: null, data: listing }] } })).status === 409,
);
// İlan alanları: kategori şablonuna göre doğrulanır.
{
  const laptop = { ...listing, id: "ilan_alan1", category: "dizustu", photos: [], attributes: { cpuBrand: "AMD", ramGb: 16, screenInch: 15.6, touchscreen: false, os: "Windows 11" } };
  const put = (data, base = null) => ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: data.id, op: "put", base, data }] } });
  const saved = await put(laptop);
  check("geçerli ilan alanları kaydedilir", saved.status === 200);
  const shown = (await outsider.call("data/public")).data.listings.find((item) => item.id === laptop.id);
  check("ilan alanları herkese açık veride aynen döner", JSON.stringify(shown?.attributes) === JSON.stringify(laptop.attributes));
  const wrongKey = await put({ ...laptop, id: "ilan_alan2", attributes: { socket: "AM4" } });
  check("şablonda olmayan alan 422", wrongKey.status === 422);
  const wrongOption = await put({ ...laptop, id: "ilan_alan3", category: "telefon", attributes: { color: "Turuncu" } });
  check("seçenek dışı değer 422 ve etiketi söyler", wrongOption.status === 422 && wrongOption.data.error.includes("Renk"));
  check("sınır dışı sayı 422", (await put({ ...laptop, id: "ilan_alan4", category: "telefon", attributes: { batteryHealth: 140 } })).status === 422);
  check("yanlış türde değer 422", (await put({ ...laptop, id: "ilan_alan5", attributes: { touchscreen: "evet" } })).status === 422);
  const old = await put({ ...listing, id: "ilan_alan6", photos: [] });
  check("alanı olmayan eski biçim ilan kaydedilir", old.status === 200);
  // Later checks count the public listings, so these test listings go again.
  const versions = { ...saved.data.versions, ...old.data.versions };
  await ali.call("admin/sync", {
    body: { changes: ["ilan_alan1", "ilan_alan6"].map((id) => ({ kind: "listing", id, op: "delete", base: versions[`listing:${id}`] })) },
  });
}
// Fiyat geçmişi: sunucu kendisi hesaplar, istemcinin yazdığı önceki fiyat sayılmaz.
{
  const id = "ilan_fiyat1";
  const put = (data, base) => ali.call("admin/sync", { body: { changes: [{ kind: "listing", id, op: "put", base, data }] } });
  const publicCopy = async () => (await outsider.call("data/public")).data.listings.find((item) => item.id === id);
  const first = await put({ ...listing, id, photos: [], price: 10000, previousPrice: 40000, priceDroppedAt: "2026-01-01T00:00:00Z" }, null);
  check("yeni ilanda istemcinin önceki fiyatı yok sayılır", first.status === 200 && (await publicCopy())?.previousPrice === undefined);
  const dropped = await put({ ...listing, id, photos: [], price: 9000, previousPrice: 50000 }, first.data.versions[`listing:${id}`]);
  const afterDrop = await publicCopy();
  check(
    "fiyat düşünce önceki fiyat sunucuda yazılır",
    dropped.status === 200 && afterDrop?.previousPrice === 10000 && typeof afterDrop?.priceDroppedAt === "string" && afterDrop.priceDroppedAt !== "",
  );
  const renamed = await put({ ...listing, id, photos: [], price: 9000, title: "Yeni başlık" }, dropped.data.versions[`listing:${id}`]);
  const afterRename = await publicCopy();
  check("fiyat değişmeyince düşüş bilgisi korunur", renamed.status === 200 && afterRename?.previousPrice === 10000 && afterRename?.priceDroppedAt === afterDrop?.priceDroppedAt);
  const raised = await put({ ...listing, id, photos: [], price: 9500, previousPrice: 10000 }, renamed.data.versions[`listing:${id}`]);
  const afterRaise = await publicCopy();
  check("fiyat artınca düşüş bilgisi silinir", raised.status === 200 && afterRaise?.previousPrice === undefined && afterRaise?.priceDroppedAt === undefined);
  await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id, op: "delete", base: raised.data.versions[`listing:${id}`] }] } });
}
check("ilgi bildirimi gönderilir", (await outsider.call("interests/create", { body: { listingId: listing.id, name: "Mehmet", phone: "5329876543", message: "Hâlâ satılık mı?" } })).status === 200);
check("taslak ilana ilgi bildirilemez", (await outsider.call("interests/create", { body: { listingId: draft.id, name: "Mehmet", phone: "5329876543" } })).status === 404);
check("geçersiz telefon reddedilir", (await outsider.call("interests/create", { body: { listingId: listing.id, name: "Mehmet", phone: "123" } })).status === 422);
{
  const before = (await ali.call("admin/snapshot")).data.versions[`listing:${listing.id}`];
  const reserved = await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: listing.id, op: "put", base: before, data: { ...listing, status: "rezerve" } }] } });
  const shown = (await outsider.call("data/public")).data.listings;
  check("rezerve ilan ziyaretçiye görünür", reserved.status === 200 && shown.some((item) => item.id === listing.id && item.status === "rezerve"));
  check("rezerve ilana sıraya girilir", (await outsider.call("interests/create", { body: { listingId: listing.id, name: "Ece", phone: "5329876500" } })).status === 200);
  await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: listing.id, op: "put", base: reserved.data.versions[`listing:${listing.id}`], data: listing }] } });
}
// ---- v0.11.0: meeting settings and visit options on an interest
{
  const istanbulDay = (offset) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  const guest = browser();
  const ask = (visitOptions) => guest.call("interests/create", { body: { listingId: listing.id, name: "Zeynep", phone: "5329876502", visitOptions } });
  check("buluşma ayarı yokken herkese kapalı", (await guest.call("auth/config")).data.meeting === null);
  const closed = await ask([{ date: istanbulDay(1), slot: "aksam" }]);
  check("buluşma kapalıyken zaman seçilemez", closed.status === 422 && closed.data.error === "Görme zamanı seçimi şu an kapalı.", JSON.stringify(closed.data));
  check("hatalı buluşma ayarı reddedilir", (await ali.call("admin/settings", { body: { meeting: { days: [8], slots: ["aksam"], place: "" } } })).status === 422);
  check("bilinmeyen saat aralığı reddedilir", (await ali.call("admin/settings", { body: { meeting: { days: [1], slots: ["gece"], place: "" } } })).status === 422);
  const meeting = { days: [1, 2, 3, 4, 5, 6, 7], slots: ["aksam"], place: "" };
  const savedMeeting = await ali.call("admin/settings", { body: { meeting } });
  check("buluşma ayarı kaydedilir", savedMeeting.status === 200 && JSON.stringify(savedMeeting.data.meeting) === JSON.stringify(meeting), JSON.stringify(savedMeeting.data?.meeting));
  check("buluşma ayarı sitede görünür", JSON.stringify((await guest.call("auth/config")).data.meeting) === JSON.stringify(meeting));
  check("pencere dışı tarih reddedilir", (await ask([{ date: istanbulDay(8), slot: "aksam" }])).status === 422);
  check("bugün seçilemez", (await ask([{ date: istanbulDay(0), slot: "aksam" }])).status === 422);
  check("izinsiz saat aralığı reddedilir", (await ask([{ date: istanbulDay(1), slot: "sabah" }])).status === 422);
  const four = [1, 2, 3, 4].map((offset) => ({ date: istanbulDay(offset), slot: "aksam" }));
  check("en fazla 3 seçenek", (await ask(four)).status === 422);
  const chosen = await ask([{ date: istanbulDay(1), slot: "aksam" }, { date: istanbulDay(2), slot: "aksam" }]);
  check(
    "seçenekli ilgi kaydedilir, anahtar döner",
    chosen.status === 200 && typeof chosen.data.key === "string" && chosen.data.interest?.visit?.status === "bekliyor" && chosen.data.interest.visit.options.length === 2
      && chosen.data.interest.phone === undefined,
    JSON.stringify(chosen.data),
  );
  const plain = await ask(undefined);
  check("seçeneksiz ilgide görme zamanı yok", plain.status === 200 && plain.data.interest?.visit === undefined);
  const mine = await guest.call("customer/records", {
    body: { interests: [{ id: chosen.data.interest.id, key: chosen.data.key }, { id: plain.data.interest.id, key: "yanlis-anahtar" }] },
  });
  check(
    "anahtarla ilgi ve görme zamanı Hesabım'a gelir",
    mine.status === 200 && mine.data.interests?.length === 1 && mine.data.interests[0].id === chosen.data.interest.id
      && mine.data.interests[0].visit?.status === "bekliyor" && mine.data.interests[0].phone === undefined,
    JSON.stringify(mine.data),
  );
  check("yanlış anahtarlı ilgi missingInterests'e düşer", JSON.stringify(mine.data.missingInterests) === JSON.stringify([plain.data.interest.id]));
  // No SMS and no e-mail set up here: proposing a time saves the change and sends nothing.
  const snap = (await ali.call("admin/snapshot")).data;
  const stored = snap.interests.find((item) => item.id === plain.data.interest.id);
  const proposal = { ...stored, visit: { options: [], status: "onerildi", time: { date: istanbulDay(3), slot: "sabah" }, changedAt: new Date().toISOString() } };
  const proposed = await ali.call("admin/sync", {
    body: { changes: [{ kind: "interest", id: stored.id, op: "put", base: snap.versions[`interest:${stored.id}`], data: proposal }] },
  });
  const after = (await ali.call("admin/snapshot")).data;
  check(
    "kanal yokken zaman önerisi kaydedilir, gönderim olmaz",
    proposed.status === 200 && after.interests.find((item) => item.id === stored.id)?.visit?.status === "onerildi"
      && !(after.meta?.notifications ?? []).some((item) => item.purpose.startsWith("visit-")),
    JSON.stringify(proposed.data),
  );
  await ali.call("admin/settings", { body: { meeting: { days: [], slots: ["aksam"], place: "" } } });
  check("boş gün listesi buluşmayı kapatır", (await guest.call("auth/config")).data.meeting === null);
}
// ---- v0.11.0: trade offers (a listing in exchange)
{
  const now = new Date().toISOString();
  const tradeListing = { ...listing, id: "ilan_takas", title: "RX 6800 16 GB", price: 20000, photos: [], status: "yayinda", createdAt: now, updatedAt: now };
  const soldListing = { ...tradeListing, id: "ilan_takas_satildi", title: "RX 6600", status: "satildi" };
  await ali.call("admin/sync", {
    body: { changes: [{ kind: "listing", id: tradeListing.id, op: "put", base: null, data: tradeListing }, { kind: "listing", id: soldListing.id, op: "put", base: null, data: soldListing }] },
  });
  const send = async (trade) => {
    const photo = (await seller.upload(PNG)).data;
    return seller.call("offers/create", { body: { phone: "5321234567", fields: offerFields, photos: [{ ...photo, alt: "" }], trade } });
  };
  const traded = await send({ listingId: tradeListing.id, listingTitle: "Sahte başlık", listingPrice: 1 });
  check(
    "takaslı teklif gönderilir; başlık ve fiyat ilan kaydından gelir",
    traded.status === 200 && JSON.stringify(traded.data.offer.trade) === JSON.stringify({ listingId: "ilan_takas", listingTitle: "RX 6800 16 GB", listingPrice: 20000 })
      && traded.data.offer.tradeListing?.status === "yayinda" && traded.data.offer.tradeListing.price === 20000,
    JSON.stringify(traded.data?.offer?.trade ?? traded.data),
  );
  const refused = await send({ listingId: soldListing.id });
  check(
    "satılmış ilanla takas reddedilir",
    refused.status === 422 && refused.data.error === "Takas için seçtiğin ilan artık satışta değil. Başka bir ilan seç ya da takası kaldır.",
    JSON.stringify(refused.data),
  );
  check("olmayan ilanla takas reddedilir", (await send({ listingId: "yok_boyle" })).status === 422);
  const versions = (await ali.call("admin/snapshot")).data.versions;
  await ali.call("admin/sync", {
    body: { changes: [{ kind: "listing", id: tradeListing.id, op: "put", base: versions[`listing:${tradeListing.id}`], data: { ...tradeListing, status: "satildi" } }] },
  });
  const later = (await seller.call("offers/mine", { body: { items: [{ id: traded.data.offer.id, key: traded.data.key }] } })).data.offers[0];
  check("ilan satılınca teklifte takas ilanı 'satildi' görünür", later?.tradeListing?.status === "satildi" && later.tradeListing.price === null, JSON.stringify(later?.tradeListing));
  await ali.call("admin/sync", {
    body: { changes: [{ kind: "listing", id: tradeListing.id, op: "delete", base: versions[`listing:${tradeListing.id}`] + 1 }, { kind: "listing", id: soldListing.id, op: "delete", base: versions[`listing:${soldListing.id}`] }] },
  });
  const removed = (await seller.call("offers/mine", { body: { items: [{ id: traded.data.offer.id, key: traded.data.key }] } })).data.offers[0];
  check("silinen takas ilanı 'yok' görünür", removed?.tradeListing?.status === "yok" && removed.trade.listingTitle === "RX 6800 16 GB", JSON.stringify(removed?.tradeListing));
}
// ---- v0.11.0: "Bana sistem topla" (build requests)
{
  const buyer = browser();
  const base = { budget: 30000, usage: "oyun", apps: "Valorant, OBS", includeMonitor: false, includePeripherals: true, note: "", name: "Deniz", phone: "5329876503" };
  const made = await buyer.call("builds/create", { body: base });
  check(
    "sistem talebi gönderilir, anahtar döner, numara dönmez",
    made.status === 200 && typeof made.data.key === "string" && made.data.build?.budget === 30000 && made.data.build.usage === "oyun" && made.data.build.phone === undefined,
    JSON.stringify(made.data),
  );
  const low = await buyer.call("builds/create", { body: { ...base, budget: 500 } });
  check("₺1.000 altı bütçe reddedilir", low.status === 422 && low.data.error === "Bütçeyi rakamla yaz, en az ₺1.000.", JSON.stringify(low.data));
  check("yazıyla bütçe reddedilir", (await buyer.call("builds/create", { body: { ...base, budget: "30000" } })).status === 422);
  const usage = await buyer.call("builds/create", { body: { ...base, usage: "uzay" } });
  check("bilinmeyen kullanım reddedilir", usage.status === 422 && usage.data.error === "Kullanım amacını seç.");
  check("uzun uygulama listesi reddedilir", (await buyer.call("builds/create", { body: { ...base, apps: "x".repeat(301) } })).status === 422);
  const id = made.data.build?.id;
  const records = (await buyer.call("customer/records", { body: { builds: [{ id, key: made.data.key }] } })).data;
  check("anahtarla talep Hesabım'a gelir", records.builds?.length === 1 && records.builds[0].id === id, JSON.stringify(records));
  const wrong = (await browser().call("customer/records", { body: { builds: [{ id, key: "yanlis" }] } })).data;
  check("anahtarsız talep görünmez", wrong.builds?.length === 0 && JSON.stringify(wrong.missingBuilds) === JSON.stringify([id]));

  const now = new Date().toISOString();
  const part = (suffix, title, price) => ({ ...listing, id: `ilan_oneri_${suffix}`, title, price, photos: [], status: "yayinda", createdAt: now, updatedAt: now });
  const parts = [
    { ...part("a", "Ryzen 5 7600", 7000), category: "islemci", attributes: { socket: "AM5", cores: 6 } },
    { ...part("b", "RTX 4060 Ti", 15000), attributes: { gpuModel: "RTX 4060 Ti", vramGb: 8 } },
    { ...part("c", "B650 anakart", 5000), category: "anakart", attributes: { socket: "AM5", memoryType: "DDR5", chipset: "B650" } },
  ];
  await ali.call("admin/sync", { body: { changes: parts.map((data) => ({ kind: "listing", id: data.id, op: "put", base: null, data })) } });
  let snap = (await ali.call("admin/snapshot")).data;
  const stored = snap.builds?.find((item) => item.id === id);
  check("yönetici sistem talebini görür", stored?.name === "Deniz" && stored.phone === "5329876503", JSON.stringify(snap.builds));
  const putBuild = (data) => ali.call("admin/sync", { body: { changes: [{ kind: "build-request", id, op: "put", base: snap.versions[`build-request:${id}`], data }] } });
  check("öneri metni 2000 karakteri geçemez", (await putBuild({ ...stored, proposal: { text: "x".repeat(2001), listingIds: [], at: now } })).status === 422);
  check("öneride en fazla 6 ilan", (await putBuild({ ...stored, proposal: { text: "Öneri", listingIds: ["a", "b", "c", "d", "e", "f", "g"], at: now } })).status === 422);
  const proposed = await putBuild({ ...stored, proposal: { text: "Bütçene uygun bir oyun sistemi.", listingIds: parts.map((item) => item.id), at: now } });
  check("yönetici öneri yazar", proposed.status === 200, JSON.stringify(proposed.data));
  snap = (await ali.call("admin/snapshot")).data;
  await ali.call("admin/sync", {
    body: {
      changes: [
        { kind: "listing", id: parts[1].id, op: "put", base: snap.versions[`listing:${parts[1].id}`], data: { ...parts[1], status: "satildi" } },
        { kind: "listing", id: parts[2].id, op: "put", base: snap.versions[`listing:${parts[2].id}`], data: { ...parts[2], status: "kaldirildi" } },
      ],
    },
  });
  const view = (await buyer.call("customer/records", { body: { builds: [{ id, key: made.data.key }] } })).data.builds[0];
  check(
    "öneride satılan ilan 'satildi' görünür, kaldırılan hiç görünmez; uyumluluk için yalnızca gereken bilgiler gelir",
    view?.proposal?.text === "Bütçene uygun bir oyun sistemi." && JSON.stringify(view.proposal.listings) === JSON.stringify([
      { id: parts[0].id, title: "Ryzen 5 7600", price: 7000, status: "yayinda", category: "islemci", attributes: { socket: "AM5" } },
      { id: parts[1].id, title: "RTX 4060 Ti", price: 15000, status: "satildi", category: "ekran-karti", attributes: { gpuModel: "RTX 4060 Ti" } },
    ]),
    JSON.stringify(view?.proposal),
  );
  snap = (await ali.call("admin/snapshot")).data;
  await ali.call("admin/sync", { body: { changes: parts.map((data) => ({ kind: "listing", id: data.id, op: "delete", base: snap.versions[`listing:${data.id}`] })) } });
}
const request = await outsider.call("requests/create", {
  body: { part: "RTX 3060 12 GB", category: "ekran-karti", maxBudget: 9000, note: "", name: "Ayşe", phone: "+491701234567" },
});
check("parça talebi gönderilir (yurt dışı numara da olur)", request.status === 200 && typeof request.data.key === "string");
check(
  "yeni kategorilerle de talep gönderilir",
  (await outsider.call("requests/create", { body: { part: "iPhone 13 128 GB", category: "telefon", maxBudget: 15000, note: "", name: "Ayşe", phone: "5329876501" } })).status === 200 &&
    (await outsider.call("requests/create", { body: { part: "Kablosuz kulaklık", category: "kulaklik", maxBudget: null, note: "", name: "Ayşe", phone: "5329876501" } })).status === 200,
);
check("bilinmeyen kategori reddedilir", (await outsider.call("requests/create", { body: { part: "Bir şey", category: "uzay-gemisi", maxBudget: null, note: "", name: "Ayşe", phone: "5329876501" } })).status === 422);
snapshot = (await ali.call("admin/snapshot")).data;
check(
  "yönetici ilgi bildirimini ve talebi görür",
  snapshot.interests[0]?.listingTitle === "RTX 3070" && snapshot.requests.some((item) => item.id === request.data.request.id),
);
check("yanlış anahtarla talep geri çekilemez", (await outsider.call("requests/withdraw", { body: { id: request.data.request.id, key: "yanlis" } })).status === 404);
check("talep anahtarla geri çekilir", (await outsider.call("requests/withdraw", { body: { id: request.data.request.id, key: request.data.key } })).status === 200);
const removed = await ali.call("admin/sync", {
  body: { changes: [{ kind: "listing", id: listing.id, op: "delete", base: snapshot.versions[`listing:${listing.id}`] }] },
});
check("ilan silinir", removed.status === 200 && (await outsider.call("data/public")).data.listings.length === 0);
check("silinen ilanın fotoğrafı da silinir", (await outsider.raw(`photos/get&id=${listingPhoto.id}`)).status === 404);

// ---- copied listings share photos
const sharedPhoto = (await ali.upload(PNG, "&scope=listing")).data;
const original = { ...listing, id: "ilan_asil", photos: [{ kind: "server", id: sharedPhoto.id, alt: "" }] };
const copy = { ...original, id: "ilan_kopya" };
let put = await ali.call("admin/sync", {
  body: { changes: [{ kind: "listing", id: original.id, op: "put", base: null, data: original }, { kind: "listing", id: copy.id, op: "put", base: null, data: copy }] },
});
await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: original.id, op: "delete", base: put.data.versions[`listing:${original.id}`] }] } });
check("kopyalanan ilanın fotoğrafı, asıl ilan silinince kalır", (await outsider.raw(`photos/get&id=${sharedPhoto.id}`)).status === 200);
await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id: copy.id, op: "delete", base: put.data.versions[`listing:${copy.id}`] }] } });
check("son kullanan ilan da silinince fotoğraf silinir", (await outsider.raw(`photos/get&id=${sharedPhoto.id}`)).status === 404);

// ---- two-step sign-in, activity log, backup
const base32Decode = (text) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of text.replace(/[\s=]/g, "").toUpperCase()) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
};
const totp = (secret, offset = 0) => {
  const step = Math.floor(Date.now() / 1000 / 30) + offset;
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const at = hmac[hmac.length - 1] & 0xf;
  return String((hmac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
};
const setup2fa = await ali.call("auth/2fa/setup", { body: {} });
check("2 adımlı kurulum anahtar ve QR adresi verir", setup2fa.status === 200 && /^otpauth:\/\/totp\//.test(setup2fa.data.uri));
const secret = setup2fa.data.secret;
check("yanlış kodla 2 adımlı açılmaz", (await ali.call("auth/2fa/enable", { body: { code: "000000" === totp(secret) ? "111111" : "000000" } })).status === 422);
// Kept: the reuse check below must send this exact code even if the 30-second window has rolled over since.
const enableCode = totp(secret);
const enabled = await ali.call("auth/2fa/enable", { body: { code: enableCode } });
check("doğru kodla 2 adımlı açılır, 8 yedek kod gelir", enabled.status === 200 && enabled.data.user.twoFactor === true && enabled.data.backupCodes.length === 8);
check("açan yöneticinin oturumu sürer", (await ali.call("auth/me")).data.user?.twoFactor === true);
check("kullanıcı listesinde 2 adımlı görünür", (await ali.call("users/list")).data.users.some((u) => u.username === "alierenconba" && u.twoFactor));
check("listede gizli anahtar yok", !JSON.stringify((await ali.call("users/list")).data).includes(secret.replace(/\s/g, "")));
const backupCodes = enabled.data.backupCodes;

const ali2 = browser();
const step1 = await ali2.call("auth/login", { body: { username: "alierenconba", password: "AliYeniSifre-2027" } });
check("şifre doğruysa kod istenir, oturum açılmaz", step1.status === 200 && step1.data.twoFactor === true && !step1.data.user);
check("kod girilmeden panel kapalı", (await ali2.call("admin/snapshot")).status === 401 && (await ali2.call("auth/me")).data.user === null);
check("açarken kullanılan kod tekrar kullanılamaz", (await ali2.call("auth/2fa/verify", { body: { code: enableCode } })).status === 422);
const verified2 = await ali2.call("auth/2fa/verify", { body: { code: totp(secret, 1) } });
check("sonraki kodla giriş tamamlanır", verified2.status === 200 && (await ali2.call("auth/me")).data.user?.username === "alierenconba");

const ali3 = browser();
await ali3.call("auth/login", { body: { username: "alierenconba", password: "AliYeniSifre-2027" } });
check("yedek kodla giriş", (await ali3.call("auth/2fa/verify", { body: { code: backupCodes[0].toLowerCase() } })).status === 200);
const ali4 = browser();
await ali4.call("auth/login", { body: { username: "alierenconba", password: "AliYeniSifre-2027" } });
check("aynı yedek kod ikinci kez çalışmaz", (await ali4.call("auth/2fa/verify", { body: { code: backupCodes[0] } })).status === 422);
check("ön adımsız kod doğrulama reddedilir", (await browser().call("auth/2fa/verify", { body: { code: totp(secret, 1) } })).status === 401);

check("yedek yanlış şifreyle inmez", (await ali.call("admin/backup", { body: { password: "yanlis-sifre" } })).status === 422);
const backup = await ali.call("admin/backup", { body: { password: "AliYeniSifre-2027" } });
check("yedek doğru şifreyle iner, cihaz maliyetleri de içinde", backup.status === 200 && backup.data.backup.format === "kurozen-backup" && Array.isArray(backup.data.backup.offers) && Array.isArray(backup.data.backup.costs));
check("yedek oturumsuz alınamaz", (await browser().call("admin/backup", { body: { password: "AliYeniSifre-2027" } })).status === 401);

const audit = (await ali.call("admin/audit")).data?.entries ?? [];
const actions = new Set(audit.map((entry) => entry.action));
check(
  "işlem geçmişi girişleri ve güvenlik işlemlerini kaydeder",
  ["iki-adim-ac", "giris", "yedek-kod-kullanildi", "yedek-indir", "sifre-sifirla", "kullanici-ekle", "kayit-guncelle"].every((a) => actions.has(a)),
  [...actions].join(","),
);
check("işlem geçmişinde IP görünmez", !JSON.stringify(audit).includes("127.0.0.1"));
check("işlem geçmişi oturumsuz kapalı", (await browser().call("admin/audit")).status === 401);
const olderPage = (await ali.call(`admin/audit&before=${audit.at(-1)?.id ?? 1}`)).data;
check("işlem geçmişi sayfalanır", Array.isArray(olderPage?.entries) && olderPage.entries.every((e) => e.id < audit.at(-1).id));

check("yanlış şifreyle 2 adımlı kapanmaz", (await ali.call("auth/2fa/disable", { body: { password: "yanlis-sifre" } })).status === 422);
await atakan.call("auth/password", { body: { current: "SifirlananSifre-1", next: "AtakanYeni-2028" } });
check("kendi 2 adımlısını users/reset-2fa ile sıfırlayamaz", (await ali.call("users/reset-2fa", { body: { id: aliMe.id } })).status === 422);
const cleared = await atakan.call("users/reset-2fa", { body: { id: aliMe.id } });
check("başka yönetici 2 adımlıyı sıfırlar", cleared.status === 200 && cleared.data.users.some((u) => u.id === aliMe.id && !u.twoFactor));
check("sıfırlanınca açık oturumlar kapanır", (await ali2.call("auth/me")).data.user === null);
const aliBack = await ali.call("auth/login", { body: { username: "alierenconba", password: "AliYeniSifre-2027" } });
check("sıfırlamadan sonra şifreyle giriş", aliBack.status === 200 && aliBack.data.user?.username === "alierenconba");

const atakanSecret = (await atakan.call("auth/2fa/setup", { body: {} })).data.secret;
await atakan.call("auth/2fa/enable", { body: { code: totp(atakanSecret) } });
let codeStatus = 0;
for (let ticket = 0; ticket < 2; ticket += 1) {
  const guesser = browser();
  await guesser.call("auth/login", { body: { username: "atakananilates", password: "AtakanYeni-2028" } });
  for (let i = 0; i < 3; i += 1) codeStatus = (await guesser.call("auth/2fa/verify", { body: { code: String(100000 + ticket * 10 + i) } })).status;
}
const lastTry = browser();
const lockedLogin = await lastTry.call("auth/login", { body: { username: "atakananilates", password: "AtakanYeni-2028" } });
check("yeniden şifre girmek kod tahminini sıfırlamaz (hesap kilitlenir)", codeStatus === 429 || lockedLogin.status === 429, `${codeStatus}/${lockedLogin.status}`);

// ---- settings: contact links, event switches, limits
{
  check("ziyaretçi ayarları göremez", (await outsider.call("admin/settings")).status === 401);
  check("ziyaretçi ayarları değiştiremez", (await outsider.call("admin/settings", { body: { contact: { whatsapp: "905321234567" } } })).status === 401);
  const initial = await ali.call("admin/settings");
  check(
    "ayarlar olay listesini varsayılanlarla verir",
    initial.status === 200 && initial.data.events.length === 35 && initial.data.events.some((e) => e.key === "build-ready" && e.sms && e.mail) && initial.data.events.some((e) => e.key === "visit-proposed" && e.sms && e.mail)
      && initial.data.events.some((e) => e.key === "alert-sold" && !e.sms && e.mail) && initial.data.events.some((e) => e.key === "price-drop" && e.sms && e.mail)
      && initial.data.events.find((e) => e.key === "offer-received")?.sms === false && initial.data.events.find((e) => e.key === "offer-price")?.sms === true
      && initial.data.events.find((e) => e.key === "admin-new-offer")?.audience === "admin"
      && ["issue-received", "issue-update", "sale-thanks", "sale-followup"].every((key) => initial.data.events.some((e) => e.key === key && e.audience === "customer" && !e.sms && e.mail))
      && initial.data.events.find((e) => e.key === "admin-new-issue")?.audience === "admin" && initial.data.events.find((e) => e.key === "admin-blog-comment")?.audience === "admin" && initial.data.events.find((e) => e.key === "admin-new-question")?.audience === "admin",
    JSON.stringify(initial.data?.events?.[0]),
  );
  check("ayarlarda SMS ve e-posta durumu var", typeof initial.data?.sms?.configured === "boolean" && typeof initial.data?.mail?.configured === "boolean" && Array.isArray(initial.data?.log));
  check("varsayılan sınırlar", initial.data?.limits?.smsDaily === 300 && initial.data?.limits?.mailHourly === 60, JSON.stringify(initial.data?.limits));
  check("hatalı WhatsApp reddedilir", (await ali.call("admin/settings", { body: { contact: { whatsapp: "05321234567" } } })).status === 422);
  const saved = await ali.call("admin/settings", { body: { contact: { whatsapp: "905321234567" } } });
  check("WhatsApp kaydedilir ve sitede görünür", saved.status === 200 && saved.data.contact.whatsapp === "905321234567" && (await outsider.call("auth/config")).data.whatsapp === "905321234567");
  check("Google dışı bağlantı reddedilir", (await ali.call("admin/settings", { body: { contact: { googleReview: "https://evil.example/g.page" } } })).status === 422);
  check("http Google bağlantısı reddedilir", (await ali.call("admin/settings", { body: { contact: { googleReview: "http://g.page/r/abc/review" } } })).status === 422);
  check("Google alt alan adı taklidi reddedilir", (await ali.call("admin/settings", { body: { contact: { googleReview: "https://g.page.evil.example/r" } } })).status === 422);
  await ali.call("admin/settings", { body: { contact: { googleReview: "https://g.page/r/abc/review" } } });
  check("Google bağlantısı kaydedilir", (await outsider.call("auth/config")).data.googleReview === "https://g.page/r/abc/review");
  check("WhatsApp ayrı kaydedilince Google korunur", (await outsider.call("auth/config")).data.whatsapp === "905321234567");
  await ali.call("admin/settings", { body: { contact: { whatsapp: "" } } });
  check("boş değer ayarı siler", (await outsider.call("auth/config")).data.whatsapp === null);
  check("müşteri e-postası kapalı bilgisi", (await outsider.call("auth/config")).data.mail === false);
  const events = (await ali.call("admin/settings", { body: { events: { "offer-price": { mail: false } } } })).data.events;
  check("olay anahtarı kaydedilir", events.find((e) => e.key === "offer-price").mail === false && events.find((e) => e.key === "offer-price").sms === true);
  check("SMS sınırı panelden değişir", (await ali.call("admin/settings", { body: { limits: { smsDaily: 50 } } })).data.limits.smsDaily === 50);
  check("aralık dışı sınır reddedilir", (await ali.call("admin/settings", { body: { limits: { mailHourly: 0 } } })).status === 422);
  check("kesirli sınır reddedilir", (await ali.call("admin/settings", { body: { limits: { smsDaily: 2.5 } } })).status === 422);
  check("bilinmeyen olay reddedilir", (await ali.call("admin/settings", { body: { events: { uydurma: { sms: true } } } })).status === 422);
  check("olay değeri açık/kapalı olmalı", (await ali.call("admin/settings", { body: { events: { "offer-price": { sms: "evet" } } } })).status === 422);
  check("e-posta ayarsızken test e-postası gönderilemez", (await ali.call("admin/mail-test", { body: {} })).status === 422);
  const audit = JSON.stringify((await ali.call("admin/audit")).data ?? {});
  check("ayar değişiklikleri işlem geçmişine yazılır", audit.includes("ayar-iletisim") && audit.includes("ayar-bildirim"));
}

// ---- rate limit
const brute = browser();
let last = 0;
for (let i = 0; i < 6; i += 1) last = (await brute.call("auth/login", { body: { username: "alierenconba", password: `deneme-${i}-xxxx` } })).status;
check("5 hatalı denemeden sonra giriş kilitlenir", last === 429);
check("kilitliyken doğru şifre de beklemeli", (await brute.call("auth/login", { body: { username: "alierenconba", password: "AliYeniSifre-2027" } })).status === 429);

// ---- logout
await ali.call("auth/logout", { body: {} });
check("çıkıştan sonra oturum kapanır", (await ali.call("auth/me")).data.user === null);

// ---- legal pages of the live build: the demo's "only in your browser" note would be false here
for (const path of ["/yasal/kvkk-aydinlatma/", "/yasal/gizlilik/"]) {
  const html = await (await fetch(`${BASE.replace(/\/api$/, "")}${path}`)).text();
  check(`${path} sunucu sürümünde demo notu yok`, html.includes("Veri Sorumlusu") || html.includes("Topladığımız Bilgiler") ? !html.includes("Demo sürüm notu") : false);
}

console.log(failures ? `\n${failures} kontrol başarısız.` : "\nTüm API kontrolleri geçti.");
process.exit(failures ? 1 : 0);
