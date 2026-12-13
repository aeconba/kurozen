<?php
declare(strict_types=1);

/*
 * Outgoing SMS (NetGSM). Off until config.php has the details and the panel switch is on:
 *
 *   'sms' => ['provider' => 'netgsm', 'usercode' => '…', 'password' => '…', 'header' => 'KUROZEN'],
 *
 * E-mail is in mailer.php, the texts in messages.php, and which event goes out on which channel in events.php.
 *
 * Every attempt is written to the notifications table (purpose, hashed target, result), never the text,
 * so login codes are not stored anywhere. Daily and hourly caps stop a fault or an attack from running up
 * an SMS bill or flooding inboxes.
 */

const SMS_DAILY_LIMIT_DEFAULT = 300;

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

/** The panel's limit, else config.php's, else the default. */
function sms_daily_limit(): int
{
    $stored = setting('sms_daily_limit');
    if ($stored !== null && ctype_digit($stored) && (int) $stored > 0) {
        return (int) $stored;
    }
    $configured = sms_config()['daily_limit'] ?? null;
    return is_int($configured) && $configured > 0 ? $configured : SMS_DAILY_LIMIT_DEFAULT;
}

/** SMS goes only to Turkish mobile numbers (5xx xxx xx xx); the provider is a Turkish operator. */
function sms_reachable(?string $phone): bool
{
    return is_string($phone) && preg_match('/^5\d{9}$/', $phone) === 1;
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
    if (notifications_since('sms', 86400) >= sms_daily_limit()) {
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

function panel_url(string $path): string
{
    $base = config()['site_url'] ?? 'https://kurozen.tr';
    return rtrim(is_string($base) && str_starts_with($base, 'https://') ? $base : 'https://kurozen.tr', '/') . $path;
}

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

/** Latest send results per record, for the admin panel ("SMS gönderildi 14:02"). */
function recent_notifications(): array
{
    $rows = db()->query("SELECT channel, purpose, record_ref, status, detail, created_at FROM notifications
        WHERE record_ref IS NOT NULL ORDER BY id DESC LIMIT 300")->fetchAll();
    return array_map('notification_view', $rows);
}

function notification_view(array $row): array
{
    return [
        'channel' => $row['channel'],
        'purpose' => $row['purpose'],
        'record' => $row['record_ref'],
        'status' => $row['status'],
        'detail' => (string) $row['detail'],
        'at' => gmdate('Y-m-d\TH:i:s\Z', strtotime($row['created_at'] . ' UTC')),
    ];
}

/* -------------------------------- Settings ------------------------------- */

const GOOGLE_REVIEW_HOSTS = ['google.com', 'www.google.com', 'search.google.com', 'maps.google.com', 'g.page', 'maps.app.goo.gl'];

/** GET admin/settings: contact links, channel status, limits, event switches and the latest 50 sends. */
function admin_settings_get(): array
{
    require_user();
    return settings_view();
}

function settings_view(): array
{
    $events = [];
    foreach (NOTIFY_EVENTS as $key => [$label, $audience]) {
        $events[] = ['key' => $key, 'label' => $label, 'audience' => $audience, 'sms' => event_channel_on($key, 'sms'), 'mail' => event_channel_on($key, 'mail')];
    }
    $log = db()->query('SELECT channel, purpose, record_ref, status, detail, created_at FROM notifications ORDER BY id DESC LIMIT 50')->fetchAll();
    return [
        'contact' => ['whatsapp' => setting('contact_whatsapp'), 'googleReview' => setting('contact_google_review')],
        'sms' => sms_status(),
        'mail' => mail_status(),
        'limits' => ['smsDaily' => sms_daily_limit(), 'mailHourly' => mail_hourly_limit()],
        'meeting' => meeting_settings(),
        'events' => $events,
        'log' => array_map('notification_view', $log),
    ];
}

/** A Google review link: https on a Google host, no user, password or port, at most 300 characters. */
function valid_google_review(string $url): bool
{
    if (strlen($url) > 300 || !str_starts_with($url, 'https://') || preg_match('/[\s<>"\\\\\x00-\x1f\x7f]/', $url) === 1) {
        return false;
    }
    $parts = parse_url($url);
    return is_array($parts) && ($parts['scheme'] ?? '') === 'https' && !isset($parts['user']) && !isset($parts['pass']) && !isset($parts['port'])
        && in_array(strtolower((string) ($parts['host'] ?? '')), GOOGLE_REVIEW_HOSTS, true);
}

/**
 * POST admin/settings {contact?, limits?, events?}: everything is checked first and then saved together, so a
 * bad value never leaves half a change behind.
 */
function admin_settings_save(): array
{
    require_user();
    $in = input();
    $writes = [];
    $deletes = [];
    $contact = $in['contact'] ?? null;
    if ($contact !== null) {
        if (!is_array($contact)) {
            throw new HttpError(400, 'Geçersiz istek.');
        }
        if (array_key_exists('whatsapp', $contact)) {
            $number = is_string($contact['whatsapp']) ? trim($contact['whatsapp']) : null;
            if ($number === null || ($number !== '' && preg_match('/^905\d{9}$/', $number) !== 1)) {
                throw new HttpError(422, 'WhatsApp numarasını 905xxxxxxxxx biçiminde yaz.');
            }
            $number === '' ? $deletes[] = 'contact_whatsapp' : $writes['contact_whatsapp'] = $number;
        }
        if (array_key_exists('googleReview', $contact)) {
            $url = is_string($contact['googleReview']) ? trim($contact['googleReview']) : null;
            if ($url === null || ($url !== '' && !valid_google_review($url))) {
                throw new HttpError(422, 'Google bağlantısı google.com, g.page ya da maps.app.goo.gl adresi olmalı.');
            }
            $url === '' ? $deletes[] = 'contact_google_review' : $writes['contact_google_review'] = $url;
        }
    }
    $limits = $in['limits'] ?? null;
    if ($limits !== null) {
        if (!is_array($limits)) {
            throw new HttpError(400, 'Geçersiz istek.');
        }
        foreach (['smsDaily' => ['sms_daily_limit', 5000, 'Günlük SMS sınırı 1 ile 5000 arasında olmalı.'], 'mailHourly' => ['mail_hourly_limit', 1000, 'Saatlik e-posta sınırı 1 ile 1000 arasında olmalı.']] as $key => [$name, $max, $message]) {
            if (!array_key_exists($key, $limits)) {
                continue;
            }
            $value = $limits[$key];
            if (!is_int($value) || $value < 1 || $value > $max) {
                throw new HttpError(422, $message);
            }
            $writes[$name] = (string) $value;
        }
    }
    $meeting = $in['meeting'] ?? null;
    if ($meeting !== null) {
        $json = clean_meeting($meeting);
        $json === null ? $deletes[] = 'meeting' : $writes['meeting'] = $json;
    }
    $events = $in['events'] ?? null;
    if ($events !== null) {
        if (!is_array($events)) {
            throw new HttpError(400, 'Geçersiz istek.');
        }
        foreach ($events as $event => $channels) {
            if (!is_string($event) || !isset(NOTIFY_EVENTS[$event]) || !is_array($channels)) {
                throw new HttpError(422, 'Bilinmeyen bildirim olayı.');
            }
            foreach ($channels as $channel => $on) {
                if (!in_array($channel, ['sms', 'mail'], true) || !is_bool($on)) {
                    throw new HttpError(422, 'Bildirim anahtarı açık ya da kapalı olmalı.');
                }
                $writes["notify.$event.$channel"] = $on ? '1' : '0';
            }
        }
    }
    $pdo = db();
    $save = $pdo->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)');
    $drop = $pdo->prepare('DELETE FROM settings WHERE name = ?');
    $pdo->beginTransaction();
    try {
        foreach ($writes as $name => $value) {
            $save->execute([$name, $value]);
        }
        foreach ($deletes as $name) {
            $drop->execute([$name]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if ($contact !== null) {
        audit('ayar-iletisim');
    }
    if ($meeting !== null) {
        audit('ayar-bulusma');
    }
    if ($limits !== null || $events !== null) {
        audit('ayar-bildirim', '', implode(', ', array_keys(array_filter($writes, static fn (string $name): bool => !str_starts_with($name, 'contact_') && $name !== 'meeting', ARRAY_FILTER_USE_KEY))));
    }
    return settings_view();
}

/** POST admin/mail-test: a test e-mail to the signed-in admin's own address. */
function admin_mail_test(): array
{
    $user = require_user();
    if (!mail_configured()) {
        throw new HttpError(422, 'E-posta ayarlı değil. config.php içindeki mail bölümünü doldur.');
    }
    $email = (string) ($user['email'] ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new HttpError(422, 'Önce Kullanıcılar sayfasından profiline e-posta ekle.');
    }
    rate_limit('mail-test', 10, 3600);
    $text = "Merhaba,\n\nBu, Kurozen Gear yönetim panelinden gönderilen bir test e-postası. Bunu görüyorsan e-posta ayarların çalışıyor.\n\nİsteyen: " . $user['display_name'];
    $sent = send_email('mail-test', null, $email, 'Test e-postası: Kurozen Gear', $text, mail_html($text, null, null, ADMIN_MAIL_FOOTER));
    audit('eposta-test', '', $sent ? 'gönderildi' : 'gönderilemedi');
    return ['sent' => $sent];
}
