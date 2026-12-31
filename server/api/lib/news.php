<?php
declare(strict_types=1);

/*
 * KurozenNews. A scheduled writer sends PC hardware news with a key (news/ingest); the panel makes the key, hides and
 * deletes news. Only the key's sha256 is stored. News are records of kind 'news'; the body is the blog's Markdown
 * subset, drawn by the site, never rendered as HTML here.
 */

const NEWS_TAGS = ['ekran-karti', 'islemci', 'anakart', 'ram', 'depolama', 'guc-kaynagi', 'monitor', 'dizustu', 'cevre-birimi', 'konsol', 'yazilim', 'genel'];
const NEWS_STATUSES = ['yayinda', 'gizli'];
const NEWS_DAILY_LIMIT = 12;
const NEWS_BATCH_MAX = 8;
const NEWS_RESERVED_SLUGS = ['yazi'];
/** A news cover image comes only from the maker's own site: one of these domains or a subdomain of one. */
const NEWS_IMAGE_DOMAINS = [
    'nvidia.com', 'amd.com', 'intel.com', 'samsung.com', 'asus.com', 'msi.com', 'gigabyte.com', 'asrock.com', 'corsair.com',
    'kingston.com', 'crucial.com', 'micron.com', 'westerndigital.com', 'sandisk.com', 'seagate.com', 'lg.com', 'dell.com',
    'hp.com', 'lenovo.com', 'acer.com', 'razer.com', 'logitech.com', 'logitechg.com', 'steelseries.com', 'hyperx.com',
    'nzxt.com', 'lian-li.com', 'bequiet.com', 'arctic.de', 'coolermaster.com', 'thermaltake.com', 'sapphiretech.com',
    'xfxforce.com', 'zotac.com', 'pny.com', 'sony.com', 'playstation.com', 'xbox.com', 'microsoft.com', 'nintendo.com',
    'apple.com', 'qualcomm.com', 'mediatek.com', 'benq.com', 'aoc.com', 'viewsonic.com',
];
/** Narrower than this would look blurred across a news card; logos and icons are turned away. */
const NEWS_IMAGE_MIN_WIDTH = 600;

/** One item of a batch that is left out; the reason goes back to the writer. */
final class NewsSkip extends Exception
{
}

/* -------------------------------- Helpers -------------------------------- */

/** ISO time with real milliseconds, so news sent in one batch keep their order. */
function news_now(): string
{
    $now = microtime(true);
    return gmdate('Y-m-d\TH:i:s', (int) $now) . sprintf('.%03dZ', (int) (($now - floor($now)) * 1000));
}

/** A web address from a title: Turkish letters to ASCII, words joined by dashes, cut at a word. */
function news_slugify(string $title): string
{
    $ascii = strtr($title, ['Ç' => 'c', 'ç' => 'c', 'Ğ' => 'g', 'ğ' => 'g', 'İ' => 'i', 'I' => 'i', 'ı' => 'i', 'Ö' => 'o', 'ö' => 'o', 'Ş' => 's', 'ş' => 's', 'Ü' => 'u', 'ü' => 'u', 'Â' => 'a', 'â' => 'a', 'Î' => 'i', 'î' => 'i', 'Û' => 'u', 'û' => 'u']);
    $slug = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($ascii)) ?? '', '-');
    if (strlen($slug) > 72) {
        $slug = substr($slug, 0, 72);
        $cut = strrpos($slug, '-');
        $slug = $cut !== false && $cut > 20 ? substr($slug, 0, $cut) : $slug;
    }
    return $slug === '' || in_array($slug, NEWS_RESERVED_SLUGS, true) ? 'haber' : $slug;
}

/** The same article whatever its tracking parameters, case of host, "www." or trailing slash. */
function news_source_key(string $url): string
{
    $parts = parse_url($url);
    $host = preg_replace('/^www\./', '', strtolower((string) ($parts['host'] ?? ''))) ?? '';
    $path = rtrim((string) ($parts['path'] ?? ''), '/');
    parse_str((string) ($parts['query'] ?? ''), $query);
    $query = array_filter($query, static fn ($name): bool => !preg_match('/^(utm_|fbclid$|gclid$|ref$)/i', (string) $name), ARRAY_FILTER_USE_KEY);
    ksort($query);
    return $host . $path . ($query === [] ? '' : '?' . http_build_query($query));
}

function news_title_key(string $title): string
{
    return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', mb_strtolower($title)) ?? '');
}

/** A text field of a news item, trimmed, within its limits. */
function news_text(array $in, string $key, int $min, int $max, string $label): string
{
    $value = $in[$key] ?? null;
    if (!is_string($value)) {
        throw new NewsSkip("$label eksik.");
    }
    $value = trim(str_replace("\r", '', $value));
    $length = mb_strlen($value);
    if ($length < $min || $length > $max) {
        throw new NewsSkip("$label {$min}–{$max} karakter olmalı ($length).");
    }
    return $value;
}

/** Checks one item of a batch and returns the fields that are stored, or throws NewsSkip with the reason. */
function news_clean(mixed $in): array
{
    if (!is_array($in)) {
        throw new NewsSkip('Haber biçimi geçersiz.');
    }
    $title = news_text($in, 'title', 10, 140, 'Başlık');
    $summary = news_text($in, 'summary', 40, 300, 'Özet');
    $body = news_text($in, 'body', 150, 8000, 'Metin');
    $meaning = news_text($in, 'meaning', 40, 1200, '"Bu ne demek?"');
    if (preg_match('/!\[[^\]]*\]\(/', $body)) {
        throw new NewsSkip('Haberde görsel kullanılmaz.');
    }
    if (preg_match('/\]\((?!https:\/\/)[^)]*\)/', $body)) {
        throw new NewsSkip('Metindeki bağlantılar https ile başlamalı.');
    }

    $tags = $in['tags'] ?? null;
    if (!is_array($tags) || $tags === [] || count($tags) > 3) {
        throw new NewsSkip('1–3 etiket gerekli.');
    }
    foreach ($tags as $tag) {
        if (!is_string($tag) || !in_array($tag, NEWS_TAGS, true)) {
            throw new NewsSkip('Etiket geçersiz: ' . (is_string($tag) ? mb_substr($tag, 0, 30) : '?'));
        }
    }

    $brands = $in['brands'] ?? [];
    if (!is_array($brands) || count($brands) > 4) {
        throw new NewsSkip('En çok 4 marka yazılabilir.');
    }
    foreach ($brands as $brand) {
        if (!is_string($brand) || !preg_match('/^[\p{L}\p{N}][\p{L}\p{N} .&+\-]{0,29}$/u', $brand)) {
            throw new NewsSkip('Marka adı geçersiz.');
        }
    }

    $sources = $in['sources'] ?? null;
    if (!is_array($sources) || $sources === [] || count($sources) > 4) {
        throw new NewsSkip('1–4 kaynak gerekli.');
    }
    $cleanSources = [];
    foreach ($sources as $source) {
        $name = is_array($source) && is_string($source['name'] ?? null) ? trim($source['name']) : '';
        $url = is_array($source) && is_string($source['url'] ?? null) ? trim($source['url']) : '';
        if ($name === '' || mb_strlen($name) > 60) {
            throw new NewsSkip('Kaynak adı 1–60 karakter olmalı.');
        }
        if (!str_starts_with($url, 'https://') || strlen($url) > 500 || filter_var($url, FILTER_VALIDATE_URL) === false || (string) parse_url($url, PHP_URL_HOST) === '') {
            throw new NewsSkip('Kaynak bağlantısı https ile başlayan geçerli bir adres olmalı.');
        }
        $cleanSources[] = ['name' => $name, 'url' => $url];
    }

    if (preg_match('/rule\s+the\s+dark/i', "$title $summary $body $meaning")) {
        throw new NewsSkip('Slogan haberlerde kullanılmaz.');
    }
    return [
        'title' => $title,
        'summary' => $summary,
        'body' => $body,
        'meaning' => $meaning,
        'tags' => array_values(array_unique($tags)),
        'brands' => array_values(array_unique($brands)),
        'sources' => $cleanSources,
    ];
}

function news_save_setting(string $name, string $value): void
{
    db()->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)')->execute([$name, $value]);
}

/** Unix times of the news added in the last 24 hours (kept apart from the news, so deleting one gives nothing back). */
function news_recent_times(): array
{
    $times = json_decode(setting('news_ingest_times') ?? '[]', true);
    $since = time() - 86400;
    return array_values(array_filter(is_array($times) ? $times : [], static fn ($t): bool => is_int($t) && $t > $since));
}

/** The writer's key from the X-News-Key header; refused unless it matches the one made in the panel. */
function news_require_key(): void
{
    $given = $_SERVER['HTTP_X_NEWS_KEY'] ?? '';
    $hash = setting('news_key_hash');
    if (!is_string($given) || $given === '' || $hash === null || !hash_equals($hash, hash('sha256', $given))) {
        rate_limit('news-key', 20, 3600);
        throw new HttpError(401, 'Haber anahtarı geçersiz.');
    }
}

function news_by_slug(string $slug): ?array
{
    if (!preg_match('/^[a-z0-9-]{1,80}$/', $slug)) {
        return null;
    }
    $stmt = db()->prepare("SELECT * FROM records WHERE kind = 'news' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.slug')) = ? LIMIT 1");
    $stmt->execute([$slug]);
    $row = $stmt->fetch();
    return $row ? decode_record($row) : null;
}

function news_slug_free(string $slug): string
{
    for ($n = 1; ; $n++) {
        $candidate = $n === 1 ? $slug : "$slug-$n";
        if (news_by_slug($candidate) === null) {
            return $candidate;
        }
    }
}

/** What a visitor sees of a news item; $full adds the text. */
function news_view(array $news, bool $full = false, bool $panel = false): array
{
    $keys = ['id', 'slug', 'title', 'summary', 'tags', 'brands', 'sources', 'publishedAt'];
    if ($full) {
        array_push($keys, 'body', 'meaning');
    }
    $view = [];
    foreach ($keys as $key) {
        $view[$key] = $news[$key] ?? null;
    }
    // The image's source address stays in the panel; visitors see the maker's name under it.
    $image = is_array($news['image'] ?? null) ? $news['image'] : null;
    $view['image'] = $image === null ? null : array_intersect_key($image, array_flip($panel ? ['id', 'credit', 'source', 'width', 'height'] : ['id', 'credit', 'width', 'height']));
    return $view;
}

/** Is this the address of a page or file on one of the makers' own sites (https, no login part, no odd port)? */
function news_image_source_ok(string $url): bool
{
    if ($url === '' || strlen($url) > 500 || preg_match('/[\s\\\\\x00-\x1f\x7f]/', $url)) {
        return false;
    }
    $parts = parse_url($url);
    if (!is_array($parts) || strtolower($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || isset($parts['pass'])) {
        return false;
    }
    if (isset($parts['port']) && (int) $parts['port'] !== 443) {
        return false;
    }
    $host = rtrim(strtolower((string) ($parts['host'] ?? '')), '.');
    foreach (NEWS_IMAGE_DOMAINS as $domain) {
        if ($host === $domain || str_ends_with($host, '.' . $domain)) {
            return true;
        }
    }
    return false;
}

/* --------------------------------- Writer -------------------------------- */

/** POST news/ping (X-News-Key): checks the key, writes nothing. */
function news_ping(): array
{
    news_require_key();
    return ['ok' => true, 'today' => count(news_recent_times()), 'limit' => NEWS_DAILY_LIMIT];
}

/** POST news/ingest {items} (X-News-Key): adds each sound, new item; the rest come back with a reason. */
function news_ingest(): array
{
    news_require_key();
    // A full batch (8 news at their longest, Turkish letters are 2 bytes) is past the API's usual 64 KB.
    input_limit(256 * 1024);
    $items = input()['items'] ?? null;
    if (!is_array($items) || !array_is_list($items)) {
        throw new HttpError(400, 'Geçersiz istek.');
    }
    if ($items === [] || count($items) > NEWS_BATCH_MAX) {
        throw new HttpError(422, 'Bir seferde 1–' . NEWS_BATCH_MAX . ' haber gönderilebilir.');
    }
    $pdo = db();
    // One batch at a time: the daily limit and the duplicate checks hold even if two calls arrive together.
    $pdo->query("SELECT GET_LOCK('kurozen_news_ingest', 15)");
    try {
        $created = [];
        $skipped = [];
        $times = news_recent_times();
        foreach ($items as $in) {
            $label = is_array($in) && is_string($in['title'] ?? null) ? mb_substr(trim($in['title']), 0, 140) : '';
            try {
                $news = news_clean($in);
                $sourceKeys = array_values(array_unique(array_map(static fn (array $s): string => news_source_key($s['url']), $news['sources'])));
                foreach ($sourceKeys as $sourceKey) {
                    $stmt = $pdo->prepare("SELECT 1 FROM records WHERE kind = 'news' AND JSON_CONTAINS(JSON_EXTRACT(data, '$.sourceKeys'), JSON_QUOTE(?)) LIMIT 1");
                    $stmt->execute([$sourceKey]);
                    if ($stmt->fetchColumn() !== false) {
                        throw new NewsSkip('Bu haber zaten var (aynı kaynak).');
                    }
                }
                $titleKey = news_title_key($news['title']);
                $stmt = $pdo->prepare("SELECT 1 FROM records WHERE kind = 'news' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.titleKey')) = ? LIMIT 1");
                $stmt->execute([$titleKey]);
                if ($stmt->fetchColumn() !== false) {
                    throw new NewsSkip('Bu haber zaten var (aynı başlık).');
                }
                if (count($times) >= NEWS_DAILY_LIMIT) {
                    throw new NewsSkip('Günlük sınır doldu (24 saatte ' . NEWS_DAILY_LIMIT . ' haber).');
                }
                $now = news_now();
                $id = random_id('news');
                $slug = news_slug_free(news_slugify($news['title']));
                write_record('news', $id, $news + [
                    'id' => $id,
                    'slug' => $slug,
                    'status' => 'yayinda',
                    'sourceKeys' => $sourceKeys,
                    'titleKey' => $titleKey,
                    'createdAt' => $now,
                    'updatedAt' => $now,
                    'publishedAt' => $now,
                ], null);
                $times[] = time();
                news_save_setting('news_ingest_times', json_encode($times));
                $created[] = ['slug' => $slug, 'title' => $news['title']];
            } catch (NewsSkip $skip) {
                $skipped[] = ['title' => $label, 'reason' => $skip->getMessage()];
            }
        }
        news_save_setting('news_last_ingest', json_encode(['at' => news_now(), 'created' => count($created), 'skipped' => count($skipped)]));
        audit('news-ingest', 'news', count($created) . ' haber eklendi, ' . count($skipped) . ' atlandı');
    } finally {
        $pdo->query("SELECT RELEASE_LOCK('kurozen_news_ingest')");
    }
    return ['created' => $created, 'skipped' => $skipped];
}

/* --------------------------------- Public -------------------------------- */

/** GET news/list: published news, newest first, without their text. */
function news_list(): array
{
    $rows = db()->query("SELECT data FROM records WHERE kind = 'news' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'yayinda'
        ORDER BY JSON_UNQUOTE(JSON_EXTRACT(data, '$.publishedAt')) DESC LIMIT 200")->fetchAll();
    $counts = engage_counts('news');
    return ['news' => array_map(static function (array $row) use ($counts): array {
        $news = json_decode((string) $row['data'], true) ?: [];
        $id = (string) ($news['id'] ?? '');
        return news_view($news) + ['likes' => $counts[$id]['likes'] ?? 0, 'comments' => $counts[$id]['comments'] ?? 0];
    }, $rows)];
}

/** GET news/post&slug=: one published news item with its text. */
function news_post(): array
{
    $slug = is_string($_GET['slug'] ?? null) ? $_GET['slug'] : '';
    $news = news_by_slug($slug);
    if ($news === null || ($news['status'] ?? '') !== 'yayinda') {
        throw new HttpError(404, 'Haber bulunamadı.');
    }
    $customer = current_customer();
    $customerId = $customer === null ? null : (int) $customer['id'];
    $id = (string) $news['id'];
    return [
        'news' => news_view($news, true),
        'likes' => engage_counts('news', $id)[$id]['likes'] ?? 0,
        'mine' => engage_mine('news', $id, $customerId),
        'comments' => engage_comments_for('news', $id, $customerId),
    ];
}

/**
 * POST news/image?slug=&credit=&source= with the image itself as the body (JPG, PNG or WebP) and the news key: the
 * maker's official image for a published item. It replaces the item's previous image; `source` must be on a maker's site.
 */
function news_image(): array
{
    news_require_key();
    $credit = is_string($_GET['credit'] ?? null) ? trim($_GET['credit']) : '';
    $source = is_string($_GET['source'] ?? null) ? trim($_GET['source']) : '';
    if (!preg_match('/^[\p{L}\p{N}][\p{L}\p{N} .&+\-]{0,39}$/u', $credit)) {
        throw new HttpError(422, 'Görselin sahibi (credit) 1–40 karakterlik bir marka adı olmalı.');
    }
    if (!news_image_source_ok($source)) {
        throw new HttpError(422, 'Görsel kaynağı, üreticinin kendi sitesinde bir https adresi olmalı.');
    }
    $found = news_by_slug(is_string($_GET['slug'] ?? null) ? $_GET['slug'] : '');
    if ($found === null || ($found['status'] ?? '') !== 'yayinda') {
        throw new HttpError(404, 'Haber bulunamadı.');
    }
    rate_limit('news-image', 40, 3600);
    $bytes = file_get_contents('php://input', false, null, 0, MAX_PHOTO_BYTES + 1) ?: '';
    if ($bytes === '' || strlen($bytes) > MAX_PHOTO_BYTES) {
        throw new HttpError(413, 'Görsel çok büyük ya da boş.');
    }
    $info = @getimagesizefromstring($bytes);
    if ($info === false || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true)) {
        throw new HttpError(422, 'Yalnızca JPG, PNG veya WebP görsel gönderilebilir.');
    }
    if ($info[0] > PHOTO_MAX_INPUT_EDGE || $info[1] > PHOTO_MAX_INPUT_EDGE || $info[0] * $info[1] > PHOTO_MAX_INPUT_PIXELS) {
        throw new HttpError(422, 'Görselin çözünürlüğü çok yüksek.');
    }
    if ($info[0] < NEWS_IMAGE_MIN_WIDTH) {
        throw new HttpError(422, 'Görsel en az ' . NEWS_IMAGE_MIN_WIDTH . ' piksel genişliğinde olmalı.');
    }
    [$bytes, $mime, $width, $height] = normalize_image($bytes, $info);
    $id = (string) $found['id'];
    $owner = 'news:' . $id;
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $row = fetch_record('news', $id, true) ?? throw new HttpError(404, 'Haber bulunamadı.');
        $news = decode_record($row);
        $photoId = random_id('ph');
        $pdo->prepare('INSERT INTO photos (id, mime, bytes, width, height, is_public, owner, uploader_hash, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)')
            ->execute([$photoId, $mime, $bytes, $width, $height, $owner, hash('sha256', random_key()), now_utc()]);
        $pdo->prepare('DELETE FROM photos WHERE owner = ? AND id <> ?')->execute([$owner, $photoId]);
        $news['image'] = ['id' => $photoId, 'credit' => $credit, 'source' => $source, 'width' => $width, 'height' => $height];
        $news['updatedAt'] = news_now();
        write_record('news', $id, $news, $row);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['image' => $news['image']];
}

/** A published news item by id; hidden and deleted ones answer 404. */
function news_published_by_id(mixed $id): array
{
    $row = fetch_record('news', record_id($id)) ?? throw new HttpError(404, 'Haber bulunamadı.');
    $news = decode_record($row);
    if (($news['status'] ?? '') !== 'yayinda') {
        throw new HttpError(404, 'Haber bulunamadı.');
    }
    return $news;
}

/** POST news/react {newsId, value}: like, dislike, or none to take the reaction back. */
function news_react(): array
{
    $customer = current_customer() ?? throw new HttpError(401, 'Tepki vermek için giriş yapmalısın.');
    $in = input();
    $value = engage_value_input($in);
    $news = news_published_by_id($in['newsId'] ?? null);
    rate_limit('news-react', 60, 3600);
    return engage_react('news', (string) $news['id'], (int) $customer['id'], $value);
}

/** POST news/comment {newsId, text}: a comment from a signed-in account, shown once the admin approves it. */
function news_comment(): array
{
    $customer = current_customer() ?? throw new HttpError(401, 'Yorum yazmak için giriş yapmalısın.');
    $in = input();
    $news = news_published_by_id($in['newsId'] ?? null);
    $text = engage_comment_text($in);
    return ['comment' => engage_comment('news', $news, $customer, $text)];
}

/* --------------------------------- Panel --------------------------------- */

/** GET admin/news: every news item, whether a key is set (never the key), and the last batch. */
function admin_news(): array
{
    require_user();
    $rows = db()->query("SELECT data FROM records WHERE kind = 'news' ORDER BY JSON_UNQUOTE(JSON_EXTRACT(data, '$.publishedAt')) DESC LIMIT 300")->fetchAll();
    $last = json_decode(setting('news_last_ingest') ?? 'null', true);
    $counts = engage_counts('news');
    return [
        'news' => array_map(static function (array $row) use ($counts): array {
            $news = json_decode((string) $row['data'], true) ?: [];
            $id = (string) ($news['id'] ?? '');
            return news_view($news, true, true) + [
                'status' => $news['status'] ?? 'yayinda',
                'likes' => $counts[$id]['likes'] ?? 0,
                'dislikes' => $counts[$id]['dislikes'] ?? 0,
                'comments' => $counts[$id]['comments'] ?? 0,
            ];
        }, $rows),
        'key' => ['set' => setting('news_key_hash') !== null, 'createdAt' => setting('news_key_created')],
        'lastIngest' => is_array($last) ? $last : null,
    ];
}

/** POST admin/news-status {id, status}: hides a news item or publishes it again. */
function admin_news_status(): array
{
    $user = require_user();
    $in = input();
    $status = $in['status'] ?? null;
    if (!in_array($status, NEWS_STATUSES, true)) {
        throw new HttpError(422, 'Geçersiz durum.');
    }
    $id = record_id($in['id'] ?? null);
    $row = fetch_record('news', $id) ?? throw new HttpError(404, 'Haber bulunamadı.');
    $news = decode_record($row);
    $news['status'] = $status;
    $news['updatedAt'] = news_now();
    write_record('news', $id, $news, $row);
    audit($status === 'gizli' ? 'news-hide' : 'news-publish', 'news:' . $id, (string) ($news['title'] ?? ''), $user);
    return ['ok' => true];
}

/** POST admin/news-delete {id}. */
/** POST admin/news-image-remove {id}: the item goes back to its drawn cover; the photo is deleted. */
function admin_news_image_remove(): array
{
    $user = require_user();
    $id = record_id(input()['id'] ?? null);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $row = fetch_record('news', $id, true) ?? throw new HttpError(404, 'Haber bulunamadı.');
        $news = decode_record($row);
        unset($news['image']);
        $news['updatedAt'] = news_now();
        write_record('news', $id, $news, $row);
        $pdo->prepare('DELETE FROM photos WHERE owner = ?')->execute(['news:' . $id]);
        audit('news-image-remove', 'news:' . $id, (string) ($news['title'] ?? ''), $user);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['ok' => true];
}

function admin_news_delete(): array
{
    $user = require_user();
    $id = record_id(input()['id'] ?? null);
    $row = fetch_record('news', $id) ?? throw new HttpError(404, 'Haber bulunamadı.');
    db()->prepare("DELETE FROM records WHERE kind = 'news' AND id = ?")->execute([$id]);
    db()->prepare('DELETE FROM photos WHERE owner = ?')->execute(['news:' . $id]);
    engage_delete_target('news', $id);
    audit('news-delete', 'news:' . $id, (string) (decode_record($row)['title'] ?? ''), $user);
    return ['ok' => true];
}

/** POST admin/news-key: a new writer key, shown once; the old one stops working. */
function admin_news_key(): array
{
    $user = require_user();
    $key = bin2hex(random_bytes(32));
    news_save_setting('news_key_hash', hash('sha256', $key));
    news_save_setting('news_key_created', news_now());
    audit('news-key', 'news', 'Yeni haber anahtarı oluşturuldu', $user);
    return ['key' => $key];
}
