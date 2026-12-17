/**
 * Listing questions API: members ask, the panel answers, hides, adds its own common questions and deletes; the listing
 * shows answered questions without names; the asker hears by e-mail once; limits; account deletion and bans.
 * Fresh, empty database with the e-mail test config.php.
 *
 *   php -S 127.0.0.1:8090 -t out scripts/php-router.php
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-questions-test.mjs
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

const sync = async (id, data) => {
  const versions = (await ali.call("admin/snapshot")).data.versions;
  const result = await ali.call("admin/sync", { body: { changes: [{ kind: "listing", id, op: "put", base: versions[`listing:${id}`] ?? null, data }] } });
  await wait(300);
  return result;
};
const listingBase = (id, extra = {}) => ({
  id, title: `Test ${id}`, category: "ekran-karti", condition: "iyi", price: 15000, summary: "", description: "",
  specs: [], photos: [], status: "yayinda", featured: false, isSample: false,
  createdAt: new Date(Date.now() - 86400000).toISOString(), updatedAt: new Date().toISOString(), soldAt: null, ...extra,
});
check("ilanlar kaydolur", (await sync("q1", listingBase("q1", { title: "RTX 3060 12GB" }))).status === 200);
await sync("q2", listingBase("q2", { status: "taslak" }));
await sync("q3", listingBase("q3", { status: "satildi", soldAt: new Date().toISOString() }));

/* -------------------------------- Asking -------------------------------- */

check("girişsiz liste boş", JSON.stringify((await anon.call("questions/list&listing=q1")).data) === JSON.stringify({ questions: [], mine: [] }));
check("girişsiz soru 401", (await anon.call("questions/ask", { body: { listingId: "q1", text: "Garantisi devam ediyor mu?" } })).status === 401);
const ayse = await signUp("ayse@ornek.com", "Ayşe Yılmaz", "5321112233");
const ask = (who, text, listingId = "q1") => who.call("questions/ask", { body: { listingId, text } });
check("kısa soru 422", (await ask(ayse, "var mı?")).status === 422);
check("bağlantılı soru 422", (await ask(ayse, "Şu ilana bakar mısın www.ornek.com/ilan")).status === 422);
check("telefonlu soru 422", (await ask(ayse, "Beni ara 0532 111 22 33 lütfen")).status === 422);
check("e-postalı soru 422", (await ask(ayse, "Bana yaz ayse@ornek.com adresinden")).status === 422);
check("taslak ilana soru 404", (await ask(ayse, "Bu kart ne zaman satışa çıkar?", "q2")).status === 404);
check("satılmış ilana soru 404", (await ask(ayse, "Benzerinden var mı elinizde?", "q3")).status === 404);
check("olmayan ilana soru 404", (await ask(ayse, "Bu ilan duruyor mu acaba?", "yok")).status === 404);

const asked = await ask(ayse, "Kartın garantisi devam ediyor mu, kutusu var mı?");
check("soru kaydolur, yanıt bekler", asked.status === 200 && asked.data.question.answer === "" && asked.data.question.listingTitle === "RTX 3060 12GB", JSON.stringify(asked.data));
const questionId = asked.data.question.id;
await wait(500);
const adminMail = smtp.messages.find((m) => m.to.includes("panel@kurozen.tr") && decodeSubject(m.data).startsWith("İlana yeni soru"));
check("yöneticiye yeni soru e-postası gider", Boolean(adminMail) && decodeParts(adminMail.data).text.includes("RTX 3060 12GB"), smtp.messages.map((m) => decodeSubject(m.data)).join(" | "));
check("yönetici e-postasında sorunun metni ve soranın adı yok", adminMail && !decodeParts(adminMail.data).text.includes("garantisi") && !decodeParts(adminMail.data).text.includes("Ayşe"));

const ayseView = (await ayse.call("questions/list&listing=q1")).data;
check("yanıtsız soru ilanda görünmez, sorana 'mine' olarak görünür", ayseView.questions.length === 0 && ayseView.mine.length === 1 && ayseView.mine[0].id === questionId);
const mehmet = await signUp("mehmet@ornek.com", "Mehmet Kaya", "5332223344");
check("başka üye başkasının sorusunu görmez", (await mehmet.call("questions/list&listing=q1")).data.mine.length === 0);
await ask(ayse, "Fanlarda ses ya da titreşim var mı?");
await ask(ayse, "Madencilikte kullanıldı mı, biliyor musunuz?");
check("bir ilanda en fazla 3 yanıtsız soru", (await ask(ayse, "Faturası da var mı, kimin adına?")).status === 429);

/* -------------------------------- Panel -------------------------------- */

check("panel uçları giriş ister", (await anon.call("admin/questions")).status === 401 && (await ayse.call("admin/question", { body: { id: questionId, answer: "x" } })).status === 401);
const panel = (await ali.call("admin/questions")).data.questions;
const first = panel.find((q) => q.id === questionId);
check("panel soruyu, ilan adını ve kısa adı görür", panel.length === 3 && first?.name === "Ayşe Y." && first?.listingTitle === "RTX 3060 12GB", JSON.stringify(first));
check("panelde e-posta ve müşteri numarası yok", !JSON.stringify(panel).includes("ayse@ornek.com") && !JSON.stringify(panel).includes("customerId"));
check("menü sayacı yanıtsız soruları sayar", (await ali.call("messages/unread")).data.questions === 3);

const before = smtp.messages.length;
const answered = await ali.call("admin/question", { body: { id: questionId, answer: "Evet, garantisi Mart 2027'ye kadar sürüyor; kutusu da var.", hidden: false } });
check("yanıt kaydolur", answered.status === 200 && answered.data.question.answeredAt, JSON.stringify(answered.data));
await wait(500);
const answerMail = smtp.messages.slice(before).find((m) => m.to.includes("ayse@ornek.com"));
check("sorana 'Sorun yanıtlandı' e-postası gider, soru ve yanıtla", Boolean(answerMail) && decodeSubject(answerMail.data) === "Sorun yanıtlandı: RTX 3060 12GB" && decodeParts(answerMail.data).text.includes("Mart 2027"));
const pub = (await anon.call("questions/list&listing=q1")).data.questions;
check("yanıtlanan soru herkese görünür, ad olmadan", pub.length === 1 && pub[0].answer.includes("Mart 2027") && !JSON.stringify(pub).includes("Ayşe") && pub[0].name === undefined, JSON.stringify(pub));
check("menü sayacı düşer", (await ali.call("messages/unread")).data.questions === 2);

const count = smtp.messages.length;
await ali.call("admin/question", { body: { id: questionId, answer: "Evet, garantisi Mart 2027'ye kadar; kutusu ve faturası var.", hidden: false } });
await ali.call("admin/question", { body: { id: questionId, answer: "Evet, garantisi Mart 2027'ye kadar; kutusu ve faturası var.", hidden: true } });
check("gizlenen soru ilandan kalkar", (await anon.call("questions/list&listing=q1")).data.questions.length === 0);
await ali.call("admin/question", { body: { id: questionId, answer: "Evet, garantisi Mart 2027'ye kadar; kutusu ve faturası var.", hidden: false } });
await wait(500);
check("düzenleme, gizleme ve geri açma ikinci e-posta göndermez", smtp.messages.length === count);
check("yanıt düzenlenir", (await anon.call("questions/list&listing=q1")).data.questions[0]?.answer.includes("faturası"));
check("yanıt sınırı 1000 karakter", (await ali.call("admin/question", { body: { id: questionId, answer: "a".repeat(1001) } })).status === 422);

const faq = await ali.call("admin/question-add", { body: { listingId: "q1", text: "Kargo var mı?", answer: "Yalnızca Antalya içinde elden teslim ediyoruz." } });
check("panel kendi sık sorusunu ekler", faq.status === 200 && faq.data.question.faq === true, JSON.stringify(faq.data));
const withFaq = (await anon.call("questions/list&listing=q1")).data.questions;
check("sık soru en üstte", withFaq.length === 2 && withFaq[0].faq === true && withFaq[0].text === "Kargo var mı?");
check("yanıtsız sık soru eklenemez", (await ali.call("admin/question-add", { body: { listingId: "q1", text: "Takas olur mu?", answer: "" } })).status === 422);

const mine = (await ayse.call("questions/mine")).data.questions;
check("Hesabım: üye kendi sorularını yanıtlarıyla görür", mine.length === 3 && mine.some((q) => q.id === questionId && q.answer.includes("faturası") && q.listingTitle === "RTX 3060 12GB"), JSON.stringify(mine));
check("Hesabım: girişsiz 401", (await anon.call("questions/mine")).status === 401);

const spam = mine.find((q) => q.answer === "")?.id;
check("panel soruyu siler", (await ali.call("admin/question-delete", { body: { id: spam } })).status === 200);
check("silinen soru ikinci kez 404", (await ali.call("admin/question-delete", { body: { id: spam } })).status === 404);
check("silindikten sonra yeni soru sorulabilir", (await ask(ayse, "Termal macunu yenilendi mi?")).status === 200);

/* ------------------------- Ban and account deletion ------------------------- */

await ask(mehmet, "Bu kartın hangi markası, MSI mi?");
const mehmetRow = (await ali.call("admin/customers")).data.customers.find((c) => c.email === "mehmet@ornek.com");
await ali.call("admin/customer-ban", { body: { id: mehmetRow?.id } });
check("yasaklanan üye soru soramaz", (await ask(mehmet, "Hâlâ satışta mı bu kart?")).status === 401);

await wait(61000); // the sign-up code's resend pause
await ayse.call("customer/delete-code", { body: {} });
await wait(300);
const deleted = await ayse.call("customer/delete", { body: { code: codeIn(lastTo("ayse@ornek.com")) } });
check("hesap silinir", deleted.data?.result === "deleted", JSON.stringify(deleted.data));
const after = (await ali.call("admin/questions")).data.questions;
check("silinen hesabın yanıtsız soruları gider", !after.some((q) => q.text.startsWith("Termal") || q.text.startsWith("Madencilikte")), JSON.stringify(after.map((q) => q.text)));
check("yanıtlanmış soru adsız kalır", after.some((q) => q.id === questionId && q.name === "Silinmiş müşteri") && (await anon.call("questions/list&listing=q1")).data.questions.length === 2);

await smtp.close();
console.log(failures === 0 ? "\nSoru-cevap testleri geçti." : `\n${failures} test başarısız.`);
process.exit(failures === 0 ? 0 : 1);
