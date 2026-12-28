<?php
declare(strict_types=1);

/*
 * Blog. Posts are written in the panel (kind 'post'); signed-in accounts like them ('post-like', one per account)
 * and comment on them ('post-comment', published once the admin approves). Drafts never leave the panel.
 * The body is a small Markdown subset; the site draws it, nothing here renders HTML from it.
 */

const BLOG_CATEGORIES = ['rehber', 'donanim', 'kurozen', 'haber'];
const BLOG_COMMENT_STATUSES = ['bekliyor', 'yayinda', 'gizli'];
const BLOG_RESERVED_SLUGS = ['yazi'];

function blog_slug(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $value) || strlen($value) > 80) {
        throw new HttpError(422, 'Adres (slug) yalnızca küçük harf, rakam ve tire içerebilir, en fazla 80 karakter.');
    }
    if (in_array($value, BLOG_RESERVED_SLUGS, true)) {
        throw new HttpError(422, 'Bu adres ayrılmış, başka bir adres seç.');
    }
    return $value;
}

/** The words of a post without its markup (descriptions, structured data, reading time). */
function blog_plain(string $body): string
{
    $text = preg_replace('/^!\[[^\]]*\]\([^)]*\)\s*$/m', '', $body) ?? '';
    $text = preg_replace('/\[([^\]]+)\]\([^)]*\)/', '$1', $text) ?? '';
    $text = preg_replace('/^\s*(#{2,3}|[-*]|\d+[.)]|>)\s+/m', '', $text) ?? '';
    $text = preg_replace('/^\s*(-{3,}|\*{3,})\s*$/m', '', $text) ?? '';
    $text = str_replace(['**', '*'], '', $text);
    return trim(preg_replace('/\s+/u', ' ', $text) ?? '');
}

function blog_read_minutes(string $body): int
{
    $words = count(preg_split('/\s+/u', blog_plain($body), -1, PREG_SPLIT_NO_EMPTY) ?: []);
    return max(1, (int) ceil($words / 200));
}

/** Uploaded photos a post shows: its cover and every ![..](photo:ID) in the body. */
function blog_photo_ids(array $post): array
{
    $ids = [];
    if (is_array($post['cover'] ?? null) && is_string($post['cover']['id'] ?? null)) {
        $ids[] = $post['cover']['id'];
    }
    preg_match_all('/!\[[^\]]*\]\(photo:([A-Za-z0-9_-]{1,64})\)/', (string) ($post['body'] ?? ''), $matches);
    return array_values(array_unique([...$ids, ...$matches[1]]));
}

function blog_sync_photos(string $postId, array $post): void
{
    $owner = 'post:' . $postId;
    $ids = blog_photo_ids($post);
    if ($ids) {
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        db()->prepare("UPDATE photos SET owner = ?, is_public = 1 WHERE id IN ($placeholders) AND owner IS NULL")
            ->execute([$owner, ...$ids]);
    }
    release_photos($owner, $ids);
}

/** Likes and published comments per post id. */
function blog_counts(): array
{
    $counts = [];
    $rows = db()->query("SELECT kind, JSON_UNQUOTE(JSON_EXTRACT(data, '$.postId')) AS post, COUNT(*) AS n FROM records
        WHERE kind = 'post-like' OR (kind = 'post-comment' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'yayinda')
        GROUP BY kind, post")->fetchAll();
    foreach ($rows as $row) {
        $counts[(string) $row['post']][$row['kind'] === 'post-like' ? 'likes' : 'comments'] = (int) $row['n'];
    }
    return $counts;
}

function blog_all_posts(): array
{
    $rows = db()->query("SELECT * FROM records WHERE kind = 'post' ORDER BY updated_at DESC")->fetchAll();
    return array_map(static fn (array $row): array => decode_record($row) + ['version' => (int) $row['version']], $rows);
}

function blog_published_by_slug(string $slug): ?array
{
    $stmt = db()->prepare("SELECT * FROM records WHERE kind = 'post' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.slug')) = ? LIMIT 1");
    $stmt->execute([$slug]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $post = decode_record($row);
    return ($post['status'] ?? '') === 'yayinda' ? $post : null;
}

function blog_published_by_id(mixed $id): array
{
    $row = fetch_record('post', record_id($id)) ?? throw new HttpError(404, 'Yazı bulunamadı.');
    $post = decode_record($row);
    if (($post['status'] ?? '') !== 'yayinda') {
        throw new HttpError(404, 'Yazı bulunamadı.');
    }
    return $post;
}

function blog_summary(array $post, array $counts): array
{
    $id = (string) $post['id'];
    return [
        'id' => $id,
        'slug' => (string) $post['slug'],
        'title' => (string) $post['title'],
        'excerpt' => (string) ($post['excerpt'] ?? ''),
        'category' => (string) $post['category'],
        'cover' => $post['cover'] ?? null,
        'createdAt' => (string) ($post['createdAt'] ?? ''),
        'updatedAt' => (string) ($post['updatedAt'] ?? ''),
        'publishedAt' => $post['publishedAt'] ?? null,
        'readMinutes' => blog_read_minutes((string) ($post['body'] ?? '')),
        'likes' => $counts[$id]['likes'] ?? 0,
        'comments' => $counts[$id]['comments'] ?? 0,
    ];
}

function blog_comment_view(array $comment, ?int $customerId): array
{
    $view = array_intersect_key($comment, array_flip(['id', 'postId', 'name', 'text', 'status', 'createdAt']));
    if ($customerId !== null && ($comment['customerId'] ?? null) === $customerId) {
        $view['mine'] = true;
    }
    return $view;
}

/* --------------------------------- Public --------------------------------- */

/** GET blog/list: published posts, newest first, without their bodies. */
function blog_list(): array
{
    $counts = blog_counts();
    $posts = array_values(array_filter(blog_all_posts(), static fn (array $post): bool => ($post['status'] ?? '') === 'yayinda'));
    usort($posts, static fn (array $a, array $b): int => strcmp((string) ($b['publishedAt'] ?? ''), (string) ($a['publishedAt'] ?? '')));
    return ['posts' => array_map(static fn (array $post): array => blog_summary($post, $counts), $posts)];
}

/** GET blog/post&slug=: one published post, its likes, and its published comments (plus the visitor's own). */
function blog_post(): array
{
    $slug = is_string($_GET['slug'] ?? null) ? $_GET['slug'] : '';
    $post = preg_match('/^[a-z0-9-]{1,80}$/', $slug) ? blog_published_by_slug($slug) : null;
    if ($post === null) {
        throw new HttpError(404, 'Yazı bulunamadı.');
    }
    $customer = current_customer();
    $customerId = $customer === null ? null : (int) $customer['id'];
    $counts = blog_counts();
    $liked = $customerId !== null && fetch_record('post-like', 'pl-' . $post['id'] . '-' . $customerId) !== null;
    $stmt = db()->prepare("SELECT data FROM records WHERE kind = 'post-comment' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.postId')) = ? ORDER BY created_at ASC");
    $stmt->execute([$post['id']]);
    $comments = [];
    foreach ($stmt->fetchAll() as $row) {
        $comment = json_decode((string) $row['data'], true) ?: [];
        $own = $customerId !== null && ($comment['customerId'] ?? null) === $customerId;
        if (($comment['status'] ?? '') === 'yayinda' || ($own && ($comment['status'] ?? '') === 'bekliyor')) {
            $comments[] = blog_comment_view($comment, $customerId);
        }
    }
    unset($post['version']);
    return [
        'post' => $post + ['readMinutes' => blog_read_minutes((string) $post['body'])],
        'likes' => $counts[$post['id']]['likes'] ?? 0,
        'liked' => $liked,
        'comments' => $comments,
    ];
}

/** POST blog/like {postId}: likes the post, or takes the like back. */
function blog_like(): array
{
    $customer = current_customer() ?? throw new HttpError(401, 'Beğenmek için giriş yapmalısın.');
    $post = blog_published_by_id(input()['postId'] ?? null);
    rate_limit('blog-like', 60, 3600);
    $id = 'pl-' . $post['id'] . '-' . (int) $customer['id'];
    $existing = fetch_record('post-like', $id);
    if ($existing !== null) {
        db()->prepare("DELETE FROM records WHERE kind = 'post-like' AND id = ?")->execute([$id]);
    } else {
        write_record('post-like', $id, ['postId' => $post['id'], 'createdAt' => iso_now()], null, 'c:' . (int) $customer['id']);
    }
    return ['liked' => $existing === null, 'likes' => blog_counts()[$post['id']]['likes'] ?? 0];
}

/** POST blog/comment {postId, text}: a comment from a signed-in account, shown once the admin approves it. */
function blog_comment(): array
{
    $customer = current_customer() ?? throw new HttpError(401, 'Yorum yazmak için giriş yapmalısın.');
    $in = input();
    $post = blog_published_by_id($in['postId'] ?? null);
    $text = text_field($in, 'text', 1000, true, 'Yorum');
    if (mb_strlen($text) < 3) {
        throw new HttpError(422, 'Yorumun en az 3 karakter olmalı.');
    }
    rate_limit('blog-comment', 5, 3600);
    $comment = [
        'id' => random_id('pc'),
        'postId' => (string) $post['id'],
        'customerId' => (int) $customer['id'],
        'name' => short_name((string) $customer['name']),
        'text' => $text,
        'status' => 'bekliyor',
        'createdAt' => iso_now(),
    ];
    write_record('post-comment', $comment['id'], $comment, null, 'c:' . (int) $customer['id']);
    notify_event('admin-blog-comment', 'post:' . $post['id'], [], [
        'title' => (string) $post['title'],
        'link' => panel_url('/yonetim/blog/?sekme=yorumlar'),
    ]);
    return ['comment' => blog_comment_view($comment, (int) $customer['id'])];
}

/* ---------------------------------- Panel --------------------------------- */

/** GET admin/posts: every post with its body, version and counts; adds the ready-made drafts on first use. */
function admin_posts(): array
{
    require_user();
    blog_seed_drafts();
    $counts = blog_counts();
    $pending = db()->query("SELECT COUNT(*) FROM records WHERE kind = 'post-comment' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'bekliyor'")->fetchColumn();
    return [
        'posts' => array_map(static fn (array $post): array => $post + [
            'readMinutes' => blog_read_minutes((string) ($post['body'] ?? '')),
            'likes' => $counts[$post['id']]['likes'] ?? 0,
            'comments' => $counts[$post['id']]['comments'] ?? 0,
        ], blog_all_posts()),
        'pendingComments' => (int) $pending,
    ];
}

/** POST admin/post {post}: creates (no id) or updates (id + base version) a post. */
function admin_post_save(): array
{
    $user = require_user();
    $in = input()['post'] ?? null;
    if (!is_array($in)) {
        throw new HttpError(400, 'Geçersiz yazı.');
    }
    $title = text_field($in, 'title', 120, true, 'Başlık');
    $slug = blog_slug($in['slug'] ?? null);
    $excerpt = text_field($in, 'excerpt', 300, false, 'Özet');
    $body = text_field($in, 'body', 60000, true, 'Yazı');
    $category = is_string($in['category'] ?? null) ? $in['category'] : '';
    if (!in_array($category, BLOG_CATEGORIES, true)) {
        throw new HttpError(422, 'Geçersiz kategori.');
    }
    $status = ($in['status'] ?? '') === 'yayinda' ? 'yayinda' : 'taslak';
    $cover = null;
    if (is_array($in['cover'] ?? null) && ($in['cover']['kind'] ?? '') === 'server') {
        $cover = ['kind' => 'server', 'id' => record_id($in['cover']['id'] ?? null), 'alt' => mb_substr(trim((string) ($in['cover']['alt'] ?? '')), 0, 160)];
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = isset($in['id']) && $in['id'] !== '' ? record_id($in['id']) : null;
        $row = $id === null ? null : (fetch_record('post', $id, true) ?? throw new HttpError(404, 'Yazı bulunamadı.'));
        if ($row !== null && (int) ($in['base'] ?? -1) !== (int) $row['version']) {
            throw new HttpError(409, 'Yazı bu sırada başka bir yerde değişti. Sayfayı yenileyip tekrar dene.');
        }
        $clash = $pdo->prepare("SELECT id FROM records WHERE kind = 'post' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.slug')) = ? AND id <> ? LIMIT 1");
        $clash->execute([$slug, $id ?? '']);
        if ($clash->fetchColumn() !== false) {
            throw new HttpError(409, 'Bu adresle başka bir yazı var. Adresi (slug) değiştir.');
        }
        $before = $row === null ? null : decode_record($row);
        $id ??= random_id('post');
        $now = iso_now();
        $post = [
            'id' => $id,
            'slug' => $slug,
            'title' => $title,
            'excerpt' => $excerpt,
            'category' => $category,
            'cover' => $cover,
            'body' => $body,
            'status' => $status,
            'createdAt' => $before['createdAt'] ?? $now,
            'updatedAt' => $now,
            'publishedAt' => $status === 'yayinda' ? ($before['publishedAt'] ?? $now) : ($before['publishedAt'] ?? null),
            'author' => 'Kurozen Gear',
        ];
        // Subscribers hear about a post once, the first time it goes up; later edits and re-publishing send nothing.
        $announce = $status === 'yayinda' && !isset($before['newsletterAt']);
        if ($announce) {
            $post['newsletterAt'] = $now;
        } elseif (isset($before['newsletterAt'])) {
            $post['newsletterAt'] = $before['newsletterAt'];
        }
        $version = write_record('post', $id, $post, $row);
        blog_sync_photos($id, $post);
        audit('post-save', 'post:' . $id, $title . ' · ' . $status, $user);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if ($announce) {
        $announced = $post;
        queue_notification(static fn () => blog_newsletter_send($announced));
    }
    return ['post' => $post + ['version' => $version]];
}

/** POST admin/post-delete {id}: the post, its likes and comments, and the photos only it used. */
function admin_post_delete(): array
{
    $user = require_user();
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = record_id(input()['id'] ?? null);
        $row = fetch_record('post', $id, true) ?? throw new HttpError(404, 'Yazı bulunamadı.');
        $title = (string) (decode_record($row)['title'] ?? '');
        $pdo->prepare("DELETE FROM records WHERE kind IN ('post-like', 'post-comment') AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.postId')) = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM records WHERE kind = 'post' AND id = ?")->execute([$id]);
        release_photos('post:' . $id);
        audit('post-delete', 'post:' . $id, $title, $user);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['ok' => true];
}

/** GET admin/blog-comments: newest first, with the post's title. */
function admin_blog_comments(): array
{
    require_user();
    $titles = [];
    foreach (blog_all_posts() as $post) {
        $titles[$post['id']] = (string) $post['title'];
    }
    $rows = db()->query("SELECT data FROM records WHERE kind = 'post-comment' ORDER BY created_at DESC LIMIT 500")->fetchAll();
    $comments = array_map(static function (array $row) use ($titles): array {
        $comment = json_decode((string) $row['data'], true) ?: [];
        unset($comment['customerId']);
        return $comment + ['postTitle' => $titles[$comment['postId'] ?? ''] ?? ''];
    }, $rows);
    return ['comments' => $comments];
}

/** POST admin/blog-comment {id, status}: publish, hide or put back; the words never change. */
function admin_blog_comment(): array
{
    $user = require_user();
    $in = input();
    $status = is_string($in['status'] ?? null) ? $in['status'] : '';
    if (!in_array($status, BLOG_COMMENT_STATUSES, true)) {
        throw new HttpError(422, 'Geçersiz durum.');
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = record_id($in['id'] ?? null);
        $row = fetch_record('post-comment', $id, true) ?? throw new HttpError(404, 'Yorum bulunamadı.');
        $comment = decode_record($row);
        $comment['status'] = $status;
        // The writer hears once, the first time the comment goes up; hiding and showing it again sends nothing.
        $tell = $status === 'yayinda' && !isset($comment['notifiedAt']);
        if ($tell) {
            $comment['notifiedAt'] = iso_now();
        }
        write_record('post-comment', $id, $comment, $row);
        audit('blog-comment', 'post-comment:' . $id, $status, $user);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if ($tell) {
        $saved = $comment;
        queue_notification(static fn () => blog_comment_published_mail($saved));
    }
    unset($comment['customerId']);
    return ['comment' => $comment];
}

/* ------------------------------ Ready drafts ------------------------------ */

/** The first four guides came together before v0.34; "blog_seeded" marked them as added. */
const BLOG_FIRST_DRAFTS = 4;

/**
 * Adds the ready-made guides as drafts, each one once (by its address): a draft the owner deleted does not come back,
 * and guides added in a later version still arrive. The owner reads, edits and publishes them; none goes out by itself.
 */
function blog_seed_drafts(): void
{
    $drafts = blog_ready_drafts();
    $stored = setting('blog_seeded_slugs');
    $done = $stored === null ? null : json_decode($stored, true);
    if (!is_array($done)) {
        $done = setting('blog_seeded') !== null ? array_column(array_slice($drafts, 0, BLOG_FIRST_DRAFTS), 'slug') : [];
    }
    $todo = array_values(array_filter($drafts, static fn (array $draft): bool => !in_array($draft['slug'], $done, true)));
    if ($todo === [] && $stored !== null) {
        return;
    }
    // Noted before writing, so two panel tabs opening at once cannot add the same guide twice.
    $done = array_values(array_unique(array_merge($done, array_column($todo, 'slug'))));
    db()->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)')
        ->execute(['blog_seeded_slugs', json_encode($done)]);
    $taken = array_map(static fn (array $post): string => (string) ($post['slug'] ?? ''), blog_all_posts());
    $now = iso_now();
    foreach ($todo as $draft) {
        if (in_array($draft['slug'], $taken, true)) {
            continue; // The owner already has a post at this address.
        }
        $id = random_id('post');
        write_record('post', $id, $draft + [
            'id' => $id, 'cover' => null, 'status' => 'taslak', 'createdAt' => $now, 'updatedAt' => $now,
            'publishedAt' => null, 'author' => 'Kurozen Gear',
        ], null);
    }
}

function blog_ready_drafts(): array
{
    return [
        [
            'slug' => 'ikinci-el-ekran-karti-alirken-nelere-dikkat-edilmeli',
            'title' => 'İkinci El Ekran Kartı Alırken Nelere Dikkat Edilmeli?',
            'category' => 'rehber',
            'excerpt' => 'Sıcaklıktan fan sesine, faturadan stres testine: ikinci el ekran kartı alırken kontrol etmen gerekenler.',
            'body' => <<<MD
İkinci el ekran kartı, aynı bütçeyle bir üst segmente çıkmanın en kolay yolu. Ama kartın geçmişini bilmeden almak risklidir. Bu yazıda alırken neye bakman gerektiğini adım adım anlatıyoruz.

## Önce modeli ve sürümü netleştir

Aynı isimle satılan kartların farklı sürümleri olabilir. Örneğin bellek miktarı ya da bellek türü farklı olan sürümler aynı adla anılır. İlandaki modeli, bellek miktarını ve üreticinin (ASUS, MSI, Gigabyte gibi) kendi modelini kontrol et.

## Stres testi ve sıcaklık

Kartın yük altında nasıl davrandığını görmek en önemli kontroldür:

- Birkaç dakikalık stres testinde görüntüde bozulma (artifakt) olmamalı.
- Sıcaklık, kartın modeline göre makul aralıkta kalmalı; ani yükselmeler termal macun ya da ped ihtiyacına işaret edebilir.
- Fanlar düzgün dönmeli, tıkırtı ya da sürtünme sesi olmamalı.

## Fiziksel kontrol

- PCIe konnektöründe çizik, yanık izi ya da eğilme olmamalı.
- Soğutucu vidalarında oynanma izi varsa, kartın açılıp açılmadığını sor.
- Güç girişlerinde erime ya da renk değişimi olmamalı.

## Fatura ve garanti

Faturası olan ve üretici garantisi devam eden kartlar daha güvenlidir. Garanti süresinin seri numarası üzerinden sorgulanabildiğini unutma.

## Kurozen'de nasıl yapıyoruz?

Satışa çıkardığımız kartlar için kontrol raporu hazırlıyoruz: hangi testi yaptığımızı, ne ölçtüğümüzü ve sonucu ilanın üzerinde görebilirsin. [Ekran kartı ilanlarına göz at](/ilanlar/?kategori=ekran-karti).
MD,
        ],
        [
            'slug' => 'hazir-sistem-mi-parca-parca-toplamak-mi',
            'title' => 'Hazır Sistem mi, Parça Parça Toplamak mı?',
            'category' => 'rehber',
            'excerpt' => 'İkinci el hazır sistem almanın ve kendi sistemini parça parça toplamanın artıları ve eksileri.',
            'body' => <<<MD
Yeni bir bilgisayar planlarken ilk soru genelde şudur: Hazır bir sistem mi almalı, yoksa parçaları tek tek seçip mi toplamalı? İki yolun da artıları var.

## Hazır sistemin artıları

- **Uyum sorunu yok:** Parçalar birlikte çalışır halde gelir.
- **Zaman kazandırır:** Montaj, kablo düzeni ve kurulum yapılmıştır.
- **Toplu fiyat:** İkinci el piyasasında hazır sistemler bazen parçaların toplamından daha uygun olur.

## Parça parça toplamanın artıları

- **Tam kontrol:** Her parçayı ihtiyacına göre seçersin.
- **Kademeli yükseltme:** Bütçen elverdikçe parça ekleyebilirsin.
- **Öğrenme:** Sistemini tanırsın, ileride arıza ve yükseltme daha kolay olur.

## Dikkat edilmesi gerekenler

Parça parça toplarken en sık yapılan hatalar soket ve bellek uyumsuzluğu, yetersiz güç kaynağı ve kasaya sığmayan ekran kartıdır. Hazır sistem alırken de parçaların gerçekten ilanda yazan modeller olduğundan emin ol.

## Kararsızsan

Bütçeni ve ne için kullanacağını yaz, sana uygun bir sistem önerelim: [Bana sistem topla](/sistem-topla/).
MD,
        ],
        [
            'slug' => 'sistemini-satmadan-once-yapman-gerekenler',
            'title' => 'Sistemini Satmadan Önce Yapman Gerekenler',
            'category' => 'rehber',
            'excerpt' => 'Verilerini korumaktan doğru fotoğraf çekmeye: bilgisayarını satmadan önce yapman gereken hazırlıklar.',
            'body' => <<<MD
Bilgisayarını satmaya karar verdiysen birkaç hazırlık hem verilerini korur hem de daha iyi bir teklif almana yardım eder.

## 1. Verilerini yedekle

Fotoğraflar, belgeler, oyun kayıtları ve tarayıcı şifreleri... Satıştan önce hepsini harici bir diske ya da buluta yedekle.

## 2. Hesaplarından çıkış yap

Oyun platformları, e-posta, bulut depolama ve Microsoft hesabından çıkış yap. Bazı yazılımların lisansını cihazdan kaldırman gerekebilir.

## 3. Diski güvenli şekilde temizle

Dosyaları silmek yetmez. İşletim sisteminin "bilgisayarı sıfırla" seçeneğini sürücüyü temizleme ayarıyla kullan ya da diski güvenli silme aracıyla temizle.

## 4. Temizlik yap

Toz, fanların sesini ve sıcaklıkları artırır. Temiz bir sistem hem daha iyi görünür hem de testlerde daha iyi sonuç verir.

## 5. Bileşen bilgilerini topla

İşlemci, ekran kartı, RAM, depolama, anakart ve güç kaynağı modellerini not al. Kutusu ve faturası varsa ayır.

## 6. İyi fotoğraf çek

Gün ışığında, sistemin önden, yandan ve iç kısmından net fotoğraflar çek. Varsa kusurları da göster: dürüst ilan daha hızlı sonuç verir.

## 7. Teklif al

Bilgileri ve fotoğrafları bize gönder, inceleyip fiyat teklifimizi iletelim: [Sistemini sat](/sistemini-sat/).
MD,
        ],
        [
            'slug' => 'darbogaz-nedir-nasil-anlasilir',
            'title' => 'Darboğaz Nedir, Nasıl Anlaşılır?',
            'category' => 'donanim',
            'excerpt' => 'İşlemci ve ekran kartı dengesi neden önemli? Darboğazı anlamanın basit yolları.',
            'body' => <<<MD
"Darboğaz", sistemdeki bir parçanın diğerlerini yavaşlatması demektir. Oyunlarda en sık konuşulan durum, işlemcinin ekran kartına yetişememesidir.

## Neden olur?

Oyunda her kare için işlemci hazırlık yapar, ekran kartı da görüntüyü çizer. İşlemci yeterince hızlı değilse ekran kartı boşta bekler; ekran kartı yetersizse işlemci bekler.

## Nasıl anlaşılır?

- Oyun sırasında ekran kartı kullanımı sürekli düşükse ve işlemcinin bir ya da birkaç çekirdeği tam yükteyse, işlemci darboğazı olabilir.
- Çözünürlüğü yükselttiğinde FPS neredeyse hiç düşmüyorsa, sınır büyük ihtimalle işlemcidedir.
- Ekran kartı kullanımı sürekli tam doluysa sınır ekran kartıdır; bu genelde istenen durumdur.

## Çözünürlüğün etkisi

1080p'de işlemci daha belirleyicidir; 1440p ve 4K'da yük ekran kartına kayar. Bu yüzden yüksek çözünürlükte oynayacaksan bütçenin büyük kısmını ekran kartına ayırmak mantıklıdır.

## Dengeli sistem

Mükemmel denge yoktur; amaç, kullanım şekline göre hiçbir parçanın ciddi şekilde boşa harcanmamasıdır. Hangi parçanın sistemine uyacağından emin değilsen bize yaz: [İletişim](/iletisim/).
MD,
        ],
        [
            'slug' => 'ram-kutusundaki-hizda-calisiyor-mu-xmp-expo',
            'title' => "RAM'in Kutusundaki Hızda Çalışıyor mu? XMP ve EXPO Ayarı",
            'category' => 'donanim',
            'excerpt' => "Yeni aldığın RAM büyük ihtimalle daha düşük bir hızda çalışıyor. XMP ve EXPO nedir, nasıl açılır, çalıştığı nasıl anlaşılır?",
            'body' => <<<'MD'
Kutusunda 3200 MHz ya da 6000 MHz yazan bir RAM aldın, taktın, bilgisayar açıldı. Büyük ihtimalle RAM şu an o hızda **çalışmıyor**. Bunun nedeni bir arıza değil, anakartların varsayılan ayarı.

## Neden düşük hızda başlar?

Anakartlar RAM'i ilk açılışta herkesin desteklediği standart, güvenli bir hızda çalıştırır. Bu hız genelde kutudaki değerin altındadır; örneğin DDR5 bellekler çoğu anakartta önce 4800 MHz civarında açılır. Kutudaki yüksek hız ise RAM'in içine kayıtlı bir **profil** olarak bekler ve senin açmanı ister.

## XMP ve EXPO nedir?

- **XMP:** Intel'in bellek profili. Intel anakartlarda ve birçok AMD anakartta bulunur.
- **EXPO:** AMD'nin DDR5 için bellek profili.
- Bazı üreticiler aynı ayara kendi adını verir: **DOCP**, **A-XMP** ya da **EOCP** gibi.

Hepsi aynı işi yapar: RAM'i kutuda yazan hıza ve gecikme değerlerine ayarlar.

## Nasıl açılır?

1. Bilgisayar açılırken **DEL** (bazı anakartlarda **F2**) tuşuna basarak BIOS'a gir.
2. Ana ekranda ya da bellek / hız aşırtma (OC) menüsünde **XMP**, **EXPO** veya **DOCP** ayarını bul.
3. Ayarı aç, varsa **Profil 1**'i seç.
4. **F10** ile kaydedip çık.

## Çalıştığını nasıl anlarım?

Windows'ta **Görev Yöneticisi › Performans › Bellek** ekranında **Hız** satırına bak. Kutudaki değeri görüyorsan tamamdır. Windows 11 bu değeri MT/s olarak gösterebilir; 6000 MT/s, kutudaki "6000 MHz" ile aynı anlama gelir.

Küçük bir not: CPU-Z gibi programlar hızı yarısı olarak gösterir (6000 yerine 3000 MHz). Bu normaldir, DDR bellek her döngüde iki kez veri taşır.

## Dikkat edilmesi gerekenler

- Profil açıldıktan sonra bilgisayar açılmıyor ya da oyunda kapanıyorsa BIOS'u varsayılana döndür ve bir alt profili dene. Anakartın ve işlemcinin desteklediği en yüksek bellek hızı da sınır olabilir.
- Farklı setlerden RAM'leri karıştırdıysan profil sorunsuz çalışmayabilir. En sağlıklısı aynı setten iki modüldür.

Tek bir ayar ama özellikle işlemciye yük bindiren oyunlarda fark yaratabilir. RAM arıyorsan [RAM ilanlarına göz at](/ilanlar/?kategori=ram).
MD,
        ],
        [
            'slug' => 'tek-ram-mi-cift-ram-mi-cift-kanal-nedir',
            'title' => 'Tek RAM mi, Çift RAM mi? Çift Kanal Nedir?',
            'category' => 'donanim',
            'excerpt' => '1×16 GB ile 2×8 GB aynı kapasite ama aynı performans değil. Çift kanal nedir, RAM hangi yuvalara takılır?',
            'body' => <<<'MD'
Tek bir 16 GB RAM mi almalı, yoksa iki tane 8 GB mı? Kapasite aynı ama performans aynı değil. Farkı yaratan şeyin adı **çift kanal**.

## Kanal ne demek?

İşlemci RAM'le **bellek kanalları** üzerinden konuşur. Masaüstü işlemcilerin çoğunda iki kanal vardır.

- **Tek RAM takarsan** yalnızca bir kanal çalışır.
- **İki RAM'i doğru yuvalara takarsan** iki kanal birlikte çalışır ve işlemciyle RAM arasındaki veri taşıma kapasitesi (bant genişliği) iki katına çıkar.

## Fark nerede hissedilir?

- **Oyunlarda:** Özellikle işlemciye yük bindiren oyunlarda FPS ve akıcılık artabilir.
- **Dahili grafikte:** İşlemcinin içindeki grafik birimi, ekran belleği olarak sistem RAM'ini kullanır. Bu yüzden ekran kartı olmayan sistemlerde çift kanalın etkisi çok daha büyüktür.

## Hangi yuvalara takılır?

İki RAM'i yan yana takma. Dört yuvalı anakartların çoğunda doğru yuvalar, işlemciden sayınca **2. ve 4. yuvalardır** (çoğunlukla A2 ve B2 olarak yazılır). Kesin bilgi anakartın kılavuzunda bulunur; yuvaların yanında da genelde küçük bir yazı olur.

## Çalıştığını nasıl anlarım?

Ücretsiz **CPU-Z** programının **Memory** sekmesinde **Channel #** satırına bak: DDR4'te **Dual**, DDR5'te **4 x 32-bit** yazıyorsa çift kanal açıktır. DDR5'te tek modül **2 x 32-bit** görünür, çünkü her DDR5 modülü kendi içinde iki küçük kanala bölünür.

## Kısacası

Aynı kapasite için iki modüllü bir set almak daha mantıklı. İleride yükseltmeyi düşünüyorsan anakartında dört yuva olup olmadığına da bak. [RAM ilanlarına göz at](/ilanlar/?kategori=ram).
MD,
        ],
        [
            'slug' => 'fps-ve-hz-farki-nedir',
            'title' => 'FPS ve Hz Farkı Nedir? Monitörün Gücünü Kullanıyor musun?',
            'category' => 'rehber',
            'excerpt' => '200 FPS alıp 60 Hz monitörde oynuyorsan ekranda en fazla 60 kare görürsün. FPS ile yenileme hızı nasıl birlikte çalışır?',
            'body' => <<<'MD'
Oyunda 200 FPS alıyorsun ama monitörün 60 Hz ise ekranda gördüğün en fazla 60 karedir. İki değer birbirine karıştırılır ama farklı şeyleri ölçer.

## FPS nedir?

**FPS** (saniyedeki kare), bilgisayarının, yani ağırlıklı olarak ekran kartının, saniyede ürettiği görüntü sayısıdır. Oyuna, ayarlara ve donanıma göre sürekli değişir.

## Hz nedir?

**Hz** (yenileme hızı), monitörün ekrandaki görüntüyü saniyede kaç kez yenilediğidir. Monitörün özelliğidir ve sabittir: 60, 144, 165, 240 Hz gibi.

## İkisi nasıl birlikte çalışır?

- **FPS, Hz'den çok yüksekse:** Monitör fazladan üretilen kareleri gösteremez. Bu kareler tamamen boşa gitmez, tepki süresini biraz iyileştirebilir, ama ekranda daha akıcı bir görüntü olarak görünmez.
- **Hz, FPS'ten çok yüksekse:** 144 Hz monitörün var ama oyun 60 FPS'te dönüyorsa monitörünün gücünü kullanmıyorsun.

En akıcı görüntü için FPS'in yenileme hızına yakın olması gerekir.

## Sık yapılan hata: 144 Hz monitör 60 Hz'de çalışıyor

Yüksek yenileme hızlı monitör aldıysan Windows'un da o hızda çalıştığından emin ol: **Ayarlar › Sistem › Ekran › Gelişmiş ekran › Yenileme hızı**. Ayrıca kablo önemlidir; monitörü **ekran kartına** bağla, yüksek yenileme hızı için DisplayPort ya da monitörün desteklediği HDMI sürümüne uygun bir kablo kullan.

## G-Sync ve FreeSync

FPS iniş çıkış yaptığında ekranda yırtılma görülebilir. Monitörün **G-Sync** ya da **FreeSync** destekliyorsa bu özelliği hem monitörün menüsünden hem de ekran kartı ayarlarından aç. Monitörün yenilemesini o anki FPS'e uydurur ve yırtılmayı azaltır.

Yeni bir monitör ya da ekran kartı bakıyorsan [monitör ilanlarına](/ilanlar/?kategori=monitor) ve [ekran kartı ilanlarına](/ilanlar/?kategori=ekran-karti) göz at.
MD,
        ],
        [
            'slug' => 'guc-kaynagi-nasil-secilir',
            'title' => 'Güç Kaynağı Neden Önemli, Nasıl Seçilir?',
            'category' => 'donanim',
            'excerpt' => 'Sistemdeki her parçaya elektriği güç kaynağı verir. Seçerken marka, 80 PLUS sertifikası ve watt değerine nasıl bakılır?',
            'body' => <<<'MD'
Sistemdeki her parçaya elektriği **güç kaynağı (PSU)** verir. Bu yüzden toplarken tasarruf edilecek en son parça budur.

## Kalitesiz güç kaynağı ne yapar?

- Oyun açıkken bilgisayarın birden kapanmasına ya da yeniden başlamasına yol açabilir.
- Gerilim dalgalanmaları parçaların ömrünü kısaltabilir.
- En kötü durumda arıza sırasında diğer parçalara da zarar verebilir.

## Seçerken üç şeye bak

### 1. Bilinen bir marka ve model

Aynı markanın bile farklı kalitede serileri olur. Modeli ve incelemelerini araştır; kısa devre, aşırı akım ve aşırı ısınma gibi korumaları olan modelleri tercih et.

### 2. 80 PLUS sertifikası

80 PLUS, güç kaynağının **verimliliğini** gösterir: duvardan çektiği elektriğin ne kadarını parçalara iletip ne kadarını ısıya çevirdiği. Standart (beyaz) seviyeden başlar, **Bronze, Silver, Gold, Platinum, Titanium** gibi seviyelerle yükselir. Daha verimli güç kaynağı daha az ısınır ve daha az elektrik harcar. Sertifika tek başına kalite garantisi değildir ama iyi bir başlangıç noktasıdır.

### 3. Yeterli watt

Ekran kartı üreticileri, kart için önerdikleri güç kaynağı değerini ürün sayfasında yazar. **Onun altına inme.** İleride daha güçlü bir ekran kartına geçmeyi düşünüyorsan biraz pay bırakmak mantıklıdır.

## Önemli uyarı: modüler kablolar

Modüler güç kaynağı kablolarını **başka bir güç kaynağında kullanma**, aynı markanın farklı modeli olsa bile. Uçlar aynı görünse de güç kaynağı tarafındaki dizilim farklı olabilir ve parçaları yakabilir. Yeni nesil ekran kartlarındaki 12VHPWR / 12V-2x6 gibi konnektörleri de sonuna kadar, tam oturacak şekilde tak.

[Güç kaynağı ilanlarına göz at](/ilanlar/?kategori=guc-kaynagi).
MD,
        ],
        [
            'slug' => 'hdd-ssd-nvme-farki',
            'title' => 'HDD, SSD ve NVMe Arasındaki Fark Ne?',
            'category' => 'donanim',
            'excerpt' => 'Hard disk, SATA SSD ve NVMe SSD hangi işe yarar? Hız farkları, M.2 karışıklığı ve ikinci el disk alırken kontrol.',
            'body' => <<<'MD'
Hard disk, SSD, NVMe... Hepsi veri saklar ama hızları ve kullanım amaçları çok farklı.

## Hard disk (HDD)

İçinde dönen plakalar ve okuyucu kafa olan, mekanik bir teknoloji. **Ucuz ve büyük ama yavaştır.** Fotoğraf, film ve yedek arşivi için hâlâ iyi bir seçenektir. Sarsıntıya karşı hassastır.

## SATA SSD

Hareketli parçası yoktur, veriyi bellek yongalarında saklar. SATA bağlantısının sınırı nedeniyle saniyede yaklaşık **550 MB** okur. Bu, hard diske göre kat kat hızlıdır; Windows'un açılışı ve programların yüklenmesi belirgin şekilde hızlanır.

## NVMe SSD

Anakarttaki **M.2** yuvasına takılır ve doğrudan PCIe hattını kullanır. Nesline göre çok daha hızlıdır:

- PCIe 3.0: saniyede 3500 MB'a kadar
- PCIe 4.0: saniyede 7000 MB'a kadar
- PCIe 5.0: daha da yüksek

Anakartın ve işlemcinin desteklediği PCIe nesli, diskin ulaşabileceği hızı belirler.

## Dikkat: M.2 her zaman NVMe demek değil

M.2 bir **yuva biçimidir**, hız değil. Bazı M.2 diskler SATA'dır ve SATA SSD hızında çalışır. Diski almadan önce hem diskin türüne hem de anakartının o yuvada neyi desteklediğine bak. Bazı anakartlarda M.2 yuvası kullanılınca bazı SATA girişleri devre dışı kalır; kılavuzda yazar.

## Oyunlarda ne değişir?

Oyunlar SSD'de çok daha hızlı açılır, yükleme ekranları kısalır. Ama SSD genelde **FPS'i değiştirmez**; FPS'i ekran kartı ve işlemci belirler.

## Önerimiz

Windows ve oyunlar SSD'ye, arşiv hard diske.

## İkinci el disk alırken

Ücretsiz **CrystalDiskInfo** programıyla diskin **sağlık durumuna** ve **çalışma saatine** bak. Kurozen'de sattığımız disklerin kontrol raporunda bu iki değer de yer alır. [Depolama ilanlarına göz at](/ilanlar/?kategori=depolama).
MD,
        ],
        [
            'slug' => 'laptopta-ayni-ekran-karti-neden-farkli-performans-tgp',
            'title' => 'Laptopta Aynı Ekran Kartı Neden Farklı Performans Verir? TGP Nedir?',
            'category' => 'rehber',
            'excerpt' => 'İki laptopta da RTX 4060 yazıyor ama biri çok daha yavaş olabilir. TGP nedir, laptop alırken watt değeri nasıl kontrol edilir?',
            'body' => <<<'MD'
İki laptop, ikisinde de aynı ekran kartı yazıyor. Ama biri diğerinden çok daha yavaş olabilir. Bunun en büyük nedeni **TGP**.

## TGP nedir?

Laptop ekran kartları, laptopun soğutmasına ve tasarımına göre farklı **güç limitleriyle** gelir. Ekran kartının kullanabileceği bu en yüksek güce **TGP** (Total Graphics Power) denir. Örneğin NVIDIA'nın RTX 4060 Laptop ekran kartı, laptopa göre **35 W ile 115 W** arasında çalışabilir. Watt düştükçe performans da düşer; aynı isimli iki kart arasında ciddi fark olabilir.

## Laptop kartı masaüstü kartla aynı değil

Laptoptaki "RTX 4060", aynı isimli masaüstü ekran kartıyla aynı performansı vermez. Masaüstü kart çok daha fazla güç kullanabilir ve daha iyi soğutulur.

## Almadan önce nasıl kontrol edilir?

- Laptopun **üretici sitesindeki teknik özelliklerde** ekran kartının watt değerine bak (TGP, "Maximum Graphics Power" ya da benzeri bir başlıkla yazar).
- Aynı modelin farklı sürümleri farklı TGP ile gelebilir; tam model numarasını kontrol et.

## Laptop elindeyse

**NVIDIA Denetim Masası**'nı aç, sol alttaki **Sistem Bilgileri**'ne tıkla. **Maksimum Grafik Gücü** satırında kartın watt değerini görürsün.

## Soğutma ve diğer etkenler

- **Soğutma:** İyi soğutulmayan laptop ısındıkça kendini yavaşlatır. Fan girişlerini kapatmamak, düz bir zeminde kullanmak ve düzenli toz temizliği performansı korur.
- **Güç modu:** Oyun oynarken laptopu prize tak ve üreticinin uygulamasında performans modunu seç.
- **MUX anahtarı:** Bazı laptoplarda ekran kartını ekrana doğrudan bağlayan bir MUX anahtarı ya da "yalnızca harici GPU" modu bulunur. Açıldığında oyunlarda performans artabilir.

[Dizüstü ilanlarına göz at](/ilanlar/?kategori=dizustu).
MD,
        ],
    ];
}

/* ------------------------------- Newsletter ------------------------------- */

const BLOG_NEWSLETTER_FOOTER = "Bu e-postayı Kurozen Gear hesabında blog bültenini açtığın için aldın.";
const BLOG_COMMENT_FOOTER = "Bu e-postayı Kurozen Gear blogunda yazdığın yorum için aldın.";

/** "<customer id>.<signature>": the newsletter's stop code, valid only for that member. */
function blog_newsletter_code(int $customerId): string
{
    return $customerId . '.' . private_hash('newsletter', (string) $customerId);
}

function blog_newsletter_customer(mixed $code): int
{
    if (is_string($code) && preg_match('/^(\d{1,10})\.([a-f0-9]{64})$/', $code, $match) === 1
        && hash_equals(private_hash('newsletter', $match[1]), $match[2])) {
        return (int) $match[1];
    }
    throw new HttpError(403, 'Bu iptal bağlantısı geçersiz.');
}

function blog_newsletter_stop(int $customerId): array
{
    db()->prepare('UPDATE customers SET newsletter_at = NULL WHERE id = ?')->execute([$customerId]);
    return ['ok' => true];
}

/** POST blog/unsubscribe {iptal}: the page the mail's link opens. */
function blog_unsubscribe(): array
{
    return blog_newsletter_stop(blog_newsletter_customer(input()['iptal'] ?? null));
}

/** POST blog/unsubscribe-oneclick?iptal=…: the mail provider's one-click button (List-Unsubscribe-Post). */
function blog_unsubscribe_oneclick(): array
{
    return blog_newsletter_stop(blog_newsletter_customer($_GET['iptal'] ?? null));
}

/** Members who ticked the newsletter, still have an account, and have not stopped all mail from the site. */
function blog_newsletter_members(): array
{
    return db()->query('SELECT cu.id, cu.email FROM customers cu LEFT JOIN contacts co ON co.email = cu.email
        WHERE cu.newsletter_at IS NOT NULL AND cu.deleted_at IS NULL AND cu.banned_at IS NULL AND cu.email IS NOT NULL
          AND co.unsubscribed_at IS NULL ORDER BY cu.id')->fetchAll();
}

/** The announcement of a new post, one mail per subscriber, each with its own stop links. Never the slogan. */
function blog_newsletter_send(array $post): void
{
    if (!customer_mail_enabled()) {
        return;
    }
    $link = panel_url('/blog/' . $post['slug'] . '/');
    $title = (string) $post['title'];
    $excerpt = trim((string) ($post['excerpt'] ?? ''));
    if ($excerpt === '') {
        $excerpt = mb_substr(blog_plain((string) ($post['body'] ?? '')), 0, 220);
    }
    $subject = 'Yeni yazı: ' . $title;
    foreach (blog_newsletter_members() as $member) {
        $code = blog_newsletter_code((int) $member['id']);
        $page = panel_url('/bulten/?iptal=' . $code);
        $oneClick = panel_url('/api/?r=blog/unsubscribe-oneclick&iptal=' . $code);
        $text = "$title\n\n$excerpt\n\nYazıyı oku: $link\n\n—\n" . BLOG_NEWSLETTER_FOOTER . "\nBülteni durdurmak için: $page\n";
        $html = mail_html(['eyebrow' => 'Blog', 'title' => $title, 'paragraphs' => [$excerpt], 'button' => ['Yazıyı Oku', $link]], BLOG_NEWSLETTER_FOOTER, $page);
        send_email('blog-newsletter', 'post:' . $post['id'], (string) $member['email'], $subject, $text, $html, [
            'List-Unsubscribe' => "<$oneClick>",
            'List-Unsubscribe-Post' => 'List-Unsubscribe=One-Click',
        ]);
    }
}

/** Tells the writer their comment is up. Skipped if the account is gone or they stopped all mail from the site. */
function blog_comment_published_mail(array $comment): void
{
    if (!customer_mail_enabled()) {
        return;
    }
    $stmt = db()->prepare('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL AND banned_at IS NULL AND email IS NOT NULL');
    $stmt->execute([(int) ($comment['customerId'] ?? 0)]);
    $customer = $stmt->fetch();
    if (!$customer) {
        return;
    }
    $contactId = account_contact($customer);
    $stopped = db()->prepare('SELECT unsubscribed_at FROM contacts WHERE id = ?');
    $stopped->execute([$contactId]);
    if (is_string($stopped->fetchColumn())) {
        return;
    }
    $post = blog_published_by_id($comment['postId'] ?? null);
    $link = panel_url('/blog/' . $post['slug'] . '/#yorumlar');
    $unsubscribe = unsubscribe_url($contactId);
    $title = (string) $post['title'];
    $text = "Yorumun yayımlandı.\n\n“{$title}” yazısına yazdığın yorum artık herkese görünüyor.\n\nYazıya git: $link\n\n—\n" . BLOG_COMMENT_FOOTER . "\nBu bildirimleri almak istemiyorsan: $unsubscribe\n";
    $html = mail_html([
        'eyebrow' => 'Blog',
        'title' => 'Yorumun yayımlandı',
        'paragraphs' => ["“{$title}” yazısına yazdığın yorum artık herkese görünüyor. İlgin için teşekkürler."],
        'button' => ['Yazıya Git', $link],
    ], BLOG_COMMENT_FOOTER, $unsubscribe);
    send_email('blog-comment-published', 'post-comment:' . $comment['id'], (string) $customer['email'], 'Yorumun yayımlandı', $text, $html, ['List-Unsubscribe' => "<$unsubscribe>"]);
}
