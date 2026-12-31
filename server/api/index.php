<?php
declare(strict_types=1);

/*
 * Kurozen API. Every call is /api/?r=<group>/<action>.
 * GET reads, POST changes (JSON body, same-origin only).
 */

header_remove('X-Powered-By');

require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/schema.php';
require __DIR__ . '/lib/data.php';
require __DIR__ . '/lib/listings.php';
require __DIR__ . '/lib/visits.php';
require __DIR__ . '/lib/builds.php';
require __DIR__ . '/lib/share.php';
require __DIR__ . '/lib/notify.php';
require __DIR__ . '/lib/mailer.php';
require __DIR__ . '/lib/messages.php';
require __DIR__ . '/lib/contacts.php';
require __DIR__ . '/lib/events.php';
require __DIR__ . '/lib/customer.php';
require __DIR__ . '/lib/customers-admin.php';
require __DIR__ . '/lib/trust.php';
require __DIR__ . '/lib/sales.php';
require __DIR__ . '/lib/aftersale.php';
require __DIR__ . '/lib/reviews.php';
require __DIR__ . '/lib/pricing.php';
require __DIR__ . '/lib/costs.php';
require __DIR__ . '/lib/security.php';
require __DIR__ . '/lib/engage.php';
require __DIR__ . '/lib/blog.php';
require __DIR__ . '/lib/wizard.php';
require __DIR__ . '/lib/questions.php';
require __DIR__ . '/lib/news.php';

$routes = [
    'GET' => [
        'auth/me' => 'auth_me',
        'admin/customers' => 'admin_customers',
        'admin/customer' => 'admin_customer',
        'admin/device' => 'admin_device_get',
        'passport/view' => 'passport_view',
        'admin/sale' => 'admin_sale_get',
        'admin/sales' => 'admin_sales',
        'admin/costs' => 'admin_costs',
        'admin/issues' => 'admin_issues',
        'admin/reviews' => 'admin_reviews',
        'reviews/public' => 'reviews_public',
        'blog/list' => 'blog_list',
        'wizard/catalog' => 'wizard_catalog',
        'wizard/builds' => 'wizard_builds',
        'blog/post' => 'blog_post',
        'news/list' => 'news_list',
        'news/post' => 'news_post',
        'admin/news' => 'admin_news',
        'questions/list' => 'questions_list',
        'questions/mine' => 'questions_mine',
        'admin/questions' => 'admin_questions',
        'admin/posts' => 'admin_posts',
        'admin/blog-comments' => 'admin_blog_comments',
        'valuation' => 'valuation',
        'users/list' => 'users_list',
        'messages/conversations' => 'messages_conversations',
        'messages/thread' => 'messages_thread',
        'messages/unread' => 'messages_unread',
        'stats/get' => 'stats_get',
        'data/public' => 'data_public',
        'admin/snapshot' => 'admin_snapshot',
        'photos/get' => 'photos_get',
        'share/image' => 'share_image',
        'photos/card' => 'photos_card',
        'auth/config' => 'site_config',
        'customer/me' => 'customer_me',
        'admin/audit' => 'admin_audit',
        'admin/settings' => 'admin_settings_get',
    ],
    'POST' => [
        'auth/login' => 'auth_login',
        'auth/logout' => 'auth_logout',
        'auth/password' => 'auth_password',
        'users/create' => 'users_create',
        'users/update' => 'users_update',
        'users/reset' => 'users_reset',
        'messages/send' => 'messages_send',
        'messages/read' => 'messages_read',
        'stats/view' => 'stats_view',
        'stats/favorite' => 'stats_favorite',
        'admin/sync' => 'admin_sync',
        'photos/upload' => 'photos_upload',
        'offers/create' => 'offers_create',
        'offers/mine' => 'offers_mine',
        'offers/reply' => 'offers_reply',
        'offers/decide' => 'offers_decide',
        'admin/sms-switch' => 'admin_sms_switch',
        'admin/mail-switch' => 'admin_mail_switch',
        'admin/settings' => 'admin_settings_save',
        'admin/mail-test' => 'admin_mail_test',
        'contacts/confirm' => 'contacts_confirm',
        'contacts/start' => 'contacts_start',
        'contacts/link' => 'contacts_link',
        'contacts/unsubscribe' => 'contacts_unsubscribe',
        'interests/create' => 'interests_create',
        'alerts/create' => 'alerts_create',
        'alerts/mine' => 'alerts_mine',
        'alerts/remove' => 'alerts_remove',
        'requests/create' => 'requests_create',
        'builds/create' => 'builds_create',
        'requests/withdraw' => 'requests_withdraw',
        'customer/register' => 'customer_register',
        'customer/login' => 'customer_login',
        'customer/verify' => 'customer_verify',
        'customer/profile' => 'customer_profile',
        'customer/delete-code' => 'customer_delete_code',
        'customer/delete' => 'customer_delete',
        'admin/customer-ban' => 'admin_customer_ban',
        'admin/customer-unban' => 'admin_customer_unban',
        'admin/ip-block' => 'admin_ip_block',
        'admin/ip-unblock' => 'admin_ip_unblock',
        'admin/device' => 'admin_device_save',
        'admin/sale' => 'admin_sale_save',
        'admin/cost' => 'admin_cost_save',
        'customer/sale/confirm' => 'customer_sale_confirm',
        'customer/issue' => 'customer_issue',
        'customer/review' => 'customer_review',
        'admin/review' => 'admin_review_save',
        'blog/like' => 'blog_like',
        'blog/react' => 'blog_react',
        'news/react' => 'news_react',
        'news/comment' => 'news_comment',
        'wizard/save' => 'wizard_save',
        'wizard/delete' => 'wizard_delete',
        'admin/pc-part' => 'admin_pc_part',
        'admin/pc-part-delete' => 'admin_pc_part_delete',
        'admin/game-image' => 'admin_game_image',
        'admin/game-requirements' => 'admin_game_requirements',
        'blog/comment' => 'blog_comment',
        'questions/ask' => 'questions_ask',
        'admin/question' => 'admin_question_save',
        'admin/question-add' => 'admin_question_add',
        'admin/question-delete' => 'admin_question_delete',
        'blog/unsubscribe' => 'blog_unsubscribe',
        'blog/unsubscribe-oneclick' => 'blog_unsubscribe_oneclick',
        'admin/post' => 'admin_post_save',
        'news/ingest' => 'news_ingest',
        'news/ping' => 'news_ping',
        'news/image' => 'news_image',
        'admin/news-status' => 'admin_news_status',
        'admin/news-delete' => 'admin_news_delete',
        'admin/news-image-remove' => 'admin_news_image_remove',
        'admin/news-key' => 'admin_news_key',
        'admin/post-delete' => 'admin_post_delete',
        'admin/blog-comment' => 'admin_blog_comment',
        'admin/issue' => 'admin_issue_save',
        'admin/run-jobs' => 'admin_run_jobs',
        'customer/logout' => 'customer_logout',
        'customer/records' => 'customer_records',
        'auth/profile' => 'auth_profile',
        'admin/request-notify' => 'admin_request_notify',
        'admin/backup' => 'admin_backup',
        'auth/2fa/setup' => 'auth_2fa_setup',
        'auth/2fa/enable' => 'auth_2fa_enable',
        'auth/2fa/disable' => 'auth_2fa_disable',
        'auth/2fa/verify' => 'auth_2fa_verify',
        'users/reset-2fa' => 'users_reset_2fa',
    ],
];

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $route = is_string($_GET['r'] ?? null) ? $_GET['r'] : '';
    $handler = $routes[$method][$route] ?? null;
    if ($handler === null) {
        throw new HttpError(404, 'Bulunamadı.');
    }
    if ($method === 'POST') {
        require_same_origin_post(allowImage: in_array($route, ['photos/upload', 'news/image'], true), oneClick: $route === 'blog/unsubscribe-oneclick');
    }
    try {
        migrate_if_needed(db());
    } catch (PDOException) {
        // Not set up yet (no settings table): the handler reports it.
    }
    customer_gate($route);
    $result = $handler();
    // Due background work (the follow-up mail) runs after the answer, at most every 10 minutes.
    queue_notification(static fn () => run_due_jobs());
    respond(200, $result);
} catch (HttpError $error) {
    respond($error->status, ['error' => $error->getMessage()]);
} catch (Throwable $error) {
    error_log('kurozen api: ' . $error->getMessage());
    respond(500, ['error' => 'Sunucuda bir sorun oluştu. Biraz sonra tekrar dene.']);
}

/* --------------------------------- Auth ---------------------------------- */

/** POST auth/profile {email, notify, phone?}: the signed-in admin's own notification e-mail and mobile number. */
function auth_profile(): array
{
    $user = require_user();
    $in = input();
    $email = is_string($in['email'] ?? null) ? trim($in['email']) : '';
    if ($email !== '' && (strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL))) {
        throw new HttpError(422, 'Geçerli bir e-posta adresi yaz.');
    }
    $notify = ($in['notify'] ?? true) === true;
    // The mobile number for admin SMS is optional; a request without the field leaves it as it is.
    $phone = array_key_exists('phone', $in) ? (is_string($in['phone']) ? preg_replace('/\D+/', '', $in['phone']) : null) : ($user['phone'] ?? null);
    if ($phone !== null && $phone !== '' && preg_match('/^5\d{9}$/', $phone) !== 1) {
        throw new HttpError(422, 'Cep telefonunu 5xx xxx xx xx biçiminde yaz.');
    }
    $phone = $phone === '' ? null : $phone;
    db()->prepare('UPDATE users SET email = ?, notify = ?, phone = ? WHERE id = ?')->execute([$email === '' ? null : $email, $notify ? 1 : 0, $phone, $user['id']]);
    $user['email'] = $email === '' ? null : $email;
    $user['notify'] = $notify ? 1 : 0;
    $user['phone'] = $phone;
    return ['user' => public_user($user)];
}

function auth_me(): array
{
    $user = current_user();
    return ['user' => $user ? public_user($user) : null];
}

function auth_login(): array
{
    $username = mb_strtolower(str_input('username', 64));
    $password = (string) (input()['password'] ?? '');
    $ipHash = private_hash('ip', client_ip());
    $pdo = db();

    $since = gmdate('Y-m-d H:i:s', time() - LOGIN_WINDOW_MINUTES * 60);
    $failures = $pdo->prepare('SELECT
        SUM(ip_hash = ?) AS by_ip,
        SUM(username = ?) AS by_user
        FROM login_attempts WHERE success = 0 AND attempted_at > ? AND (ip_hash = ? OR username = ?)');
    $failures->execute([$ipHash, $username, $since, $ipHash, $username]);
    $counts = $failures->fetch() ?: [];
    if ((int) ($counts['by_ip'] ?? 0) >= LOGIN_MAX_FAILURES * 2 || (int) ($counts['by_user'] ?? 0) >= LOGIN_MAX_FAILURES) {
        throw new HttpError(429, 'Çok fazla hatalı deneme. ' . LOGIN_WINDOW_MINUTES . ' dakika sonra tekrar dene.');
    }

    $stmt = $pdo->prepare('SELECT * FROM users WHERE username = ?');
    $stmt->execute([$username]);
    $user = $stmt->fetch();
    // Verify against a dummy hash when the user does not exist so timing does not reveal valid usernames.
    $hash = $user['password_hash'] ?? password_hash(random_bytes(16), PASSWORD_DEFAULT);
    $valid = password_verify($password, $hash) && $user && (int) $user['active'];

    $pdo->prepare('INSERT INTO login_attempts (ip_hash, username, success, attempted_at) VALUES (?, ?, ?, ?)')
        ->execute([$ipHash, $username, $valid ? 1 : 0, now_utc()]);
    // Keep the attempts table small.
    $pdo->prepare('DELETE FROM login_attempts WHERE attempted_at < ?')->execute([gmdate('Y-m-d H:i:s', time() - 7 * 86400)]);

    if (!$valid) {
        throw new HttpError(401, 'Kullanıcı adı ya da şifre hatalı.');
    }
    if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
        $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([hash_password($password), $user['id']]);
    }
    if (!empty($user['totp_secret'])) {
        return begin_mfa($user);
    }
    $pdo->prepare('UPDATE users SET last_login_at = ? WHERE id = ?')->execute([now_utc(), $user['id']]);
    begin_session($user);
    audit('giris', 'user:' . $user['id'], '', $user);
    return ['user' => public_user($user)];
}

function auth_logout(): array
{
    if (isset($_COOKIE['kz_admin'])) {
        end_session();
    }
    return ['ok' => true];
}

function auth_password(): array
{
    $user = require_user(allowPendingPassword: true);
    $current = (string) (input()['current'] ?? '');
    $next = (string) (input()['next'] ?? '');
    $stmt = db()->prepare('SELECT password_hash FROM users WHERE id = ?');
    $stmt->execute([$user['id']]);
    if (!password_verify($current, (string) $stmt->fetchColumn())) {
        throw new HttpError(422, 'Mevcut şifre hatalı.');
    }
    validate_password($next);
    if (hash_equals($current, $next)) {
        throw new HttpError(422, 'Yeni şifre eskisinden farklı olmalı.');
    }
    // Bumping session_version signs out every other session of this user.
    db()->prepare('UPDATE users SET password_hash = ?, must_change = 0, session_version = session_version + 1 WHERE id = ?')
        ->execute([hash_password($next), $user['id']]);
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([$user['id']]);
    $fresh = $stmt->fetch();
    begin_session($fresh);
    return ['user' => public_user($fresh)];
}

/* --------------------------------- Users --------------------------------- */

function users_list(): array
{
    require_user();
    $rows = db()->query('SELECT * FROM users ORDER BY active DESC, created_at ASC')->fetchAll();
    return ['users' => array_map('public_user', $rows), 'mail' => mail_configured()];
}

function users_create(): array
{
    $me = require_user();
    $username = validate_username(str_input('username', 64));
    $name = str_input('displayName', 80);
    $password = (string) (input()['password'] ?? '');
    validate_password($password);
    $exists = db()->prepare('SELECT 1 FROM users WHERE username = ?');
    $exists->execute([$username]);
    if ($exists->fetchColumn()) {
        throw new HttpError(409, 'Bu kullanıcı adı zaten var.');
    }
    db()->prepare('INSERT INTO users (username, display_name, password_hash, must_change, created_by, created_at) VALUES (?, ?, ?, 1, ?, ?)')
        ->execute([$username, $name !== '' ? $name : $username, hash_password($password), $me['id'], now_utc()]);
    audit('kullanici-ekle', '', $username);
    return users_list();
}

function target_user(): array
{
    $id = input()['id'] ?? null;
    if (!is_int($id)) {
        throw new HttpError(400, 'Geçersiz kullanıcı.');
    }
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->fetch() ?: throw new HttpError(404, 'Kullanıcı bulunamadı.');
}

function users_update(): array
{
    $me = require_user();
    $target = target_user();
    $data = input();
    if (array_key_exists('displayName', $data)) {
        $name = str_input('displayName', 80);
        if ($name === '') {
            throw new HttpError(422, 'Görünen ad boş olamaz.');
        }
        db()->prepare('UPDATE users SET display_name = ? WHERE id = ?')->execute([$name, $target['id']]);
    }
    if (array_key_exists('active', $data)) {
        $active = $data['active'] === true;
        if (!$active && (int) $target['id'] === (int) $me['id']) {
            throw new HttpError(422, 'Kendi hesabını pasifleştiremezsin.');
        }
        if (!$active) {
            $others = (int) db()->query('SELECT COUNT(*) FROM users WHERE active = 1')->fetchColumn();
            if ($others <= 1) {
                throw new HttpError(422, 'En az bir aktif yönetici kalmalı.');
            }
        }
        db()->prepare('UPDATE users SET active = ?, session_version = session_version + 1 WHERE id = ?')
            ->execute([$active ? 1 : 0, $target['id']]);
        audit($active ? 'kullanici-aktif' : 'kullanici-pasif', 'user:' . $target['id'], (string) $target['username']);
    }
    return users_list();
}

function users_reset(): array
{
    $me = require_user();
    $target = target_user();
    if ((int) $target['id'] === (int) $me['id']) {
        throw new HttpError(422, 'Kendi şifreni "Şifremi değiştir" ile değiştir.');
    }
    $password = (string) (input()['password'] ?? '');
    validate_password($password);
    db()->prepare('UPDATE users SET password_hash = ?, must_change = 1, session_version = session_version + 1 WHERE id = ?')
        ->execute([hash_password($password), $target['id']]);
    audit('sifre-sifirla', 'user:' . $target['id'], (string) $target['username']);
    return users_list();
}

/* ------------------------------- Messages -------------------------------- */

function message_out(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'from' => (int) $row['sender_id'],
        'to' => (int) $row['recipient_id'],
        'body' => $row['body'],
        'createdAt' => iso($row['created_at']),
        'readAt' => iso($row['read_at']),
    ];
}

function messages_conversations(): array
{
    $me = require_user();
    $id = (int) $me['id'];
    $users = db()->prepare('SELECT * FROM users WHERE id <> ? ORDER BY active DESC, display_name ASC');
    $users->execute([$id]);
    $last = db()->prepare('SELECT * FROM messages WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?) ORDER BY id DESC LIMIT 1');
    $unread = db()->prepare('SELECT COUNT(*) FROM messages WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL');
    $result = [];
    foreach ($users->fetchAll() as $user) {
        $last->execute([$id, $user['id'], $user['id'], $id]);
        $message = $last->fetch();
        $unread->execute([$user['id'], $id]);
        if (!(int) $user['active'] && !$message) {
            continue;
        }
        $result[] = [
            'user' => public_user($user),
            'last' => $message ? message_out($message) : null,
            'unread' => (int) $unread->fetchColumn(),
        ];
    }
    usort($result, fn ($a, $b) => ($b['last']['id'] ?? 0) <=> ($a['last']['id'] ?? 0));
    return ['conversations' => $result];
}

function messages_thread(): array
{
    $me = require_user();
    $with = filter_var($_GET['with'] ?? null, FILTER_VALIDATE_INT);
    $after = filter_var($_GET['after'] ?? 0, FILTER_VALIDATE_INT) ?: 0;
    if (!$with) {
        throw new HttpError(400, 'Geçersiz kişi.');
    }
    $stmt = db()->prepare('SELECT * FROM (
        SELECT * FROM messages
        WHERE ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)) AND id > ?
        ORDER BY id DESC LIMIT 200) recent ORDER BY id ASC');
    $stmt->execute([$me['id'], $with, $with, $me['id'], $after]);
    return ['messages' => array_map('message_out', $stmt->fetchAll())];
}

function messages_unread(): array
{
    $me = require_user();
    $stmt = db()->prepare('SELECT COUNT(*) FROM messages WHERE recipient_id = ? AND read_at IS NULL');
    $stmt->execute([$me['id']]);
    return ['unread' => (int) $stmt->fetchColumn(), 'questions' => questions_open_count()];
}

function messages_send(): array
{
    $me = require_user();
    $to = input()['to'] ?? null;
    $body = str_input('body', 4000);
    if (!is_int($to) || $to === (int) $me['id']) {
        throw new HttpError(400, 'Geçersiz alıcı.');
    }
    if ($body === '') {
        throw new HttpError(422, 'Mesaj boş olamaz.');
    }
    $recipient = db()->prepare('SELECT active FROM users WHERE id = ?');
    $recipient->execute([$to]);
    $active = $recipient->fetchColumn();
    if ($active === false) {
        throw new HttpError(404, 'Kullanıcı bulunamadı.');
    }
    if (!(int) $active) {
        throw new HttpError(422, 'Bu kullanıcı pasif; mesaj gönderilemez.');
    }
    db()->prepare('INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?, ?, ?, ?)')
        ->execute([$me['id'], $to, $body, now_utc()]);
    $stmt = db()->prepare('SELECT * FROM messages WHERE id = ?');
    $stmt->execute([(int) db()->lastInsertId()]);
    return ['message' => message_out($stmt->fetch())];
}

function messages_read(): array
{
    $me = require_user();
    $with = input()['with'] ?? null;
    if (!is_int($with)) {
        throw new HttpError(400, 'Geçersiz kişi.');
    }
    db()->prepare('UPDATE messages SET read_at = ? WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL')
        ->execute([now_utc(), $with, $me['id']]);
    return ['ok' => true];
}

/* --------------------------------- Stats --------------------------------- */

function listing_id(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^[A-Za-z0-9_-]{1,64}$/', $value)) {
        throw new HttpError(400, 'Geçersiz ilan.');
    }
    return $value;
}

/** Favorite counts for anyone; view counts only for a signed-in admin. */
function stats_get(): array
{
    $ids = array_slice(array_filter(explode(',', (string) ($_GET['ids'] ?? ''))), 0, 100);
    $ids = array_values(array_unique(array_map('listing_id', $ids)));
    $admin = current_user() !== null;
    $stats = [];
    foreach ($ids as $id) {
        $stats[$id] = $admin ? ['views' => 0, 'favorites' => 0] : ['favorites' => 0];
    }
    if ($ids) {
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = db()->prepare("SELECT listing_id, views, favorites FROM listing_stats WHERE listing_id IN ($placeholders)");
        $stmt->execute($ids);
        foreach ($stmt->fetchAll() as $row) {
            $stats[$row['listing_id']] = $admin
                ? ['views' => (int) $row['views'], 'favorites' => (int) $row['favorites']]
                : ['favorites' => (int) $row['favorites']];
        }
    }
    return ['stats' => (object) $stats, 'admin' => $admin];
}

function stats_view(): array
{
    $id = listing_id(input()['listing'] ?? null);
    $day = gmdate('Y-m-d');
    // The day is part of the key, so the same visitor cannot be linked across days.
    $mark = private_hash('view', $day, client_ip(), $id);
    $insert = db()->prepare('INSERT IGNORE INTO view_marks (mark, day) VALUES (?, ?)');
    $insert->execute([$mark, $day]);
    if ($insert->rowCount() === 1) {
        db()->prepare('INSERT INTO listing_stats (listing_id, views) VALUES (?, 1) ON DUPLICATE KEY UPDATE views = views + 1')->execute([$id]);
    }
    if (random_int(1, 50) === 1) {
        db()->prepare('DELETE FROM view_marks WHERE day < ?')->execute([gmdate('Y-m-d', time() - 2 * 86400)]);
    }
    return ['ok' => true];
}

function stats_favorite(): array
{
    $id = listing_id(input()['listing'] ?? null);
    $on = (input()['on'] ?? null) === true;
    if ($on) {
        // Adding a favourite needs an account; taking one off (kept in the browser from before) never does.
        require_member('Favorilere eklemek için giriş yap.');
    }
    $mark = private_hash('fav', client_ip(), $id);
    $pdo = db();
    if ($on) {
        $insert = $pdo->prepare('INSERT IGNORE INTO favorite_marks (mark, listing_id, created_at) VALUES (?, ?, ?)');
        $insert->execute([$mark, $id, now_utc()]);
        if ($insert->rowCount() === 1) {
            $pdo->prepare('INSERT INTO listing_stats (listing_id, favorites) VALUES (?, 1) ON DUPLICATE KEY UPDATE favorites = favorites + 1')->execute([$id]);
        }
    } else {
        $delete = $pdo->prepare('DELETE FROM favorite_marks WHERE mark = ?');
        $delete->execute([$mark]);
        if ($delete->rowCount() === 1) {
            $pdo->prepare('UPDATE listing_stats SET favorites = GREATEST(favorites, 1) - 1 WHERE listing_id = ?')->execute([$id]);
        }
    }
    $count = $pdo->prepare('SELECT favorites FROM listing_stats WHERE listing_id = ?');
    $count->execute([$id]);
    return ['ok' => true, 'favorites' => (int) $count->fetchColumn()];
}
