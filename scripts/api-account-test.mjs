/**
 * Customer accounts (sign-up and sign-in by an e-mailed code) and every notification e-mail of the PHP API,
 * against a fresh, empty database and the same test config.php as api-mail-test.mjs (SMTP to 127.0.0.1:2525,
 * which this script serves itself).
 *
 *   php -S 127.0.0.1:8090 -t out
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-account-test.mjs
 *
 * Never point this at the live site: it runs setup and creates accounts.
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
  return { call, upload, jar };
};

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const smtp = await startFakeSmtp(2525);
const mailsTo = (address) => smtp.messages.filter((m) => m.to.includes(address));
const subjectsTo = (address) => mailsTo(address).map((m) => decodeSubject(m.data));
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
await ali.call("auth/profile", { body: { email: "ali@ornek.com", notify: true } });
await ali.call("admin/mail-switch", { body: { on: true } });

const ADMIN = "ali@ornek.com";
const EMAIL = "musteri@ornek.com";
const register = (who, body) => who.call("customer/register", { body: { name: "Ayşe Yılmaz", email: EMAIL, phone: "0532 111 22 33", terms: true, ...body } });

// ---- Sign-up
const ayse = browser();
{
  check("site hesap sisteminin açık olduğunu bilir", (await ayse.call("auth/config")).data?.accounts === true);
  check("koşullar kabul edilmeden kayıt olmaz", (await register(ayse, { terms: false })).status === 422);
  check("geçersiz e-postayla kayıt olmaz", (await register(ayse, { email: "musteri@" })).status === 422);
  check("geçersiz telefonla kayıt olmaz", (await register(ayse, { phone: "123" })).status === 422);
  check("adsız kayıt olmaz", (await register(ayse, { name: "A" })).status === 422);
  check("hata durumunda e-posta gitmez", mailsTo(EMAIL).length === 0);

  const started = await register(ayse, { email: "  Musteri@Ornek.COM " });
  await wait(200);
  const mail = lastTo(EMAIL);
  check(
    "kayıt kodu e-postayla gider",
    started.status === 200 && started.data?.status === "sent" && started.data?.expiresIn > 0 && Boolean(mail) && /^Kayıt kodun: \d{6}$/.test(decodeSubject(mail.data)),
    JSON.stringify(started),
  );
  const html = mail ? decodeParts(mail.data).html : "";
  const code = codeIn(mail);
  check("kod e-postası yeni şablonda, kod büyük yazılı", Boolean(code) && html.includes(code) && html.includes("KUROZEN") && html.includes("10 dakika"));
  check("kod e-postasında reklam yok, uyarı var", Boolean(mail) && decodeParts(mail.data).text.includes("İstemediysen bu e-postayı yok say."));
  check("bir dakika dolmadan yeni kod istenemez", (await register(ayse)).status === 429);

  const wrongCode = code === "000000" ? "111111" : "000000";
  const wrong = await ayse.call("customer/verify", { body: { email: EMAIL, code: wrongCode } });
  check("yanlış kod reddedilir, hak düşer", wrong.data?.result === "wrong" && wrong.data?.attemptsLeft === 4, JSON.stringify(wrong.data));
  check("yanlış koddan sonra oturum yok", (await ayse.call("customer/me")).data?.customer === null);
  const ok = await ayse.call("customer/verify", { body: { email: EMAIL, code } });
  check(
    "doğru kod hesabı açar ve giriş yapar",
    ok.data?.result === "ok" && ok.data?.customer?.email === EMAIL && ok.data?.customer?.name === "Ayşe Yılmaz" && ok.data?.customer?.phone === "5321112233",
    JSON.stringify(ok.data),
  );
  await wait(300);
  check("yeni üye kaydı yöneticiye e-postayla bildirilir", subjectsTo(ADMIN).includes("Yeni üye kaydı"), JSON.stringify(subjectsTo(ADMIN)));
  const me = (await ayse.call("customer/me")).data?.customer;
  check("oturum çerezle sürer", me?.email === EMAIL && me?.notify === true, JSON.stringify(me));
  check("kod ikinci kez kullanılamaz", (await browser().call("customer/verify", { body: { email: EMAIL, code } })).data?.result === "none");
}

// ---- Signing up again with the same address signs in; names and numbers are not overwritten
{
  const other = browser();
  const again = await register(other, { name: "Kötü Niyet", phone: "05559998877" });
  await wait(200);
  const mail = lastTo(EMAIL);
  check("aynı adresle yeniden kayıt aynı yanıtı verir, giriş kodu gider", again.status === 200 && again.data?.status === "sent" && /^Giriş kodun: \d{6}$/.test(decodeSubject(mail.data)));
  const ok = await other.call("customer/verify", { body: { email: EMAIL, code: codeIn(mail) } });
  check("var olan hesabın adı ve numarası değişmez", ok.data?.customer?.name === "Ayşe Yılmaz" && ok.data?.customer?.phone === "5321112233", JSON.stringify(ok.data));
  await other.call("customer/logout", { body: {} });
  check("çıkış oturumu kapatır", (await other.call("customer/me")).data?.customer === null);
}

// ---- Sign-in
{
  const visitor = browser();
  const unknown = await visitor.call("customer/login", { body: { email: "yok@ornek.com" } });
  await wait(200);
  const noAccount = lastTo("yok@ornek.com");
  check(
    "hesapsız adres aynı yanıtı alır, kayıt bağlantılı e-posta gider",
    unknown.status === 200 && unknown.data?.status === "sent" && Boolean(noAccount) && !codeIn(noAccount) && decodeParts(noAccount.data).text.includes("/kayit/"),
    JSON.stringify(unknown),
  );
  check("hesapsız adresin koduyla giriş olmaz", (await visitor.call("customer/verify", { body: { email: "yok@ornek.com", code: "123456" } })).data?.result === "none");
  const again = await visitor.call("customer/login", { body: { email: "yok@ornek.com" } });
  check("hesapsız adrese 'hesap yok' e-postası dakikada bir", again.status === 429, JSON.stringify(again));
  const signUp = await register(visitor, { email: "yok@ornek.com", name: "Yeni Kişi" });
  await wait(200);
  check(
    "'hesap yok' e-postasından hemen sonra kayıt kodu istenebilir",
    signUp.status === 200 && Boolean(codeIn(lastTo("yok@ornek.com"))),
    JSON.stringify(signUp),
  );

  const tablet = browser();
  await wait(61000); // the resend pause of the address
  const login = await tablet.call("customer/login", { body: { email: EMAIL } });
  await wait(200);
  const mail = lastTo(EMAIL);
  check("kayıtlı adrese giriş kodu gider", login.status === 200 && /^Giriş kodun: \d{6}$/.test(decodeSubject(mail.data)));
  for (let i = 0; i < 4; i += 1) await tablet.call("customer/verify", { body: { email: EMAIL, code: codeIn(mail) === "999999" ? "888888" : "999999" } });
  const locked = await tablet.call("customer/verify", { body: { email: EMAIL, code: "999990" === codeIn(mail) ? "999991" : "999990" } });
  check("5 yanlış denemede kod iptal edilir", locked.data?.result === "locked", JSON.stringify(locked.data));
  check("iptal edilen kod doğru yazılsa da geçmez", (await tablet.call("customer/verify", { body: { email: EMAIL, code: codeIn(mail) } })).data?.result === "none");
}

// ---- Records belong to the account
const offerFields = {
  title: "Hesap sistemi", cpu: "Ryzen 5 5600", gpu: "RTX 3060", ram: "16 GB", storage: "1 TB NVMe", motherboard: "",
  psu: "", caseAndOther: "", usage: "Günlük oyun", knownIssues: "", hasBox: false, hasInvoice: false, accessories: "",
  expectedPrice: "25.000", description: "",
};
const newOffer = async (who) => {
  const photo = (await who.upload(PNG)).data;
  return who.call("offers/create", { body: { phone: "5321112233", fields: offerFields, photos: [photo] } });
};
const anonymous = browser();
check("girişsiz teklif gönderilemez", (await newOffer(anonymous)).status === 401);
const offer = (await newOffer(ayse)).data;
await wait(300);
check("girişli teklif kaydedilir, e-posta hesaba bağlı", Boolean(offer?.offer?.id) && offer?.email?.status === "account", JSON.stringify(offer?.email));
check("teklifini aldık e-postası doğrulama beklemeden hesaba gider", subjectsTo(EMAIL).includes(`${offer.offer.number}: teklifini aldık`));
{
  const laptop = browser();
  await laptop.call("customer/login", { body: { email: "ikinci@ornek.com" } });
  const stranger = (await laptop.call("customer/records", { body: {} })).data;
  check("başka biri anahtarsız teklifi göremez", (stranger?.offers ?? []).length === 0 && stranger?.customer === null);
  const mine = (await ayse.call("customer/records", { body: {} })).data;
  check("hesap sahibi anahtarsız teklifini görür", mine?.offers?.some((o) => o.id === offer.offer.id) && mine?.customer?.email === EMAIL);
}

// An old record left without an account, with this address confirmed by the old link, joins the account.
{
  const old = browser();
  const request = await old.call("requests/create", { body: { part: "Eski talep", category: "ekran-karti", maxBudget: null, note: "", name: "Ayşe", phone: "5321112233", email: "eski@ornek.com" } });
  await wait(200);
  const token = decodeParts(lastTo("eski@ornek.com").data).text.match(/\/e-posta\/\?t=([a-f0-9]{64})/)?.[1];
  await old.call("contacts/confirm", { body: { t: token } });
  const before = (await ayse.call("customer/records", { body: {} })).data;
  check("başka adresin eski kaydı hesaba katılmaz", !before.requests.some((r) => r.id === request.data?.request?.id));
  const eski = browser();
  await register(eski, { email: "eski@ornek.com", name: "Eski Müşteri" });
  await wait(200);
  await eski.call("customer/verify", { body: { email: "eski@ornek.com", code: codeIn(lastTo("eski@ornek.com")) } });
  const after = (await eski.call("customer/records", { body: {} })).data;
  check("doğrulanmış adresin eski kaydı kayıt olunca hesaba bağlanır", after?.requests?.some((r) => r.id === request.data?.request?.id), JSON.stringify(after?.requests));
}

// ---- Every notification, one by one
const sync = async (kind, id, data) => {
  const versions = (await ali.call("admin/snapshot")).data.versions;
  const result = await ali.call("admin/sync", { body: { changes: [{ kind, id, op: "put", base: versions[`${kind}:${id}`] ?? null, data }] } });
  await wait(300);
  return result;
};
const stored = async (plural, id) => (await ali.call("admin/snapshot")).data[plural].find((item) => item.id === id);
const moveOffer = async (id, status) => {
  const current = await stored("offers", id);
  return sync("offer", id, { ...current, status, quotedPrice: status === "teklif-verildi" ? 20000 : current.quotedPrice, events: [...current.events, { id: `e${Date.now()}`, at: new Date().toISOString(), kind: "durum", status }] });
};
const expect = (event, address, subject) => check(`${event}: "${subject}" e-postası gider`, subjectsTo(address).includes(subject), JSON.stringify(subjectsTo(address).slice(-4)));
const n = offer.offer.number;
{
  expect("admin-new-offer", ADMIN, `Yeni teklif: ${n}`);
  expect("offer-received", EMAIL, `${n}: teklifini aldık`);
  await moveOffer(offer.offer.id, "bilgi-bekleniyor");
  expect("offer-info", EMAIL, `${n}: senden ek bilgi bekliyoruz`);
  await ayse.call("offers/reply", { body: { id: offer.offer.id, message: "Faturası var." } });
  await wait(300);
  expect("admin-offer-reply", ADMIN, `Satıcı yanıt verdi: ${n}`);
  await moveOffer(offer.offer.id, "teklif-verildi");
  expect("offer-price", EMAIL, `${n}: fiyat teklifimiz hazır`);
  await ayse.call("offers/decide", { body: { id: offer.offer.id, accept: true } });
  await wait(300);
  expect("admin-offer-decision", ADMIN, `Satıcı fiyat teklifini kabul etti: ${n}`);
  const second = (await newOffer(ayse)).data;
  await moveOffer(second.offer.id, "kabul-edildi");
  expect("offer-accepted", EMAIL, `${second.offer.number}: teklifin kabul edildi`);
  const third = (await newOffer(ayse)).data;
  await moveOffer(third.offer.id, "reddedildi");
  expect("offer-rejected", EMAIL, `${third.offer.number}: teklifin olumlu sonuçlanmadı`);

  const photo = (await ali.upload(PNG, "&scope=listing")).data;
  const listing = {
    id: "ilan_hesap", title: "RTX 3070 8 GB", category: "ekran-karti", condition: "iyi", price: 15000, summary: "", description: "",
    specs: [], photos: [{ kind: "server", id: photo?.id, alt: "kart" }], status: "yayinda", featured: false, isSample: false,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), soldAt: null,
  };
  await sync("listing", listing.id, listing);

  const request = (await ayse.call("requests/create", { body: { part: "RTX 3070", category: "ekran-karti", maxBudget: null, note: "", name: "Ayşe", phone: "5321112233" } })).data;
  await wait(300);
  check("girişli talep hesaba bağlı", request?.email?.status === "account");
  expect("admin-new-request", ADMIN, "Parça talebi: RTX 3070");
  expect("request-received", EMAIL, "Parça talebini aldık: RTX 3070");
  const found = await ali.call("admin/request-notify", { body: { requestId: request.request.id, listingId: listing.id } });
  check("parça bulundu yöneticiden gönderilir", found.status === 200 && found.data?.sent?.mail === 1, JSON.stringify(found.data));
  expect("part-found", EMAIL, "Aradığın parça için ilan yayında: RTX 3070");
  const withdrawn = await ayse.call("requests/withdraw", { body: { id: request.request.id, key: request.key } });
  await wait(300);
  check("müşteri talebini geri çeker", withdrawn.status === 200, JSON.stringify(withdrawn.data));
  expect("admin-request-withdrawn", ADMIN, "Talep geri çekildi: RTX 3070");

  const alert = await ayse.call("alerts/create", { body: { listingId: listing.id } });
  await wait(300);
  expect("admin-new-alert", ADMIN, "Fiyat alarmı: RTX 3070 8 GB");
  check("girişli müşteri e-posta yazmadan alarm kurar", alert.status === 200 && alert.data?.channel === "mail" && alert.data?.email?.status === "account", JSON.stringify(alert.data));
  const alerts = (await ayse.call("alerts/mine", { body: { items: [] } })).data?.alerts ?? [];
  check("alarm anahtarsız da hesapta görünür", alerts.some((a) => a.id === alert.data?.alert?.id));
  await sync("listing", listing.id, { ...listing, price: 14000 });
  expect("price-drop", EMAIL, "Fiyatı düştü: RTX 3070 8 GB");

  await ali.call("admin/settings", { body: { meeting: { days: [1, 2, 3, 4, 5, 6, 7], slots: ["aksam"], place: "Test noktası" } } });
  const interest = (await ayse.call("interests/create", { body: { listingId: listing.id, name: "Ayşe", phone: "5321112233", message: "" } })).data;
  await wait(300);
  check("girişli ilgi hesaba bağlı", interest?.email?.status === "account");
  expect("admin-new-interest", ADMIN, "İlana ilgi: RTX 3070 8 GB");
  expect("interest-received", EMAIL, "İlgini aldık: RTX 3070 8 GB");
  const tomorrow = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date())}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const time = { date: tomorrow.toISOString().slice(0, 10), slot: "aksam" };
  const storedInterest = await stored("interests", interest.interest.id);
  await sync("interest", storedInterest.id, { ...storedInterest, visit: { options: [], status: "onerildi", time, changedAt: new Date().toISOString() } });
  expect("visit-proposed", EMAIL, "Görme zamanı önerimiz: RTX 3070 8 GB");
  await sync("interest", storedInterest.id, { ...(await stored("interests", storedInterest.id)), visit: { options: [], status: "onaylandi", time, changedAt: new Date().toISOString() } });
  expect("visit-confirmed", EMAIL, "Görme zamanın onaylandı: RTX 3070 8 GB");

  await sync("listing", listing.id, { ...listing, price: 14000, status: "rezerve" });
  const queued = (await ayse.call("interests/create", { body: { listingId: listing.id, name: "Ayşe", phone: "5321112233", message: "Sıradayım" } })).data;
  await wait(300);
  check("rezervedeki ilana ilgi sıraya girer", queued?.interest?.queued === true, JSON.stringify(queued?.interest));
  await sync("listing", listing.id, { ...listing, price: 14000, status: "yayinda" });
  expect("listing-available", EMAIL, "Yeniden satışta: RTX 3070 8 GB");
  await sync("listing", listing.id, { ...listing, price: 14000, status: "satildi" });
  expect("alert-sold", EMAIL, "Satıldı: RTX 3070 8 GB");

  const build = (await ayse.call("builds/create", { body: { budget: 30000, usage: "oyun", apps: "", includeMonitor: false, includePeripherals: false, note: "", name: "Ayşe", phone: "5321112233" } })).data;
  await wait(300);
  check("girişli sistem talebi hesaba bağlı", build?.email?.status === "account");
  expect("admin-new-build", ADMIN, "Yeni sistem talebi: ₺30.000");
  expect("build-received", EMAIL, "Sistem talebini aldık");
  const storedBuild = await stored("builds", build.build.id);
  await sync("build-request", build.build.id, { ...storedBuild, proposal: { text: "Öneri", listingIds: [listing.id], at: new Date().toISOString() } });
  expect("build-ready", EMAIL, "Sistem önerimiz hazır");
  const readyHtml = decodeParts(mailsTo(EMAIL).find((m) => decodeSubject(m.data) === "Sistem önerimiz hazır").data).html;
  check("öneri e-postasında önerilen ilanın fotoğrafı var", readyHtml.includes(`r=photos/card&amp;id=${photo?.id}`));

  const failed = (await ali.call("admin/settings")).data?.log?.filter((l) => l.channel === "mail" && l.status !== "sent") ?? [];
  check("hiçbir bildirim e-postası başarısız ya da atlanmış değil", failed.length === 0, JSON.stringify(failed));
}

// ---- Profile and notification switch
{
  const updated = await ayse.call("customer/profile", { body: { name: "Ayşe Kaya", phone: "0533 444 55 66", notify: false } });
  check("müşteri adını ve numarasını değiştirir", updated.data?.customer?.name === "Ayşe Kaya" && updated.data?.customer?.phone === "5334445566" && updated.data?.customer?.notify === false, JSON.stringify(updated.data));
  check("geçersiz numara kaydedilmez", (await ayse.call("customer/profile", { body: { name: "Ayşe Kaya", phone: "12", notify: false } })).status === 422);
  check("girişsiz profil değiştirilemez", (await anonymous.call("customer/profile", { body: { name: "X Y", phone: "05321112233", notify: true } })).status === 401);
  const before = mailsTo(EMAIL).length;
  const muted = (await newOffer(ayse)).data;
  await wait(300);
  check("bildirimler kapalıyken e-posta gitmez", mailsTo(EMAIL).length === before && Boolean(muted?.offer));
  await ayse.call("customer/profile", { body: { name: "Ayşe Kaya", phone: "05334445566", notify: true } });
  await moveOffer(muted.offer.id, "teklif-verildi");
  check("bildirimler açılınca e-posta yeniden gider", subjectsTo(EMAIL).includes(`${muted.offer.number}: fiyat teklifimiz hazır`));
  const fresh = (await newOffer(ayse)).data;
  check("yeni teklif güncel numarayla kaydedilir", (await stored("offers", fresh.offer.id))?.ownerPhone === "5334445566");
}

await smtp.close();
if (failures > 0) {
  console.log(`\n${failures} kontrol başarısız.`);
  process.exit(1);
}
console.log("\nTüm hesap ve bildirim kontrolleri geçti.");
