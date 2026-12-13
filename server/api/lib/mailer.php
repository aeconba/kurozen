<?php
declare(strict_types=1);

/*
 * Outgoing e-mail. Off until config.php has a "mail" section:
 *
 *   'mail' => ['transport' => 'mail', 'from' => 'bildirim@kurozen.tr']                    (the host's own mail)
 *   'mail' => ['transport' => 'smtp', 'host' => 'mail.kurozen.tr', 'port' => 465, 'secure' => 'ssl',
 *              'user' => 'bildirim@kurozen.tr', 'password' => '…', 'from' => 'bildirim@kurozen.tr']
 *
 * The SMTP password stays in config.php; it is never logged or shown in the panel.
 */

const MAIL_HOURLY_LIMIT = 60;
const MAIL_PLACEHOLDERS = ['SMTP-SIFRESI', 'SMTP-SUNUCUSU', 'SMTP-KULLANICI'];

function mail_config(): array
{
    $mail = config()['mail'] ?? [];
    return is_array($mail) ? $mail : [];
}

function mail_from(): ?string
{
    $from = mail_config()['from'] ?? null;
    return is_string($from) && filter_var($from, FILTER_VALIDATE_EMAIL) ? $from : null;
}

function mail_transport(): string
{
    $transport = mail_config()['transport'] ?? 'mail';
    return is_string($transport) ? $transport : '';
}

/** Ready to send: a valid sender and, for SMTP, a complete server entry (sample placeholders do not count). */
function mail_configured(): bool
{
    if (mail_from() === null) {
        return false;
    }
    $transport = mail_transport();
    if ($transport === 'mail') {
        return true;
    }
    if ($transport !== 'smtp') {
        return false;
    }
    $cfg = mail_config();
    $filled = static fn (mixed $value): bool => is_string($value) && trim($value) !== '' && !str_contains($value, '…')
        && !in_array($value, MAIL_PLACEHOLDERS, true);
    $secure = $cfg['secure'] ?? 'ssl';
    $local = in_array($cfg['host'] ?? '', ['127.0.0.1', 'localhost'], true);
    return $filled($cfg['host'] ?? null) && is_int($cfg['port'] ?? null) && $filled($cfg['user'] ?? null)
        && $filled($cfg['password'] ?? null) && (in_array($secure, ['ssl', 'tls'], true) || ($secure === 'none' && $local));
}

/** What the panel shows about e-mail. */
function mail_status(): array
{
    return [
        'configured' => mail_configured(),
        'transport' => mail_configured() ? mail_transport() : null,
        'from' => mail_from(),
        'customersOn' => setting('mail_customers') === '1',
        'changedBy' => setting('mail_customers_by'),
        'changedAt' => setting('mail_customers_at'),
    ];
}

/** Turns customer e-mails on or off from the panel. They can only be turned on when config.php has the mail details. */
function admin_mail_switch(): array
{
    $user = require_user();
    $on = (input()['on'] ?? null) === true;
    if ($on && !mail_configured()) {
        throw new HttpError(422, 'Önce config.php içine e-posta bilgilerini gir; ardından müşteri e-postaları açılabilir.');
    }
    $save = db()->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)');
    $save->execute(['mail_customers', $on ? '1' : '0']);
    $save->execute(['mail_customers_by', (string) $user['display_name']]);
    $save->execute(['mail_customers_at', gmdate('Y-m-d\TH:i:s\Z')]);
    audit($on ? 'eposta-ac' : 'eposta-kapat');
    return ['mail' => mail_status()];
}

/** Header values never carry line breaks, so nothing can add a header of its own. */
function mail_header_value(string $value): string
{
    return trim(str_replace(["\r", "\n"], ' ', $value));
}

/**
 * Builds a message: [headers, body]. With HTML it is multipart/alternative (text first), both parts base64, so
 * long lines and Turkish characters survive every relay.
 */
function mail_message(string $from, string $to, string $subject, string $text, ?string $html, array $headers): array
{
    $domain = substr(strrchr($from, '@') ?: '@kurozen.tr', 1);
    $lines = [
        'From: Kurozen Gear <' . mail_header_value($from) . '>',
        'To: <' . mail_header_value($to) . '>',
        'Reply-To: ' . mail_header_value($from),
        'Subject: ' . mb_encode_mimeheader(mail_header_value($subject), 'UTF-8', 'B', "\r\n"),
        'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000',
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . mail_header_value($domain) . '>',
        'MIME-Version: 1.0',
        'X-Auto-Response-Suppress: All',
    ];
    foreach ($headers as $name => $value) {
        if (is_string($name) && preg_match('/^[A-Za-z][A-Za-z0-9-]{0,40}$/', $name) && is_string($value)) {
            $lines[] = $name . ': ' . mail_header_value($value);
        }
    }
    $encode = static fn (string $content): string => rtrim(chunk_split(base64_encode($content), 76, "\r\n"));
    if ($html === null) {
        $lines[] = 'Content-Type: text/plain; charset=UTF-8';
        $lines[] = 'Content-Transfer-Encoding: base64';
        return [implode("\r\n", $lines), $encode($text)];
    }
    $boundary = 'kz-' . bin2hex(random_bytes(10));
    $lines[] = 'Content-Type: multipart/alternative; boundary="' . $boundary . '"';
    $body = implode("\r\n", [
        '--' . $boundary,
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        $encode($text),
        '--' . $boundary,
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        $encode($html),
        '--' . $boundary . '--',
    ]);
    return [implode("\r\n", $lines), $body];
}

/**
 * Minimal SMTP client: implicit TLS ("ssl", usually 465), STARTTLS ("tls", usually 587) or plain ("none", local
 * test servers only), AUTH LOGIN. Returns [accepted, detail]; the detail never includes the password.
 */
function smtp_deliver(array $cfg, string $from, string $to, string $headers, string $body): array
{
    $secure = $cfg['secure'] ?? 'ssl';
    $host = (string) $cfg['host'];
    $port = (int) $cfg['port'];
    $errno = 0;
    $errstr = '';
    $context = stream_context_create(['ssl' => ['peer_name' => $host, 'verify_peer' => true, 'verify_peer_name' => true]]);
    $socket = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . "$host:$port", $errno, $errstr, 10, STREAM_CLIENT_CONNECT, $context);
    if ($socket === false) {
        return [false, mb_substr("SMTP bağlantısı kurulamadı: $errstr", 0, 180)];
    }
    stream_set_timeout($socket, 10);
    $read = static function () use ($socket): array {
        $reply = '';
        while (($line = fgets($socket, 1024)) !== false) {
            $reply .= $line;
            if (strlen($line) < 4 || $line[3] !== '-') {
                break;
            }
        }
        return [(int) substr($reply, 0, 3), trim(strtok($reply, "\n") ?: '')];
    };
    $step = static function (?string $command, int $expect) use ($socket, $read): ?string {
        if ($command !== null) {
            fwrite($socket, $command . "\r\n");
        }
        [$code, $first] = $read();
        return $code === $expect ? null : "SMTP $code: " . mb_substr($first, 0, 150);
    };
    try {
        $ehlo = 'EHLO ' . (parse_url(panel_url('/'), PHP_URL_HOST) ?: 'kurozen.tr');
        $error = $step(null, 220) ?? $step($ehlo, 250);
        if ($error === null && $secure === 'tls') {
            $error = $step('STARTTLS', 220);
            if ($error === null && !stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                $error = 'SMTP: TLS başlatılamadı';
            }
            $error ??= $step($ehlo, 250);
        }
        $error ??= $step('AUTH LOGIN', 334)
            ?? $step(base64_encode((string) $cfg['user']), 334)
            ?? $step(base64_encode((string) $cfg['password']), 235)
            ?? $step('MAIL FROM:<' . mail_header_value($from) . '>', 250)
            ?? $step('RCPT TO:<' . mail_header_value($to) . '>', 250)
            ?? $step('DATA', 354);
        if ($error === null) {
            // Dot-stuffing: a line that starts with "." gets a second one.
            $data = preg_replace('/^\./m', '..', $headers . "\r\n\r\n" . $body);
            $error = $step($data . "\r\n.", 250);
        }
        @fwrite($socket, "QUIT\r\n");
        return $error === null ? [true, 'smtp'] : [false, $error];
    } finally {
        fclose($socket);
    }
}

/** Sends one message with the configured transport. Returns [accepted, detail]. */
function mail_deliver(string $to, string $subject, string $text, ?string $html = null, array $headers = []): array
{
    $from = mail_from();
    if ($from === null || !mail_configured() || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return [false, 'E-posta ayarlı değil'];
    }
    [$head, $body] = mail_message($from, $to, $subject, $text, $html, $headers);
    if (mail_transport() === 'smtp') {
        return smtp_deliver(mail_config(), $from, $to, $head, $body);
    }
    // PHP mail() takes To and Subject separately and adds them itself.
    $extra = implode("\r\n", array_filter(explode("\r\n", $head), static fn (string $line): bool => !preg_match('/^(To|Subject):/i', $line)));
    preg_match('/^Subject: (.*(?:\r\n[ \t].*)*)/m', $head, $subjectLine);
    $ok = @mail(mail_header_value($to), $subjectLine[1] ?? '', $body, $extra, '-f' . mail_header_value($from));
    return [$ok, $ok ? 'mail' : 'mail() başarısız'];
}

/** The panel's limit, else config.php's, else the default. */
function mail_hourly_limit(): int
{
    $stored = setting('mail_hourly_limit');
    if ($stored !== null && ctype_digit($stored) && (int) $stored > 0) {
        return (int) $stored;
    }
    $limit = mail_config()['hourly_limit'] ?? MAIL_HOURLY_LIMIT;
    return is_int($limit) && $limit > 0 ? $limit : MAIL_HOURLY_LIMIT;
}

/**
 * Sends one e-mail under the hourly cap and writes the attempt to the notifications table. A failure is logged
 * and returned as false, so a mail problem never breaks the action that triggered it.
 */
function send_email(string $purpose, ?string $recordRef, string $to, string $subject, string $text, ?string $html = null, array $headers = []): bool
{
    if (!mail_configured()) {
        return false;
    }
    // Sign-up and sign-in codes have their own limits (customer.php): a busy hour must not lock customers out.
    if (!in_array($purpose, ['account-code', 'account-none'], true) && notifications_since('mail', 3600, null) >= mail_hourly_limit()) {
        log_notification('mail', $purpose, $recordRef, $to, 'skipped', 'Saatlik e-posta sınırı doldu');
        return false;
    }
    try {
        [$ok, $detail] = mail_deliver($to, $subject, $text, $html, $headers);
    } catch (Throwable $error) {
        [$ok, $detail] = [false, 'Gönderim hatası'];
        error_log('[kurozen] e-posta gönderilemedi: ' . $error->getMessage());
    }
    log_notification('mail', $purpose, $recordRef, $to, $ok ? 'sent' : 'failed', $detail);
    return $ok;
}
