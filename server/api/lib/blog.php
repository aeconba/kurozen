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

/** Adds the ready-made guides as drafts, once: the owner reads, edits and publishes them. */
function blog_seed_drafts(): void
{
    if (setting('blog_seeded') !== null) {
        return;
    }
    $pdo = db();
    $pdo->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)')->execute(['blog_seeded', iso_now()]);
    $now = iso_now();
    foreach (blog_ready_drafts() as $draft) {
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
