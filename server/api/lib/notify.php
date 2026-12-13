<?php
declare(strict_types=1);

/*
 * Outgoing SMS (NetGSM) and e-mail. Both are off until config.php turns them on:
 *
 *   'sms' => ['provider' => 'netgsm', 'usercode' => '…', 'password' => '…', 'header' => 'KUROZEN'],
 *   'mail' => ['from' => 'bildirim@kurozen.tr'],
 *
 * Every attempt is written to the notifications table (purpose, hashed target, result), never the text,
 * so login codes are not stored anywhere. Daily and hourly caps stop a fault or an attack from running up
 * an SMS bill or flooding inboxes.
 */

const SMS_DAILY_LIMIT_DEFAULT = 300;
const MAIL_HOURLY_LIMIT = 60;

function sms_config(): array
{
    $sms = config()['sms'] ?? [];
    return is_array($sms) ? $sms : [];
}

/**
 * SMS is used only when it is configured in config.php AND switched on in the admin panel (off by default),
 * so the site keeps working with plain number sign-in until NetGSM has been tested.
 */
function sms_enabled(): bool
{
    static $enabled = null;
    return $enabled ??= sms_configured() && setting('sms_on') === '1';
}

/** A provider is configured with its credentials and an approved sender name (not the sample placeholders). */
function sms_configured(): bool
{
    $sms = sms_config();
    $provider = $sms['provider'] ?? '';
    if ($provider === 'log') {
        // Test provider: writes messages to a local file. It only works under PHP's built-in test server,
        // so a leftover test setting can never accept logins on the live site.
        return PHP_SAPI === 'cli-server';
    }
    $filled = static fn (mixed $value): bool => is_string($value) && trim($value) !== '' && !str_contains($value, '…')
        && !in_array($value, ['NETGSM-KULLANICI-KODU', 'NETGSM-API-SIFRESI', 'ONAYLI-BASLIK'], true);
    return $provider === 'netgsm' && $filled($sms['usercode'] ?? null) && $filled($sms['password'] ?? null) && $filled($sms['header'] ?? null);
}

/** Admin panel: what the SMS switch shows. */
function sms_status(): array
{
    return [
        'configured' => sms_configured(),
        'on' => setting('sms_on') === '1',
        'changedBy' => setting('sms_on_by'),
        'changedAt' => setting('sms_on_at'),
    ];
}

/** Turns SMS on or off from the panel. It can only be turned on when config.php has the NetGSM details. */
function admin_sms_switch(): array
{
    $user = require_user();
    $on = (input()['on'] ?? null) === true;
    if ($on && !sms_configured()) {
        throw new HttpError(422, 'Önce config.php içine NetGSM bilgilerini gir; ardından SMS açılabilir.');
    }
    $save = db()->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)');
    $save->execute(['sms_on', $on ? '1' : '0']);
    $save->execute(['sms_on_by', (string) $user['display_name']]);
    $save->execute(['sms_on_at', gmdate('Y-m-d\TH:i:s\Z')]);
    audit($on ? 'sms-ac' : 'sms-kapat');
    return ['sms' => sms_status()];
}

/** SMS goes only to Turkish mobile numbers (5xx xxx xx xx); the provider is a Turkish operator. */
function sms_reachable(?string $phone): bool
{
    return is_string($phone) && preg_match('/^5\d{9}$/', $phone) === 1;
}

function mail_from(): ?string
{
    $from = config()['mail']['from'] ?? null;
    return is_string($from) && filter_var($from, FILTER_VALIDATE_EMAIL) ? $from : null;
}

function log_notification(string $channel, string $purpose, ?string $recordRef, string $target, string $status, string $detail = ''): void
{
    db()->prepare('INSERT INTO notifications (channel, purpose, record_ref, target_hash, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$channel, $purpose, $recordRef, private_hash('notify', $target), $status, mb_substr($detail, 0, 190), now_utc()]);
}

function notifications_since(string $channel, int $seconds, ?string $status = 'sent'): int
{
    $sql = 'SELECT COUNT(*) FROM notifications WHERE channel = ? AND created_at > ?' . ($status ? ' AND status = ?' : '');
    $stmt = db()->prepare($sql);
    $args = [$channel, gmdate('Y-m-d H:i:s', time() - $seconds)];
    if ($status) {
        $args[] = $status;
    }
    $stmt->execute($args);
    return (int) $stmt->fetchColumn();
}

/**
 * Sends one SMS. Returns true when the provider accepted it. Failures are logged and reported as false, so a
 * notification problem never breaks the action that triggered it (except login, which checks the result).
 */
function send_sms(string $phone, string $text, string $purpose, ?string $recordRef = null): bool
{
    if (!sms_enabled() || !sms_reachable($phone)) {
        return false;
    }
    $limit = (int) (sms_config()['daily_limit'] ?? SMS_DAILY_LIMIT_DEFAULT);
    if (notifications_since('sms', 86400) >= $limit) {
        log_notification('sms', $purpose, $recordRef, $phone, 'skipped', 'Günlük SMS sınırı doldu');
        return false;
    }
    $sms = sms_config();
    if (($sms['provider'] ?? '') === 'log') {
        $file = $sms['file'] ?? null;
        if (is_string($file) && $file !== '') {
            @file_put_contents($file, json_encode(['to' => $phone, 'purpose' => $purpose, 'text' => $text], JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
        } else {
            error_log("[sms-test] to=$phone purpose=$purpose text=$text");
        }
        log_notification('sms', $purpose, $recordRef, $phone, 'sent', 'test');
        return true;
    }
    [$ok, $detail] = netgsm_send($sms, $phone, $text, $purpose === 'login' && !empty($sms['otp_package']));
    log_notification('sms', $purpose, $recordRef, $phone, $ok ? 'sent' : 'failed', $detail);
    return $ok;
}

/**
 * NetGSM REST v2. Standard messages go to /sms/rest/v2/send; with an OTP package, login codes go to the faster
 * /sms/rest/v2/otp. Credentials are sent as HTTP Basic auth over TLS. Returns [accepted, detail].
 */
function netgsm_send(array $sms, string $phone, string $text, bool $otp): array
{
    $base = 'https://api.netgsm.com.tr/sms/rest/v2/';
    $body = $otp
        ? ['msgheader' => $sms['header'], 'msg' => $text, 'no' => $phone]
        : ['msgheader' => $sms['header'], 'encoding' => 'TR', 'iysfilter' => '0', 'messages' => [['msg' => $text, 'no' => $phone]]];
    [$status, $response] = http_post_json($base . ($otp ? 'otp' : 'send'), $body, (string) $sms['usercode'] . ':' . (string) $sms['password']);
    $decoded = json_decode($response, true);
    $code = is_array($decoded) ? (string) ($decoded['code'] ?? '') : '';
    if ($status === 200 && $code === '00') {
        return [true, 'jobid ' . (is_array($decoded) ? (string) ($decoded['jobid'] ?? '') : '')];
    }
    return [false, "HTTP $status, kod " . ($code !== '' ? $code : mb_substr(trim(strip_tags($response)), 0, 60))];
}

/** POSTs JSON with Basic auth; returns [HTTP status, body]. */
function http_post_json(string $url, array $body, string $credentials): array
{
    $json = (string) json_encode($body, JSON_UNESCAPED_UNICODE);
    return http_post($url, $json, ['Content-Type: application/json', 'Accept: application/json', 'Authorization: Basic ' . base64_encode($credentials)]);
}

/** POSTs a body over HTTPS only; returns [HTTP status, body]. Uses curl when available, else a stream. */
function http_post(string $url, string $json, array $headers): array
{
    if (!str_starts_with($url, 'https://')) {
        return [0, ''];
    }
    if (function_exists('curl_init')) {
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $json,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        ]);
        $response = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $error = curl_error($curl);
        curl_close($curl);
        return [$status, is_string($response) ? $response : $error];
    }
    $context = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => implode("\r\n", $headers),
        'content' => $json,
        'timeout' => 10,
        'ignore_errors' => true,
    ]]);
    $response = @file_get_contents($url, false, $context);
    $status = 0;
    foreach ($http_response_header ?? [] as $line) {
        if (preg_match('#^HTTP/\S+ (\d{3})#', $line, $m)) {
            $status = (int) $m[1];
        }
    }
    return [$status, is_string($response) ? $response : ''];
}

/* --------------------------------- E-mail -------------------------------- */

/**
 * Tells the admins who asked for it (an e-mail address and "notify" on in their profile) that something new
 * arrived. The mail names only the record (offer number, listing title): customer details stay in the panel.
 */
function notify_admins(string $purpose, string $subject, string $body, ?string $recordRef = null): void
{
    $from = mail_from();
    if ($from === null) {
        return;
    }
    try {
        $recipients = db()->query("SELECT email FROM users WHERE active = 1 AND notify = 1 AND email IS NOT NULL AND email <> ''")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($recipients as $email) {
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                continue;
            }
            if (notifications_since('mail', 3600, null) >= MAIL_HOURLY_LIMIT) {
                log_notification('mail', $purpose, $recordRef, $email, 'skipped', 'Saatlik e-posta sınırı doldu');
                continue;
            }
            $ok = send_mail($from, $email, $subject, $body);
            log_notification('mail', $purpose, $recordRef, $email, $ok ? 'sent' : 'failed');
        }
    } catch (Throwable $error) {
        error_log('[kurozen] e-posta bildirimi gönderilemedi: ' . $error->getMessage());
    }
}

function send_mail(string $from, string $to, string $subject, string $body): bool
{
    // Header values come from config and the database (validated addresses), never from visitors; line breaks
    // are stripped anyway so nothing can add headers.
    $clean = static fn (string $value): string => str_replace(["\r", "\n"], '', $value);
    $headers = implode("\r\n", [
        'From: Kurozen Gear <' . $clean($from) . '>',
        'Reply-To: ' . $clean($from),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
        'X-Auto-Response-Suppress: All',
    ]);
    $text = $body . "\n\n—\nBu e-posta Kurozen Gear yönetim panelinden otomatik gönderildi. Bildirimleri panelde"
        . " Kullanıcılar sayfasından kapatabilirsin.\n";
    return @mail($clean($to), mb_encode_mimeheader($clean($subject), 'UTF-8', 'B'), $text, $headers, '-f' . $clean($from));
}

function panel_url(string $path): string
{
    $base = config()['site_url'] ?? 'https://kurozen.tr';
    return rtrim(is_string($base) && str_starts_with($base, 'https://') ? $base : 'https://kurozen.tr', '/') . $path;
}

/* ----------------------------- Customer messages ------------------------- */

const OFFER_STATUS_TEXT = [
    'bilgi-bekleniyor' => 'senden ek bilgi bekliyoruz',
    'kabul-edildi' => 'kabul edildi',
    'reddedildi' => 'olumlu sonuçlanmadı',
    'teklif-verildi' => 'için fiyat teklifimiz hazır',
];

/** Collected during a change and sent after it is saved, so a slow SMS never holds a database lock. */
function queue_notification(callable $send): void
{
    $GLOBALS['kz_after_commit'][] = $send;
}

function flush_notifications(): void
{
    $queue = $GLOBALS['kz_after_commit'] ?? [];
    $GLOBALS['kz_after_commit'] = [];
    foreach ($queue as $send) {
        try {
            $send();
        } catch (Throwable $error) {
            error_log('[kurozen] bildirim gönderilemedi: ' . $error->getMessage());
        }
    }
}

/** SMS to the seller when an admin moves their offer to a status that needs their attention. */
function offer_status_sms(array $before, array $after): void
{
    $status = (string) ($after['status'] ?? '');
    // Only numbers confirmed with an SMS code get texts; older or unverified offers are skipped.
    if (($before['status'] ?? '') === $status || !isset(OFFER_STATUS_TEXT[$status]) || ($after['phoneVerified'] ?? false) !== true
        || !sms_reachable($after['ownerPhone'] ?? null)) {
        return;
    }
    $id = (string) $after['id'];
    $number = (string) ($after['number'] ?? '');
    $text = "Kurozen Gear: $number numaralı teklifin " . OFFER_STATUS_TEXT[$status] . '. Ayrıntılar: '
        . panel_url('/hesabim/teklif/?id=' . rawurlencode($id));
    $phone = (string) $after['ownerPhone'];
    queue_notification(static fn () => send_sms($phone, $text, 'offer-status', "offer:$id"));
}

/** Latest SMS result per record, for the admin panel ("SMS gönderildi 14:02"). */
function recent_notifications(): array
{
    $rows = db()->query("SELECT channel, purpose, record_ref, status, detail, created_at FROM notifications
        WHERE record_ref IS NOT NULL ORDER BY id DESC LIMIT 300")->fetchAll();
    return array_map(static fn (array $row): array => [
        'channel' => $row['channel'],
        'purpose' => $row['purpose'],
        'record' => $row['record_ref'],
        'status' => $row['status'],
        'detail' => (string) $row['detail'],
        'at' => gmdate('Y-m-d\TH:i:s\Z', strtotime($row['created_at'] . ' UTC')),
    ], $rows);
}
