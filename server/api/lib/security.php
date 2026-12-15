<?php
declare(strict_types=1);

/*
 * Admin security: the activity log (who changed what), two-step sign-in with an authenticator app (TOTP,
 * RFC 6238) and the data backup download.
 */

/* ------------------------------- Activity log ---------------------------- */

const AUDIT_KEEP_DAYS = 365;

/** One line in the activity log. Never holds passwords, codes or customer messages. */
function audit(string $action, string $target = '', string $detail = '', ?array $user = null): void
{
    // The acting admin is looked up once per request (a sync can log many changes).
    static $actor = false;
    if ($user === null) {
        if ($actor === false) {
            $actor = current_user();
        }
        $user = $actor;
    }
    db()->prepare('INSERT INTO audit_log (user_id, user_name, action, target, detail, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([
            $user ? (int) $user['id'] : null,
            $user ? mb_substr((string) $user['display_name'], 0, 80) : null,
            $action,
            mb_substr($target, 0, 120),
            mb_substr($detail, 0, 255),
            private_hash('ip', client_ip()),
            now_utc(),
        ]);
}

/** A short, human summary of a record change for the log ("Durum: İnceleniyor → Kabul edildi"). */
function audit_record_change(string $kind, string $id, ?array $before, ?array $after): void
{
    $data = $after ?? $before ?? [];
    $label = match ($kind) {
        'listing' => (string) ($data['title'] ?? $id),
        'offer' => trim(($data['number'] ?? '') . ' ' . ($data['fields']['title'] ?? '')),
        'request' => (string) ($data['part'] ?? $id),
        'interest' => (string) ($data['listingTitle'] ?? $id),
        'build-request' => 'Sistem talebi · ' . (string) ($data['name'] ?? $id),
        default => $id,
    };
    if ($after === null) {
        audit('kayit-sil', "$kind:$id", $label);
        return;
    }
    if ($before === null) {
        audit('kayit-ekle', "$kind:$id", $label);
        return;
    }
    $notes = [];
    if (($before['status'] ?? null) !== ($after['status'] ?? null)) {
        $notes[] = 'durum ' . ($before['status'] ?? '-') . ' → ' . ($after['status'] ?? '-');
    }
    if ($kind === 'listing' && ($before['price'] ?? null) !== ($after['price'] ?? null)) {
        $notes[] = 'fiyat ' . ($before['price'] ?? '-') . ' → ' . ($after['price'] ?? '-');
    }
    if ($kind === 'offer' && ($before['quotedPrice'] ?? null) !== ($after['quotedPrice'] ?? null)) {
        $notes[] = 'teklif tutarı ' . ($after['quotedPrice'] ?? '-');
    }
    if (in_array($kind, ['request', 'interest'], true) && ($before['handled'] ?? null) !== ($after['handled'] ?? null)) {
        $notes[] = !empty($after['handled']) ? 'dönüş yapıldı' : 'bekleyene alındı';
    }
    if ($kind === 'offer' && count($after['events'] ?? []) > count($before['events'] ?? [])) {
        $last = end($after['events']);
        if (is_array($last) && ($last['kind'] ?? '') === 'dahili-not') {
            $notes[] = 'dahili not eklendi';
        }
    }
    audit('kayit-guncelle', "$kind:$id", $label . ($notes ? ' · ' . implode(', ', $notes) : ''));
}

/** The latest entries, newest first. Old entries are removed now and then. */
function admin_audit(): array
{
    require_user();
    if (random_int(1, 50) === 1) {
        db()->prepare('DELETE FROM audit_log WHERE created_at < ?')->execute([gmdate('Y-m-d H:i:s', time() - AUDIT_KEEP_DAYS * 86400)]);
    }
    $before = $_GET['before'] ?? null;
    $sql = 'SELECT id, user_name, action, target, detail, created_at FROM audit_log';
    $args = [];
    if (is_string($before) && ctype_digit($before)) {
        $sql .= ' WHERE id < ?';
        $args[] = (int) $before;
    }
    $stmt = db()->prepare($sql . ' ORDER BY id DESC LIMIT 100');
    $stmt->execute($args);
    $rows = $stmt->fetchAll();
    return [
        'entries' => array_map(static fn (array $row): array => [
            'id' => (int) $row['id'],
            'user' => $row['user_name'],
            'action' => $row['action'],
            'target' => (string) $row['target'],
            'detail' => (string) $row['detail'],
            'at' => iso($row['created_at']),
        ], $rows),
        'more' => count($rows) === 100,
    ];
}

/* ------------------------------ Two-step sign-in ------------------------- */

const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
const MFA_TICKET_SECONDS = 300;
const MFA_MAX_TRIES = 5;
const BACKUP_CODE_COUNT = 8;

function base32_encode(string $bytes): string
{
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split($bytes) as $char) {
        $bits .= str_pad(decbin(ord($char)), 8, '0', STR_PAD_LEFT);
    }
    $out = '';
    foreach (str_split($bits, 5) as $chunk) {
        $out .= $alphabet[bindec(str_pad($chunk, 5, '0'))];
    }
    return $out;
}

function base32_decode(string $text): string
{
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split(strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $text) ?? '')) as $char) {
        $bits .= str_pad(decbin((int) strpos($alphabet, $char)), 5, '0', STR_PAD_LEFT);
    }
    $out = '';
    foreach (str_split($bits, 8) as $byte) {
        if (strlen($byte) === 8) {
            $out .= chr(bindec($byte));
        }
    }
    return $out;
}

function totp_at(string $secret, int $step): string
{
    $hash = hash_hmac('sha1', pack('J', $step), base32_decode($secret), true);
    $offset = ord($hash[19]) & 0x0f;
    $value = ((ord($hash[$offset]) & 0x7f) << 24) | (ord($hash[$offset + 1]) << 16) | (ord($hash[$offset + 2]) << 8) | ord($hash[$offset + 3]);
    return str_pad((string) ($value % (10 ** TOTP_DIGITS)), TOTP_DIGITS, '0', STR_PAD_LEFT);
}

/** The matching time step (one step of clock drift either way), or null. */
function totp_match(string $secret, string $code, ?int $lastStep): ?int
{
    if (preg_match('/^\d{6}$/', $code) !== 1) {
        return null;
    }
    $now = intdiv(time(), TOTP_PERIOD);
    foreach ([$now, $now - 1, $now + 1] as $step) {
        // A code is accepted once: replaying a seen (or older) step fails.
        if ($lastStep !== null && $step <= $lastStep) {
            continue;
        }
        if (hash_equals(totp_at($secret, $step), $code)) {
            return $step;
        }
    }
    return null;
}

function user_row(int $id): array
{
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->fetch() ?: throw new HttpError(404, 'Kullanıcı bulunamadı.');
}

/** Step 1 of turning it on: a new secret for the authenticator app, kept as pending until confirmed. */
function auth_2fa_setup(): array
{
    $user = require_user();
    $secret = base32_encode(random_bytes(20));
    db()->prepare('UPDATE users SET totp_pending = ? WHERE id = ?')->execute([$secret, $user['id']]);
    $label = rawurlencode('Kurozen Gear:' . $user['username']);
    return [
        'secret' => trim(chunk_split($secret, 4, ' ')),
        'uri' => "otpauth://totp/$label?secret=$secret&issuer=" . rawurlencode('Kurozen Gear') . '&digits=6&period=30',
    ];
}

/** Step 2: the first code from the app confirms it. Returns one-time backup codes, shown once. */
function auth_2fa_enable(): array
{
    $user = require_user();
    $row = user_row((int) $user['id']);
    $pending = $row['totp_pending'] ?? null;
    if (!is_string($pending) || $pending === '') {
        throw new HttpError(422, 'Önce kurulumu başlat.');
    }
    $step = totp_match($pending, preg_replace('/\D/', '', (string) (input()['code'] ?? '')) ?? '', null);
    if ($step === null) {
        throw new HttpError(422, 'Kod tutmadı. Uygulamadaki güncel 6 haneli kodu yaz; telefonun saati doğru olmalı.');
    }
    $codes = [];
    $hashes = [];
    for ($i = 0; $i < BACKUP_CODE_COUNT; $i++) {
        $code = strtoupper(bin2hex(random_bytes(5)));
        $codes[] = substr($code, 0, 5) . '-' . substr($code, 5);
        $hashes[] = password_hash($code, PASSWORD_DEFAULT);
    }
    // Bumping session_version signs out the user's other sessions; this one is renewed below.
    db()->prepare('UPDATE users SET totp_secret = ?, totp_pending = NULL, totp_last_step = ?, backup_codes = ?, session_version = session_version + 1 WHERE id = ?')
        ->execute([$pending, $step, json_encode($hashes), $user['id']]);
    $fresh = user_row((int) $user['id']);
    begin_session($fresh);
    audit('iki-adim-ac', 'user:' . $user['id'], (string) $user['username'], $fresh);
    return ['user' => public_user($fresh), 'backupCodes' => $codes];
}

/** Turning it off needs the current password. */
function auth_2fa_disable(): array
{
    $user = require_user();
    $row = user_row((int) $user['id']);
    if (!password_verify((string) (input()['password'] ?? ''), (string) $row['password_hash'])) {
        throw new HttpError(422, 'Şifre hatalı.');
    }
    db()->prepare('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_last_step = NULL, backup_codes = NULL WHERE id = ?')->execute([$user['id']]);
    audit('iki-adim-kapat', 'user:' . $user['id'], (string) $user['username']);
    return ['user' => public_user(user_row((int) $user['id']))];
}

/** After a correct password: no session yet, only a short-lived "code expected" mark in the PHP session. */
function begin_mfa(array $user): array
{
    start_session();
    session_regenerate_id(true);
    $_SESSION = ['mfa_uid' => (int) $user['id'], 'mfa_until' => time() + MFA_TICKET_SECONDS, 'mfa_tries' => 0];
    return ['twoFactor' => true];
}

/** Second step of sign-in: a code from the app, or one of the backup codes (each works once). */
function auth_2fa_verify(): array
{
    start_session();
    $uid = $_SESSION['mfa_uid'] ?? null;
    if (!is_int($uid) || time() > (int) ($_SESSION['mfa_until'] ?? 0)) {
        $_SESSION = [];
        throw new HttpError(401, 'Süre doldu. Kullanıcı adı ve şifrenle yeniden giriş yap.');
    }
    if ((int) $_SESSION['mfa_tries'] >= MFA_MAX_TRIES) {
        $_SESSION = [];
        throw new HttpError(429, 'Çok fazla hatalı kod. Kullanıcı adı ve şifrenle yeniden giriş yap.');
    }
    $_SESSION['mfa_tries'] = (int) $_SESSION['mfa_tries'] + 1;
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM users WHERE id = ? FOR UPDATE');
        $stmt->execute([$uid]);
        $user = $stmt->fetch();
        if (!$user || !(int) $user['active'] || empty($user['totp_secret'])) {
            throw new HttpError(401, 'Kullanıcı adı ve şifrenle yeniden giriş yap.');
        }
        $since = gmdate('Y-m-d H:i:s', time() - LOGIN_WINDOW_MINUTES * 60);
        $failed = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE success = 0 AND username = ? AND attempted_at > ?');
        $failed->execute([(string) $user['username'], $since]);
        if ((int) $failed->fetchColumn() >= LOGIN_MAX_FAILURES) {
            $_SESSION = [];
            throw new HttpError(429, 'Çok fazla hatalı deneme. ' . LOGIN_WINDOW_MINUTES . ' dakika sonra tekrar dene.');
        }
        $raw = strtoupper(trim((string) (input()['code'] ?? '')));
        $digits = preg_replace('/\D/', '', $raw) ?? '';
        $ok = false;
        $step = strlen($digits) === TOTP_DIGITS && strlen($raw) <= 7
            ? totp_match((string) $user['totp_secret'], $digits, $user['totp_last_step'] === null ? null : (int) $user['totp_last_step'])
            : null;
        if ($step !== null) {
            $pdo->prepare('UPDATE users SET totp_last_step = ? WHERE id = ?')->execute([$step, $uid]);
            $ok = true;
        } else {
            $backup = preg_replace('/[^0-9A-F]/', '', $raw) ?? '';
            $hashes = json_decode((string) ($user['backup_codes'] ?? '[]'), true) ?: [];
            foreach ($hashes as $index => $hash) {
                if (strlen($backup) === 10 && is_string($hash) && password_verify($backup, $hash)) {
                    unset($hashes[$index]);
                    $pdo->prepare('UPDATE users SET backup_codes = ? WHERE id = ?')->execute([json_encode(array_values($hashes)), $uid]);
                    $ok = true;
                    audit('yedek-kod-kullanildi', 'user:' . $uid, count($hashes) . ' yedek kod kaldı', $user);
                    break;
                }
            }
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if (!$ok) {
        // Wrong codes count as failed sign-ins of the account, so starting over with the password (a new ticket)
        // does not give unlimited guesses: the usual lockout of auth_login applies across tickets.
        $pdo->prepare('INSERT INTO login_attempts (ip_hash, username, success, attempted_at) VALUES (?, ?, 0, ?)')
            ->execute([private_hash('ip', client_ip()), (string) $user['username'], now_utc()]);
        $left = MFA_MAX_TRIES - (int) $_SESSION['mfa_tries'];
        throw new HttpError(422, $left > 0 ? "Kod hatalı. $left deneme hakkın kaldı." : 'Kod hatalı. Yeniden giriş yap.');
    }
    $pdo->prepare('UPDATE users SET last_login_at = ? WHERE id = ?')->execute([now_utc(), $uid]);
    begin_session($user);
    audit('giris', 'user:' . $uid, 'iki adımlı', $user);
    return ['user' => public_user($user)];
}

/** Another admin removes two-step sign-in from an account (lost phone). Never one's own. */
function users_reset_2fa(): array
{
    $actor = require_user();
    $target = target_user();
    $id = (int) $target['id'];
    if ($id === (int) $actor['id']) {
        throw new HttpError(422, 'Kendi hesabının iki adımlı girişini Güvenlik kutusundan kapatabilirsin.');
    }
    db()->prepare('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_last_step = NULL, backup_codes = NULL, session_version = session_version + 1 WHERE id = ?')
        ->execute([$id]);
    audit('iki-adim-sifirla', 'user:' . $id, (string) $target['username']);
    return users_list();
}

/* --------------------------------- Backup -------------------------------- */

/**
 * All listings, offers, requests, interests and device costs as JSON, after re-entering the password. Photos are not
 * included (cPanel backups cover the database as a whole). Each download is logged.
 */
function admin_backup(): array
{
    $user = require_user();
    $row = user_row((int) $user['id']);
    rate_limit('backup', 10, 3600);
    if (!password_verify((string) (input()['password'] ?? ''), (string) $row['password_hash'])) {
        throw new HttpError(422, 'Şifre hatalı.');
    }
    $records = [];
    foreach (db()->query('SELECT kind, data, version, updated_at FROM records ORDER BY kind, id') as $record) {
        $records[$record['kind']][] = json_decode((string) $record['data'], true);
    }
    audit('yedek-indir', '', array_sum(array_map('count', $records)) . ' kayıt');
    return [
        'backup' => [
            'format' => 'kurozen-backup',
            'version' => 1,
            'createdAt' => gmdate('Y-m-d\TH:i:s\Z'),
            'createdBy' => (string) $user['username'],
            'note' => 'Kişisel veri içerir. Güvenli bir yerde sakla, paylaşma. Fotoğraflar dahil değildir.',
            'listings' => $records['listing'] ?? [],
            'offers' => $records['offer'] ?? [],
            'requests' => $records['request'] ?? [],
            'interests' => $records['interest'] ?? [],
            'costs' => array_map('cost_out', db()->query('SELECT * FROM listing_costs ORDER BY listing_id')->fetchAll()),
        ],
    ];
}
