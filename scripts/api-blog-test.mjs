/**
 * Blog API: posts from the panel, public list and post, likes and comments from signed-in accounts, moderation,
 * the post page's head and the sitemap. Fresh, empty database with the e-mail test config.php.
 *
 *   php -S 127.0.0.1:8090 -t out scripts/php-router.php
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-blog-test.mjs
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

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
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

/* --------------------------- Panel: drafts and posts --------------------------- */

const first = await ali.call("admin/posts");
check("panel ilk açılışta hazır rehber taslaklarını ekler", first.status === 200 && first.data.posts.length === 4 && first.data.posts.every((p) => p.status === "taslak"), JSON.stringify(first.data).slice(0, 200));
const again = await ali.call("admin/posts");
check("hazır taslaklar bir kez eklenir", again.data.posts.length === 4);
check("taslaklar herkese açık listede yok", (await anon.call("blog/list")).data.posts.length === 0);
const draftSlug = first.data.posts[0].slug;
check("taslağın adresi herkese 404", (await anon.call(`blog/post&slug=${draftSlug}`)).status === 404);
check("panel uçları giriş ister", (await anon.call("admin/posts")).status === 401);

const cover = (await ali.upload(PNG, "&scope=listing")).data;
const inline = (await ali.upload(PNG, "&scope=listing")).data;
const body = `## Neden önemli\n\nİkinci el kart alırken **sıcaklık** ve *fan sesi* önemlidir. [İlanlara bak](/ilanlar/).\n\n![Test ekranı](photo:${inline.id})\n\n- Garanti\n- Fatura`;
const saved = await ali.call("admin/post", {
  body: { post: { title: "Ekran Kartı Rehberi", slug: "ekran-karti-rehberi", excerpt: "Kısa özet.", category: "rehber", body, status: "yayinda", cover: { kind: "server", id: cover.id, claim: cover.claim, alt: "Kapak" }, photos: [{ id: inline.id, claim: inline.claim }] } },
});
check("yazı kaydedilir ve yayınlanır", saved.status === 200 && saved.data.post.status === "yayinda" && saved.data.post.publishedAt, JSON.stringify(saved.data));
const postId = saved.data.post.id;
check("aynı slug ikinci yazıda 409", (await ali.call("admin/post", { body: { post: { title: "Başka", slug: "ekran-karti-rehberi", excerpt: "", category: "rehber", body: "x", status: "taslak" } } })).status === 409);
check("'yazi' slug'ı ayrılmış", (await ali.call("admin/post", { body: { post: { title: "Yazi", slug: "yazi", excerpt: "", category: "rehber", body: "x", status: "taslak" } } })).status === 422);
check("geçersiz kategori 422", (await ali.call("admin/post", { body: { post: { title: "X", slug: "x-y", excerpt: "", category: "spor", body: "x", status: "taslak" } } })).status === 422);
const photoPublic = await fetch(`${BASE}/?r=photos/get&id=${cover.id}`);
check("kapak fotoğrafı herkese açık", photoPublic.status === 200);
check("gövdedeki fotoğraf herkese açık", (await fetch(`${BASE}/?r=photos/get&id=${inline.id}`)).status === 200);

const list = (await anon.call("blog/list")).data;
check("yayındaki yazı listede, gövdesiz, okuma süresiyle", list.posts.length === 1 && list.posts[0].slug === "ekran-karti-rehberi" && list.posts[0].body === undefined && list.posts[0].readMinutes >= 1, JSON.stringify(list));
const view = (await anon.call("blog/post&slug=ekran-karti-rehberi")).data;
check("yazı herkese açık, beğeni sayısı 0", view.post.body.includes("Neden önemli") && view.likes === 0 && view.liked === false && view.comments.length === 0, JSON.stringify(view).slice(0, 300));

/* ------------------------------- Likes ------------------------------- */

check("girişsiz beğeni 401", (await anon.call("blog/like", { body: { postId } })).status === 401);
const ayse = await signUp("ayse@ornek.com", "Ayşe Yılmaz", "5321112233");
const liked = await ayse.call("blog/like", { body: { postId } });
check("hesapla beğeni", liked.status === 200 && liked.data.liked === true && liked.data.likes === 1, JSON.stringify(liked.data));
const mine = (await ayse.call("blog/post&slug=ekran-karti-rehberi")).data;
check("beğenen kendi beğenisini görür", mine.liked === true && mine.likes === 1);
const unliked = await ayse.call("blog/like", { body: { postId } });
check("ikinci beğeni geri alır, sayı eksiye düşmez", unliked.data.liked === false && unliked.data.likes === 0);
await ayse.call("blog/like", { body: { postId } });
check("taslağa beğeni 404", (await ayse.call("blog/like", { body: { postId: first.data.posts[0].id } })).status === 404);

/* ------------------------------ Comments ------------------------------ */

check("girişsiz yorum 401", (await anon.call("blog/comment", { body: { postId, text: "Merhaba" } })).status === 401);
check("çok kısa yorum 422", (await ayse.call("blog/comment", { body: { postId, text: "a" } })).status === 422);
const comment = await ayse.call("blog/comment", { body: { postId, text: "Çok faydalı bir yazı, teşekkürler!" } });
check("yorum onay bekler", comment.status === 200 && comment.data.comment.status === "bekliyor", JSON.stringify(comment.data));
await wait(400);
const adminMail = lastTo("panel@kurozen.tr");
check("yöneticiye yeni yorum e-postası", adminMail && decodeSubject(adminMail.data).includes("Blog"), adminMail ? decodeSubject(adminMail.data) : "yok");
check("bekleyen yorum herkese görünmez", (await anon.call("blog/post&slug=ekran-karti-rehberi")).data.comments.length === 0);
const own = (await ayse.call("blog/post&slug=ekran-karti-rehberi")).data.comments;
check("yazan kendi bekleyen yorumunu görür", own.length === 1 && own[0].mine === true && own[0].status === "bekliyor", JSON.stringify(own));
const moderation = (await ali.call("admin/blog-comments")).data.comments;
check("panelde yorum, yazı başlığıyla", moderation.length === 1 && moderation[0].postTitle === "Ekran Kartı Rehberi" && moderation[0].name === "Ayşe Y.");
await ali.call("admin/blog-comment", { body: { id: moderation[0].id, status: "yayinda" } });
const shown = (await anon.call("blog/post&slug=ekran-karti-rehberi")).data.comments;
check("onaylanan yorum herkese görünür, kısa adla", shown.length === 1 && shown[0].name === "Ayşe Y." && shown[0].text.includes("faydalı") && shown[0].mine === undefined, JSON.stringify(shown));
check("listede sayılar", (await anon.call("blog/list")).data.posts[0].comments === 1 && (await anon.call("blog/list")).data.posts[0].likes === 1);

/* ------------------------- Page head and sitemap ------------------------- */

const page = await fetch(`${SITE}/blog/ekran-karti-rehberi/`);
const html = await page.text();
check("yazı sayfası başlığı ve canonical", page.status === 200 && html.includes("<title>Ekran Kartı Rehberi · Kurozen Gear</title>") && html.includes('href="https://kurozen.tr/blog/ekran-karti-rehberi/"'), html.match(/<title>.*?<\/title>/)?.[0]);
check("yazı sayfasında BlogPosting", html.includes('"@type":"BlogPosting"') && html.includes('"headline":"Ekran Kartı Rehberi"'));
check("yazı sayfası og görseli kapaktan", html.includes(`photos/get&amp;id=${cover.id}`) || html.includes(`photos/get&id=${cover.id}`));
const draftPage = await fetch(`${SITE}/blog/${draftSlug}/`);
check("taslak yazı sayfası noindex", (await draftPage.text()).includes("noindex"));
const sitemap = await (await fetch(`${SITE}/sitemap.xml`)).text();
check("site haritasında blog ve yazı", sitemap.includes("https://kurozen.tr/blog/</loc>") && sitemap.includes("https://kurozen.tr/blog/ekran-karti-rehberi/</loc>") && !sitemap.includes(draftSlug));

/* ------------------------- Edit, delete, accounts ------------------------- */

const current = (await ali.call("admin/posts")).data.posts.find((p) => p.id === postId);
const renamed = await ali.call("admin/post", { body: { post: { ...current, title: "Ekran Kartı Rehberi 2027", base: current.version } } });
check("yazı güncellenir", renamed.status === 200 && renamed.data.post.title === "Ekran Kartı Rehberi 2027");
check("eski sürümle kaydetme 409", (await ali.call("admin/post", { body: { post: { ...current, base: current.version } } })).status === 409);
await ali.call("admin/post", { body: { post: { ...renamed.data.post, status: "taslak", base: renamed.data.post.version } } });
check("taslağa alınan yazı herkesten gizlenir", (await anon.call("blog/post&slug=ekran-karti-rehberi")).status === 404);

await ayse.call("customer/delete-code", { body: {} });
await wait(300);
await ayse.call("customer/delete", { body: { code: codeIn(lastTo("ayse@ornek.com")) } });
const afterDelete = (await ali.call("admin/blog-comments")).data.comments;
check("silinen hesabın yorumu ve beğenisi kalkar", afterDelete.length === 0 && (await ali.call("admin/posts")).data.posts.find((p) => p.id === postId).likes === 0, JSON.stringify(afterDelete));

const removed = await ali.call("admin/post-delete", { body: { id: postId } });
check("yazı silinir", removed.status === 200 && !(await ali.call("admin/posts")).data.posts.some((p) => p.id === postId));
check("silinen yazının görselleri kalkar", (await fetch(`${BASE}/?r=photos/get&id=${cover.id}`)).status === 404);

await smtp.close();
console.log(failures ? `\n${failures} kontrol başarısız.` : "\nTüm blog kontrolleri geçti.");
process.exit(failures ? 1 : 0);
