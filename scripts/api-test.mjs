/**
 * End-to-end test for the PHP API (server/api) against a fresh, empty database.
 *
 *   php -S 127.0.0.1:8090 -t out   (with server/api copied to out/api and a test config.php)
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-test.mjs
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
  return { call, jar };
};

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

// ---- rate limit
const brute = browser();
let last = 0;
for (let i = 0; i < 6; i += 1) last = (await brute.call("auth/login", { body: { username: "alierenconba", password: `deneme-${i}-xxxx` } })).status;
check("5 hatalı denemeden sonra giriş kilitlenir", last === 429);
check("kilitliyken doğru şifre de beklemeli", (await brute.call("auth/login", { body: { username: "alierenconba", password: "AliYeniSifre-2027" } })).status === 429);

// ---- logout
await ali.call("auth/logout", { body: {} });
check("çıkıştan sonra oturum kapanır", (await ali.call("auth/me")).data.user === null);

console.log(failures ? `\n${failures} kontrol başarısız.` : "\nTüm API kontrolleri geçti.");
process.exit(failures ? 1 : 0);
