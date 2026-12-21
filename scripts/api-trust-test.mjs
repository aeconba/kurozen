/**
 * Trust features of the PHP API (inspection report, device passport, sales, reviews, price data), against a fresh,
 * empty database and the e-mail test config.php (SMTP to 127.0.0.1:2525, served by this script).
 *
 *   php -S 127.0.0.1:8090 -t out
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-trust-test.mjs
 *
 * Never point this at the live site: it runs setup and writes records.
 */
import { readFileSync } from "node:fs";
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
const adminSubjects = () => mailsTo(ADMIN_MAIL).map((m) => decodeSubject(m.data));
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

// ---- Sales and delivery record
const signUp = async (email, name, phone) => {
  const who = browser();
  await who.call("customer/register", { body: { name, email, phone, terms: true } });
  await wait(200);
  await who.call("customer/verify", { body: { email, code: codeIn(lastTo(email)) } });
  return who;
};
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const saleBody = (over = {}) => ({
  listingId: "r1", name: "Alıcı Kişi", phone: "0532 111 22 33", email: "alici@ornek.com", price: 14500,
  deliveredAt: daysAgo(1), warrantyDays: 30, accessories: "Kutu, kablo", note: "Elden teslim",
  checklist: { shown: true, reportReviewed: true, warrantyExplained: true }, ...over,
});
const buyer = await signUp("alici@ornek.com", "Alıcı Kişi", "0532 111 22 33");
const stranger = await signUp("baskasi@ornek.com", "Başka Kişi", "0535 999 88 77");
check("yöneticisiz satış kaydedilemez", (await anon.call("admin/sale", { body: saleBody() })).status === 401);
check("ileri tarihli teslim reddedilir", (await ali.call("admin/sale", { body: saleBody({ deliveredAt: tomorrow }) })).status === 422);
check("olmayan ilana satış yazılamaz", (await ali.call("admin/sale", { body: saleBody({ listingId: "yok" }) })).status === 404);
check("garanti günü 400 reddedilir (satış)", (await ali.call("admin/sale", { body: saleBody({ warrantyDays: 400 }) })).status === 422);
const sale = await ali.call("admin/sale", { body: saleBody() });
const saleId = sale.data?.sale?.id;
check("satış kaydolur, numara alır", sale.status === 200 && /^KZ-S-\d{4}-\d{4}$/.test(sale.data?.sale?.number ?? "") && sale.data.sale.customer === true, JSON.stringify(sale.data));
const again = await ali.call("admin/sale", { body: saleBody({ price: 14000 }) });
check("aynı ilana ikinci kayıt günceller, numara korunur", again.data?.sale?.id === saleId && again.data?.sale?.number === sale.data?.sale?.number && again.data.sale.price === 14000);
check("satış ilan sayfasından okunur", (await ali.call("admin/sale&listingId=r1")).data?.sale?.id === saleId);
check("satış listesi", (await ali.call("admin/sales")).data?.sales?.some((s) => s.id === saleId));
check("satış herkese açık veride yok", !JSON.stringify((await anon.call("data/public")).data).includes("Alıcı Kişi"));
const mine = (await buyer.call("customer/records", { body: {} })).data;
const purchase = mine?.purchases?.[0];
check("alıcı Satın aldıklarım'da görür", purchase?.id === saleId && purchase.listingTitle === "Test r1" && purchase.warrantyUntil === daysAgo(-29) && purchase.note === undefined && purchase.phone === undefined, JSON.stringify(mine?.purchases));
check("başkası satın alınanı görmez", ((await stranger.call("customer/records", { body: {} })).data?.purchases ?? []).length === 0);
check("başkası tutanağı onaylayamaz", (await stranger.call("customer/sale/confirm", { body: { id: saleId } })).status === 404);
const confirmed = await buyer.call("customer/sale/confirm", { body: { id: saleId } });
check("alıcı teslimi onaylar", confirmed.status === 200 && typeof confirmed.data?.purchase?.confirmedAt === "string", JSON.stringify(confirmed.data));
await wait(300);
check("alıcı onayı yöneticiye e-postayla bildirilir", adminSubjects().some((s) => s.startsWith("Alıcı satışı onayladı:")), JSON.stringify(adminSubjects()));
await buyer.call("customer/sale/confirm", { body: { id: saleId } });
await wait(300);
check("ikinci onay yöneticiye tekrar e-posta göndermez", adminSubjects().filter((s) => s.startsWith("Alıcı satışı onayladı:")).length === 1);
await ali.call("admin/sale", { body: saleBody({ price: 14200 }) });
check("yönetici güncellemesi alıcı onayını silmez", typeof (await ali.call("admin/sale&listingId=r1")).data?.sale?.confirmedAt === "string");
await sync("listing", "r8", listingBase("r8", { status: "satildi", soldAt: new Date().toISOString() }));
const noPhone = await ali.call("admin/sale", { body: saleBody({ listingId: "r8", phone: "", email: "" }) });
check("telefonsuz satış kaydedilir (alan isteğe bağlı)", noPhone.status === 200 && noPhone.data?.sale?.phone === "", JSON.stringify(noPhone.data));

// A sale saved before the buyer opened an account joins it when they sign up with that address.
await sync("listing", "r2", listingBase("r2", { status: "satildi", soldAt: new Date().toISOString() }));
await ali.call("admin/sale", { body: saleBody({ listingId: "r2", email: "sonra@ornek.com", name: "Sonra Gelen" }) });
const late = await signUp("sonra@ornek.com", "Sonra Gelen", "0536 444 55 66");
check("hesap sonradan açılınca satış hesaba bağlanır", (await late.call("customer/records", { body: {} })).data?.purchases?.[0]?.listingId === "r2");

// ---- Thank-you mail on the sale, with a review call; buyers without an account are asked to open one
await wait(300);
const thanksFor = (address, title) => mailsTo(address).filter((m) => /teşekkür/i.test(decodeSubject(m.data)) && decodeParts(m.data).text.includes(title));
const thanks = thanksFor("alici@ornek.com", "Test r1");
check("satışta alıcıya teşekkür e-postası gider, güncellemelerde tekrar gitmez", thanks.length === 1, mailsTo("alici@ornek.com").map((m) => decodeSubject(m.data)).join(" | "));
const thanksText = thanks[0] ? decodeParts(thanks[0].data).text : "";
check("teşekkür e-postası yorum ister ve Satın aldıklarım'a götürür", /yorum/i.test(thanksText) && thanksText.includes(`/hesabim/?yorum=${saleId}#satin-aldiklarim`) && thanksText.includes(sale.data?.sale?.number ?? "?"), thanksText.slice(0, 800));
check("teşekkür e-postasında garanti son günü yazar", thanksText.includes("garanti"), thanksText.slice(0, 800));
check("panel teşekkür e-postasının gittiğini görür", typeof (await ali.call("admin/sale&listingId=r1")).data?.sale?.thanksAt === "string");
const lateThanks = thanksFor("sonra@ornek.com", "Test r2");
const lateText = lateThanks[0] ? decodeParts(lateThanks[0].data).text : "";
check("hesabı olmayan alıcıya hesap açma çağrısı gider", lateThanks.length === 1 && lateText.includes("/kayit/") && lateText.includes("sonra@ornek.com"), JSON.stringify(lateText.slice(0, 1200)));
check("e-postasız satışta teşekkür kaydı yok", (await ali.call("admin/sale&listingId=r8")).data?.sale?.thanksAt == null);
check("teşekkür kaydı alıcıya gösterilmez", (await buyer.call("customer/records", { body: {} })).data?.purchases?.every((p) => p.thanksAt === undefined));

// The buyer's phone matches an account: the panel suggests it, but never links it on its own (phones are not verified).
await sync("listing", "r6", listingBase("r6", { status: "satildi", soldAt: new Date().toISOString() }));
const byPhone = (await ali.call("admin/sale", { body: saleBody({ listingId: "r6", name: "Başka Kişi", phone: "0535 999 88 77", email: "" }) })).data?.sale;
check("telefonu eşleşen hesap önerilir, kendiliğinden bağlanmaz", byPhone?.customer === false && byPhone?.suggestion?.email === "baskasi@ornek.com" && byPhone.suggestion.name === "Başka Kişi", JSON.stringify(byPhone));
check("önerilen hesap alıcıda görünmez", ((await stranger.call("customer/records", { body: {} })).data?.purchases ?? []).length === 0);
const linked = (await ali.call("admin/sale", { body: saleBody({ listingId: "r6", name: "Başka Kişi", phone: "0535 999 88 77", email: "baskasi@ornek.com" }) })).data?.sale;
check("öneri kabul edilince satış hesaba bağlanır, öneri kalkar", linked?.customer === true && linked.suggestion === undefined, JSON.stringify(linked));
check("bağlanan satış alıcının hesabında görünür", (await stranger.call("customer/records", { body: {} })).data?.purchases?.[0]?.listingId === "r6");
await wait(300);
check("e-posta eklenince teşekkür e-postası o adrese gider", thanksFor("baskasi@ornek.com", "Test r6").length === 1);

// ---- Warranty claims
const issueText = "Ekran kartı oyunda 10 dakika sonra görüntü veriyor, sonra kararıyor.";
check("başkası sorun bildiremez", (await stranger.call("customer/issue", { body: { saleId, text: issueText } })).status === 404);
check("çok kısa sorun reddedilir", (await buyer.call("customer/issue", { body: { saleId, text: "bozuk" } })).status === 422);
const upload = (await buyer.upload(PNG)).data;
const issue = await buyer.call("customer/issue", { body: { saleId, text: issueText, photos: [{ id: upload.id, claim: upload.claim }] } });
const issueId = issue.data?.issue?.id;
check("alıcı garanti talebi açar", issue.status === 200 && issue.data.issue.status === "alindi" && issue.data.issue.photos?.length === 1, JSON.stringify(issue.data));
await wait(300);
check("talep alındı e-postası gider", /garanti talebini aldık/i.test(decodeSubject(lastTo("alici@ornek.com")?.data ?? "")), decodeSubject(lastTo("alici@ornek.com")?.data ?? ""));
check("talep fotoğrafını sahibi görür", (await buyer.call(`photos/get&id=${upload.id}`)).status !== 404);
check("talep fotoğrafını başkası göremez", (await stranger.call(`photos/get&id=${upload.id}`)).status === 404);
check("açık talep varken ikincisi açılamaz", (await buyer.call("customer/issue", { body: { saleId, text: issueText } })).status === 409);
const listed = (await buyer.call("customer/records", { body: {} })).data?.purchases?.[0]?.issues ?? [];
check("talep Satın aldıklarım'da görünür", listed.length === 1 && listed[0].status === "alindi");
check("geçersiz durum reddedilir", (await ali.call("admin/issue", { body: { id: issueId, status: "harika" } })).status === 422);
const moved = await ali.call("admin/issue", { body: { id: issueId, status: "inceleniyor", reply: "Yarın 14:00'te birlikte bakalım." } });
await wait(300);
const update = lastTo("alici@ornek.com");
check("durum değişince müşteriye e-posta gider", moved.status === 200 && /İnceleniyor/.test(decodeSubject(update?.data ?? "")) && decodeParts(update.data).text.includes("Yarın 14:00"), decodeParts(update?.data ?? "").text.slice(0, 400));
check("yönetici talepleri listeler", (await ali.call("admin/issues")).data?.issues?.[0]?.saleNumber === sale.data?.sale?.number);
await ali.call("admin/issue", { body: { id: issueId, status: "cozuldu", reply: "" } });
check("çözülen talepten sonra yenisi açılabilir", (await buyer.call("customer/issue", { body: { saleId, text: issueText } })).status === 200);
await sync("listing", "r3", listingBase("r3", { status: "satildi", soldAt: new Date().toISOString() }));
const old = await ali.call("admin/sale", { body: saleBody({ listingId: "r3", deliveredAt: daysAgo(40) }) });
check("garantisi bitmiş satışa talep açılamaz", (await buyer.call("customer/issue", { body: { saleId: old.data?.sale?.id, text: issueText } })).status === 422);

// ---- Follow-up mail, 7 days after delivery, once
await sync("listing", "r4", listingBase("r4", { status: "satildi", soldAt: new Date().toISOString() }));
await ali.call("admin/sale", { body: saleBody({ listingId: "r4", deliveredAt: daysAgo(8) }) });
await sync("listing", "r7", listingBase("r7", { status: "satildi", soldAt: new Date().toISOString() }));
await ali.call("admin/sale", { body: saleBody({ listingId: "r7", deliveredAt: daysAgo(9), warrantyDays: 0 }) });
const before = mailsTo("alici@ornek.com").length;
check("işler yalnızca yöneticiyle elle çalışır", (await anon.call("admin/run-jobs", { body: {} })).status === 401);
await ali.call("admin/run-jobs", { body: {} });
await wait(300);
const follow = mailsTo("alici@ornek.com").slice(before);
check("teslimden 7 gün sonra takip e-postası gider; 40 gün önceki (geriye tarihli) teslime gitmez", follow.length === 2 && follow.every((m) => /nasıl gidiyor/i.test(decodeSubject(m.data))), follow.map((m) => decodeSubject(m.data)).join(" | "));
const asIs = follow.map((m) => decodeParts(m.data).text).find((text) => text.includes("Test r7"));
check("garantisiz satışın takip e-postası garantiden söz etmez", asIs !== undefined && !/garanti süresi/i.test(asIs), asIs?.slice(0, 500));
await ali.call("admin/run-jobs", { body: {} });
await wait(300);
check("takip e-postası bir kez gider", mailsTo("alici@ornek.com").length === before + 2);

// ---- Verified buyer reviews
const review = (over = {}) => ({ saleId, rating: 5, text: "Kart tertemiz geldi, rapordaki değerler birebir doğru çıktı.", ...over });
check("başkası yorum yazamaz", (await stranger.call("customer/review", { body: review() })).status === 404);
check("puan 1-5 dışında reddedilir", (await buyer.call("customer/review", { body: review({ rating: 6 }) })).status === 422);
check("çok kısa yorum reddedilir", (await buyer.call("customer/review", { body: review({ text: "iyi" }) })).status === 422);
const written = await buyer.call("customer/review", { body: review() });
check("alıcı yorum yazar, onay bekler", written.status === 200 && written.data?.review?.status === "bekliyor", JSON.stringify(written.data));
await wait(300);
check("yeni yorum yöneticiye e-postayla bildirilir", adminSubjects().includes("Yeni yorum: Test r1"), JSON.stringify(adminSubjects()));
check("satış başına tek yorum", (await buyer.call("customer/review", { body: review({ rating: 4 }) })).status === 409);
check("yayımlanmamış yorum görünmez", (await anon.call("reviews/public")).data?.reviews?.length === 0 && (await anon.call("reviews/public")).data?.average === null);
check("yorum Satın aldıklarım'da görünür", (await buyer.call("customer/records", { body: {} })).data?.purchases?.find((p) => p.id === saleId)?.review?.rating === 5);
const reviewId = written.data?.review?.id;
check("yöneticisiz yorum yayımlanamaz", (await anon.call("admin/review", { body: { id: reviewId, status: "yayinda" } })).status === 401);
await ali.call("admin/review", { body: { id: reviewId, status: "yayinda", text: "Yönetici yazdı", rating: 1 } });
const shown = (await anon.call("reviews/public")).data;
check("yayımlanan yorum ad + soyadın baş harfiyle, metni değişmeden görünür", shown?.reviews?.[0]?.name === "Alıcı K." && shown.reviews[0].text.startsWith("Kart tertemiz") && shown.reviews[0].rating === 5 && shown.reviews[0].title === "Test r1", JSON.stringify(shown));
check("yorumda iletişim bilgisi yok", !/alici@|532|111 22/.test(JSON.stringify(shown)));
check("tek yorumda ortalama yok", shown?.average === null && shown?.count === 1);
check("yönetici yorumları listeler", (await ali.call("admin/reviews")).data?.reviews?.[0]?.saleNumber === sale.data?.sale?.number);
const r3sale = old.data?.sale?.id;
const r4sale = (await ali.call("admin/sale&listingId=r4")).data?.sale?.id;
for (const [id, rating] of [[r3sale, 4], [r4sale, 3]]) {
  const made = await buyer.call("customer/review", { body: review({ saleId: id, rating }) });
  await ali.call("admin/review", { body: { id: made.data?.review?.id, status: "yayinda" } });
}
const three = (await anon.call("reviews/public")).data;
check("3 yayımlanmış yorumda ortalama", three?.count === 3 && three?.average === 4, JSON.stringify(three));
await ali.call("admin/review", { body: { id: reviewId, status: "gizli" } });
check("gizlenen yorum kalkar, ortalama kaybolur", (await anon.call("reviews/public")).data?.count === 2 && (await anon.call("reviews/public")).data?.average === null);

// ---- Pre-valuation from what Kurozen paid (accepted offers, last 365 days, at least three)
const vectors = JSON.parse(readFileSync(new URL("./fixtures/model-keys.json", import.meta.url), "utf8"));
const keyCheck = await anon.call(`valuation&keys=${encodeURIComponent(JSON.stringify(vectors.map(([text]) => text)))}`);
const wrongKeys = vectors.filter(([, key], i) => keyCheck.data?.keys?.[i] !== key);
check("PHP model anahtarları TS ile aynı", keyCheck.status === 200 && wrongKeys.length === 0, JSON.stringify(wrongKeys));
const offerAt = (daysBack) => new Date(Date.now() - daysBack * 86400000).toISOString();
const paid = (id, gpu, cpu, price, status = "kabul-edildi", daysBack = 10) =>
  sync("offer", id, {
    id, number: `KZ-T-${id}`, ownerPhone: "", createdAt: offerAt(daysBack + 2), updatedAt: offerAt(daysBack), status,
    fields: { title: "Oyun PC", cpu, gpu, ram: "16 GB", storage: "", motherboard: "", psu: "", caseAndOther: "", usage: "", knownIssues: "",
      hasBox: false, hasInvoice: false, accessories: "", expectedPrice: "", description: "" },
    photos: [], quotedPrice: price, events: [], isSample: false,
  });
const value = async (gpu, cpu = "") => (await anon.call(`valuation&gpu=${encodeURIComponent(gpu)}&cpu=${encodeURIComponent(cpu)}`)).data;
await paid("v1", "MSI RTX 3060 12GB", "Ryzen 5 5600", 14000);
await paid("v2", "RTX 3060", "i5-12400F", 15000);
await paid("v3", "Gigabyte RTX3060 Eagle", "Ryzen 5 3600", 13000);
await paid("v4", "RTX 3060 Ti", "Ryzen 5 5600", 19000);
await paid("v5", "RTX 3060", "Ryzen 5 5600", 99000, "reddedildi");
await paid("v6", "RTX 3060", "Ryzen 5 5600", 1000, "kabul-edildi", 400);
await paid("v9", "RTX 3060 Laptop GPU", "i7-12700H", 30000);
await paid("v10", "RTX 3060", "Ryzen 5 5600", 16000);
check("4 kayıtla ön değerleme yok (tekil fiyat çıkarılamasın)", (await value("Asus RTX 3060 Dual")).range === null);
await paid("v11", "RTX 3060 12 GB", "Ryzen 5 5600", 15500);
const v3060 = await value("Asus RTX 3060 Dual", "Ryzen 7 5800X");
check("5 kabul edilmiş alışla aralık, 500'e yuvarlı (Ti, dizüstü, reddedilen ve eski hariç)",
  v3060?.range?.low === 14000 && v3060.range.high === 15500 && v3060.basis === "gpu", JSON.stringify(v3060));
check("ön değerleme kayıt sayısı ya da tekil kayıt döndürmez", v3060?.range && !("count" in v3060.range) && !/KZ-T-|v1|createdAt|ownerPhone/.test(JSON.stringify(v3060)), JSON.stringify(v3060));
check("işlemciye göre alt küme yok (karşılaştırarak tekil fiyat çıkarılamaz)", JSON.stringify((await value("RTX 3060", "Ryzen 5 5600")).range) === JSON.stringify(v3060?.range));
check("anlamsız girişte boş sonuç", (await value("yok", "")).range === null);

// ---- Costs: admin only, never part of anything a customer can read
check("yöneticisiz maliyet okunamaz", (await anon.call("admin/costs")).status === 401);
check("yöneticisiz maliyet yazılamaz", (await anon.call("admin/cost", { body: { listingId: "r1", purchaseCost: 7777, extraCost: 0, note: "" } })).status === 401);
for (const [name, body] of [
  ["eksi maliyet reddedilir", { listingId: "r1", purchaseCost: -1, extraCost: 0, note: "" }],
  ["yazıyla maliyet reddedilir", { listingId: "r1", purchaseCost: "7777", extraCost: 0, note: "" }],
  ["kesirli maliyet reddedilir", { listingId: "r1", purchaseCost: 77.5, extraCost: 0, note: "" }],
  ["10 milyonu aşan ek masraf reddedilir", { listingId: "r1", purchaseCost: 1, extraCost: 10_000_001, note: "" }],
  ["uzun not reddedilir", { listingId: "r1", purchaseCost: 1, extraCost: 0, note: "x".repeat(201) }],
]) check(name, (await ali.call("admin/cost", { body })).status === 422);
check("bilinmeyen ilana maliyet yazılamaz", (await ali.call("admin/cost", { body: { listingId: "yok", purchaseCost: 1, extraCost: 0, note: "" } })).status === 404);
const costSaved = await ali.call("admin/cost", { body: { listingId: "r1", purchaseCost: 7777, extraCost: 1234, note: "Fan değişti" } });
check("maliyet kaydedilir", costSaved.status === 200 && costSaved.data?.cost?.purchaseCost === 7777 && costSaved.data.cost.extraCost === 1234 && costSaved.data.cost.note === "Fan değişti", JSON.stringify(costSaved.data));
const costList = (await ali.call("admin/costs")).data?.costs ?? [];
check("maliyet listesinde görünür", costList.length === 1 && costList[0].listingId === "r1" && costList[0].purchaseCost === 7777 && typeof costList[0].updatedAt === "string", JSON.stringify(costList));
const zero = await ali.call("admin/cost", { body: { listingId: "r5", purchaseCost: 0, extraCost: 0, note: "Takastan geldi" } });
check("0 ₺ maliyet geçerli bir maliyettir", zero.status === 200 && zero.data?.cost?.purchaseCost === 0);
const publicText = JSON.stringify((await anon.call("data/public")).data) + JSON.stringify((await anon.call("passport/view&id=r1")).data);
const sharePage = await (await fetch(`${BASE}/share.php?id=r1`)).text();
check("maliyet herkese açık veride, pasaportta ve paylaşım sayfasında yok", !/7777|7\.777|1234|1\.234|Fan değişti|purchaseCost/.test(publicText + sharePage) && sharePage.includes("<"), publicText.slice(0, 200));
const emptied = await ali.call("admin/cost", { body: { listingId: "r5", purchaseCost: null, extraCost: 0, note: "" } });
check("maliyet boşaltılınca kayıt silinir", emptied.status === 200 && emptied.data?.cost === null && !(await ali.call("admin/costs")).data.costs.some((c) => c.listingId === "r5"));

// ---- Deleting an account keeps the sale without personal data and removes the reviews
const lateSale = (await late.call("customer/records", { body: {} })).data?.purchases?.[0];
const lateReview = await late.call("customer/review", { body: review({ saleId: lateSale?.id }) });
await ali.call("admin/review", { body: { id: lateReview.data?.review?.id, status: "yayinda" } });
await wait(61000); // the sign-up code's resend pause
await late.call("customer/delete-code", { body: {} });
await wait(200);
await late.call("customer/delete", { body: { code: codeIn(lastTo("sonra@ornek.com")) } });
const kept = (await ali.call("admin/sale&listingId=r2")).data?.sale;
check("silinen hesabın satışı kalır, kişisel bilgisi boşalır", kept?.number && kept.email === "" && kept.phone === "" && kept.name === "Silinmiş müşteri" && kept.customer === false, JSON.stringify(kept));
check("silinen hesabın yorumu kalkar", !JSON.stringify((await anon.call("reviews/public")).data).includes("Sonra"));

await smtp.close();
console.log(failures ? `\n${failures} kontrol başarısız.` : "\nTüm güven kontrolleri geçti.");
process.exit(failures ? 1 : 0);
