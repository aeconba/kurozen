/**
 * KurozenNews API: the key made in the panel, news sent with it (news/ingest), what is refused and skipped, the
 * daily limit, the public list and news page, hiding and deleting from the panel, the page head and the sitemap.
 * Fresh, empty database.
 *
 *   php -S 127.0.0.1:8090 -t out scripts/php-router.php
 *   API_BASE=http://127.0.0.1:8090/api DB_PASS=... node scripts/api-news-test.mjs
 *
 * Never point this at the live site: it runs setup and writes records.
 */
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
  return { call };
};

/** A site page, read to the end (an unread body can stall the next request to php -S). */
const page = async (path) => {
  const response = await fetch(`${SITE}${path}`);
  return { status: response.status, html: await response.text() };
};

/** The scheduled writer: no cookies, only the key header. */
const writer = async (route, key, body = {}, extra = {}) => {
  const response = await fetch(`${BASE}/?r=${route}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-kurozen": "1", ...(key === null ? {} : { "x-news-key": key }), ...extra },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
};

const BODY =
  "NVIDIA yeni kartını duyurdu. Kartın bellek miktarı ve güç tüketimi önceki nesle göre değişti; şirketin açıkladığı rakamlara göre aynı fiyat aralığında daha yüksek performans hedefleniyor.\n\n## Neler Değişti?\n\n- Daha fazla bellek\n- Yeni güç konnektörü\n\nAyrıntılar kaynakta.";
const MEANING =
  "İkinci elde bir önceki neslin fiyatı genelde yeni kart rafa çıkınca düşer; alım için birkaç hafta beklemek mantıklı olabilir.";
const item = (n, over = {}) => ({
  title: `Test haberi ${n}: Ekran kartı pazarında yeni dönem`,
  summary: "Bir donanım üreticisi yeni ürününü duyurdu; fiyat ve çıkış tarihi kaynakta açıklandı.",
  body: BODY,
  meaning: MEANING,
  tags: ["ekran-karti"],
  brands: ["NVIDIA"],
  sources: [{ name: "Örnek Kaynak", url: `https://example.com/haber/${n}` }],
  ...over,
});

await fetch(`${BASE}/setup.php`, {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ db_pass: DB_PASS, u1: "alierenconba", n1: "Ali Eren", p1: "GeciciSifre-123", r1: "GeciciSifre-123" }).toString(),
});
const ali = browser();
await ali.call("auth/login", { body: { username: "alierenconba", password: "GeciciSifre-123" } });
await ali.call("auth/password", { body: { current: "GeciciSifre-123", next: "AliYeniSifre-2027" } });
const guest = browser();

/* ------------------------------- The key -------------------------------- */

check("anahtar yokken gönderim reddedilir", (await writer("news/ping", "herhangi-bir-sey")).status === 401);
check("anahtarsız deneme reddedilir", (await writer("news/ping", null)).status === 401);
const empty = await ali.call("admin/news");
check("panel: haber yok, anahtar kurulmamış", empty.status === 200 && empty.data.news.length === 0 && empty.data.key.set === false && empty.data.lastIngest === null, JSON.stringify(empty.data));
check("ziyaretçi paneldeki haberleri göremez", (await guest.call("admin/news")).status === 401);
check("ziyaretçi anahtar oluşturamaz", (await guest.call("admin/news-key", { body: {} })).status === 401);

const made = await ali.call("admin/news-key", { body: {} });
const key = made.data?.key;
check("yönetici anahtar oluşturur (bir kez gösterilir)", made.status === 200 && typeof key === "string" && key.length >= 64, JSON.stringify(made.data));
const afterKey = await ali.call("admin/news");
check("panel: anahtar kurulu, değeri yok", afterKey.data.key.set === true && typeof afterKey.data.key.createdAt === "string" && !JSON.stringify(afterKey.data).includes(key));
const ping = await writer("news/ping", key);
check("anahtarla deneme bağlantısı", ping.status === 200 && ping.data.ok === true && ping.data.today === 0 && ping.data.limit === 12, JSON.stringify(ping.data));
check("X-Kurozen başlığı olmadan reddedilir", (await writer("news/ping", key, {}, { "x-kurozen": "" })).status === 403);
check("yanlış anahtar reddedilir", (await writer("news/ping", `${key.slice(0, -1)}x`)).status === 401);

/* -------------------------------- Ingest -------------------------------- */

const first = await writer("news/ingest", key, {
  items: [
    item(1, { title: "Çığır açan GPU: İşlemci ve ekran kartı üreticileri şaşırttı", brands: ["NVIDIA", "AMD"], tags: ["ekran-karti", "islemci"] }),
    item(2, { title: "Samsung yeni SSD serisini duyurdu", tags: ["depolama"], brands: ["Samsung"], sources: [{ name: "Kaynak", url: "https://Example.com/haber/2/?utm_source=x#ust" }] }),
  ],
});
check("2 haber eklenir", first.status === 200 && first.data.created.length === 2 && first.data.skipped.length === 0, JSON.stringify(first.data));
const slugA = first.data?.created?.[0]?.slug;
const slugB = first.data?.created?.[1]?.slug;
check("adres Türkçe harflerden üretilir", slugA === "cigir-acan-gpu-islemci-ve-ekran-karti-ureticileri-sasirtti", slugA);

const again = await writer("news/ingest", key, { items: [item(3, { title: "Başka başlık, aynı kaynak", sources: [{ name: "K", url: "https://example.com/haber/2" }] })] });
check("aynı kaynak ikinci kez girmez", again.data.created.length === 0 && /aynı kaynak/i.test(again.data.skipped[0]?.reason ?? ""), JSON.stringify(again.data));
const sameTitle = await writer("news/ingest", key, { items: [item(4, { title: "Samsung yeni SSD serisini duyurdu" })] });
check("aynı başlık ikinci kez girmez", sameTitle.data.created.length === 0 && /aynı başlık/i.test(sameTitle.data.skipped[0]?.reason ?? ""), JSON.stringify(sameTitle.data));
const twins = await writer("news/ingest", key, { items: [item(5), item(6, { sources: [{ name: "K", url: "https://example.com/haber/5" }] })] });
check("aynı çağrıda aynı kaynak bir kez girer", twins.data.created.length === 1 && twins.data.skipped.length === 1, JSON.stringify(twins.data));

const mixed = await writer("news/ingest", key, {
  items: [
    item(7, { sources: [{ name: "K", url: "http://example.com/haber/7" }] }),
    item(8, { title: "x".repeat(141) }),
    item(9, { tags: ["uzay"] }),
    item(10, { sources: [] }),
    item(11, { body: `${BODY}\n\nRule the dark.` }),
    item(12, { summary: 42 }),
    item(13),
  ],
});
const reasons = (mixed.data?.skipped ?? []).map((s) => s.reason).join(" | ");
check("bozuk haberler atlanır, sağlam olan girer", mixed.status === 200 && mixed.data.created.length === 1 && mixed.data.skipped.length === 6, JSON.stringify(mixed.data));
check("atlanma nedenleri Türkçe", /https/.test(reasons) && /başlık/i.test(reasons) && /etiket/i.test(reasons) && /kaynak/i.test(reasons) && /slogan/i.test(reasons) && /özet/i.test(reasons), reasons);
check("liste olmayan gövde reddedilir", (await writer("news/ingest", key, { items: "yok" })).status === 400);
check("bir çağrıda en çok 8 haber", (await writer("news/ingest", key, { items: Array.from({ length: 9 }, (_, i) => item(100 + i)) })).status === 422);

/* ------------------------------ Public views ----------------------------- */

const list = await guest.call("news/list");
check("herkese açık liste: 4 haber, en yeni önce", list.status === 200 && list.data.news.length === 4 && list.data.news[0].title.startsWith("Test haberi 13"), JSON.stringify(list.data?.news?.map((n) => n.title)));
const listed = list.data.news.find((n) => n.slug === slugA);
check("listede gövde yok, özet ve etiketler var", listed && listed.body === undefined && listed.meaning === undefined && listed.summary && listed.tags.join() === "ekran-karti,islemci" && listed.brands.join() === "NVIDIA,AMD" && listed.status === undefined && listed.sourceKeys === undefined, JSON.stringify(listed));
const one = await guest.call(`news/post&slug=${slugA}`);
check("haber: gövde, anlamı ve kaynaklar", one.status === 200 && one.data.news.body === BODY && one.data.news.meaning === MEANING && one.data.news.sources[0].url === "https://example.com/haber/1", JSON.stringify(one.data));
check("olmayan haber 404", (await guest.call("news/post&slug=boyle-bir-haber-yok")).status === 404);
check("geçersiz adres 404", (await guest.call("news/post&slug=../etc")).status === 404);

const newsPage = await page(`/haberler/${slugA}/`);
const html = newsPage.html;
check("haber sayfası başlığı ve canonical", newsPage.status === 200 && html.includes("<title>Çığır açan GPU: İşlemci ve ekran kartı üreticileri şaşırttı · Kurozen Gear</title>") && html.includes(`href="https://kurozen.tr/haberler/${slugA}/"`), html.match(/<title>.*?<\/title>/)?.[0]);
check("haber sayfasında NewsArticle", html.includes('"@type":"NewsArticle"') && html.includes('"datePublished"'));
const sitemap = (await page("/sitemap.xml")).html;
check("site haritasında haberler", sitemap.includes(`https://kurozen.tr/haberler/${slugA}/</loc>`) && sitemap.includes(`https://kurozen.tr/haberler/${slugB}/</loc>`));

/* --------------------------------- Panel -------------------------------- */

const panel = await ali.call("admin/news");
const panelA = panel.data.news.find((n) => n.slug === slugA);
check("panel: tüm haberler durumlarıyla", panel.data.news.length === 4 && panelA?.status === "yayinda" && panelA.body === BODY, JSON.stringify(panel.data.news.map((n) => n.status)));
check("panel: son gönderim", panel.data.lastIngest && typeof panel.data.lastIngest.at === "string" && panel.data.lastIngest.created === 1, JSON.stringify(panel.data.lastIngest));
check("geçersiz durum reddedilir", (await ali.call("admin/news-status", { body: { id: panelA.id, status: "silindi" } })).status === 422);
const hidden = await ali.call("admin/news-status", { body: { id: panelA.id, status: "gizli" } });
check("haber gizlenir", hidden.status === 200);
check("gizli haber listede yok", !(await guest.call("news/list")).data.news.some((n) => n.slug === slugA));
check("gizli haber açılmaz", (await guest.call(`news/post&slug=${slugA}`)).status === 404);
check("gizli haber sayfası 404", (await page(`/haberler/${slugA}/`)).status === 404);
check("gizli haber site haritasında yok", !(await page("/sitemap.xml")).html.includes(`/haberler/${slugA}/`));
await ali.call("admin/news-status", { body: { id: panelA.id, status: "yayinda" } });
check("haber yeniden yayına alınır", (await guest.call(`news/post&slug=${slugA}`)).status === 200);
check("ziyaretçi haber gizleyemez", (await guest.call("admin/news-status", { body: { id: panelA.id, status: "gizli" } })).status === 401);

const panelB = panel.data.news.find((n) => n.slug === slugB);
check("haber silinir", (await ali.call("admin/news-delete", { body: { id: panelB.id } })).status === 200);
check("silinen haber açılmaz", (await guest.call(`news/post&slug=${slugB}`)).status === 404);
const reuse = await writer("news/ingest", key, { items: [item(2, { title: "Samsung yeni SSD serisini duyurdu", tags: ["depolama"], sources: [{ name: "K", url: "https://example.com/haber/2" }] })] });
check("silinen haber yeniden gönderilebilir", reuse.data.created.length === 1 && reuse.data.created[0].slug === slugB, JSON.stringify(reuse.data));

/* ------------------------------ Daily limit ------------------------------ */

// Long items: the batch is well over the API's usual 64 KB request limit, as 8 full-length news can be.
const LONG_BODY = `${BODY}\n\n${"Çığır açan güç ve şık soğutma özellikleri öne çıkıyor. ".repeat(130)}`.slice(0, 7900);
const fill = await writer("news/ingest", key, { items: Array.from({ length: 8 }, (_, i) => item(200 + i, { body: LONG_BODY })) });
check("uzun haberlerle dolu gönderim kabul edilir", Buffer.byteLength(JSON.stringify({ items: Array(8).fill(item(0, { body: LONG_BODY })) })) > 64 * 1024 && Array.isArray(fill.data?.created), JSON.stringify(fill).slice(0, 200));
const today = (await writer("news/ping", key)).data.today;
check("günlük sayaç", fill.data.created.length === 7 && fill.data.skipped.length === 1 && /günlük sınır/i.test(fill.data.skipped[0].reason) && today === 12, `${JSON.stringify(fill.data)} today=${today}`);
const over = await writer("news/ingest", key, { items: [item(300)] });
check("12'den sonrası reddedilir", over.data.created.length === 0 && /günlük sınır/i.test(over.data.skipped[0]?.reason ?? ""), JSON.stringify(over.data));

/* ------------------------------- New key -------------------------------- */

const renewed = await ali.call("admin/news-key", { body: {} });
check("yeni anahtar eskisinden farklı", renewed.status === 200 && renewed.data.key !== key);
check("eski anahtar artık çalışmaz", (await writer("news/ping", key)).status === 401);
check("yeni anahtar çalışır", (await writer("news/ping", renewed.data.key)).status === 200);

console.log(failures === 0 ? "\nTüm haber kontrolleri geçti." : `\n${failures} kontrol başarısız.`);
process.exit(failures === 0 ? 0 : 1);
