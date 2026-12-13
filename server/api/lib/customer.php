<?php
declare(strict_types=1);

/*
 * Customer sign-in by SMS code (only when SMS is configured). A verified customer gets a 30-day cookie and
 * sees their offers and part requests from any device; without SMS the site keeps working with per-record
 * keys and tracking links, as before.
 */

const OTP_TTL_SECONDS = 300;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;
const CUSTOMER_SESSION_DAYS = 30;
const CUSTOMER_COOKIE = 'kz_customer';

function otp_hash(string $phone, string $code): string
{
    return private_hash('otp', $phone, $code);
}

/** POST customer/otp/send {phone}: texts a 6-digit code. Limited per number, per visitor and per day. */
function customer_otp_send(): array
{
    if (!sms_enabled()) {
        throw new HttpError(503, 'SMS ile giriş şu an kullanılamıyor.');
    }
    $phone = valid_phone(input()['phone'] ?? null);
    if (!sms_reachable($phone)) {
        throw new HttpError(422, 'SMS ile giriş şimdilik yalnızca Türkiye cep telefonu numaralarında çalışıyor.');
    }
    turnstile_check();

    $pdo = db();
    $stmt = $pdo->prepare('SELECT sent_at FROM otp_codes WHERE phone = ?');
    $stmt->execute([$phone]);
    $sentAt = $stmt->fetchColumn();
    if (is_string($sentAt) && strtotime($sentAt . ' UTC') > time() - OTP_RESEND_SECONDS) {
        throw new HttpError(429, 'Yeni kodu bir dakika sonra isteyebilirsin.');
    }
    // Per number: 5 codes an hour. Per visitor: 10 an hour (rate_limit counts the visitor's IP).
    $count = $pdo->prepare("SELECT COUNT(*) FROM notifications WHERE channel = 'sms' AND purpose = 'login' AND target_hash = ? AND created_at > ?");
    $count->execute([private_hash('notify', $phone), gmdate('Y-m-d H:i:s', time() - 3600)]);
    if ((int) $count->fetchColumn() >= 5) {
        throw new HttpError(429, 'Bu numaraya çok fazla kod gönderildi. Bir saat sonra tekrar dene.');
    }
    rate_limit('otp', 10, 3600);

    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $now = time();
    $pdo->prepare('REPLACE INTO otp_codes (phone, code_hash, attempts, sent_at, expires_at) VALUES (?, ?, 0, ?, ?)')
        ->execute([$phone, otp_hash($phone, $code), gmdate('Y-m-d H:i:s', $now), gmdate('Y-m-d H:i:s', $now + OTP_TTL_SECONDS)]);
    $sent = send_sms($phone, "Kurozen Gear giriş kodun: $code. Kodu kimseyle paylaşma; ekibimiz kodunu asla sormaz.", 'login');
    if (!$sent) {
        $pdo->prepare('DELETE FROM otp_codes WHERE phone = ?')->execute([$phone]);
        throw new HttpError(502, 'Kod gönderilemedi. Biraz sonra tekrar dene.');
    }
    return ['expiresIn' => OTP_TTL_SECONDS, 'resendIn' => OTP_RESEND_SECONDS, 'attempts' => OTP_MAX_ATTEMPTS];
}

/**
 * POST customer/otp/verify {phone, code}. Five wrong tries cancel the code. A correct code is used up at once,
 * so it cannot be replayed, and signs the customer in.
 */
function customer_otp_verify(): array
{
    $in = input();
    $phone = valid_phone($in['phone'] ?? null);
    $code = is_string($in['code'] ?? null) ? $in['code'] : '';
    if (!preg_match('/^\d{6}$/', $code)) {
        throw new HttpError(422, 'Kod 6 haneli olmalı.');
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM otp_codes WHERE phone = ? FOR UPDATE');
        $stmt->execute([$phone]);
        $row = $stmt->fetch();
        if (!$row) {
            $pdo->commit();
            return ['result' => 'none'];
        }
        if (strtotime($row['expires_at'] . ' UTC') < time()) {
            $pdo->prepare('DELETE FROM otp_codes WHERE phone = ?')->execute([$phone]);
            $pdo->commit();
            return ['result' => 'expired'];
        }
        if (!hash_equals($row['code_hash'], otp_hash($phone, $code))) {
            $attempts = (int) $row['attempts'] + 1;
            if ($attempts >= OTP_MAX_ATTEMPTS) {
                $pdo->prepare('DELETE FROM otp_codes WHERE phone = ?')->execute([$phone]);
                $pdo->commit();
                return ['result' => 'locked'];
            }
            $pdo->prepare('UPDATE otp_codes SET attempts = ? WHERE phone = ?')->execute([$attempts, $phone]);
            $pdo->commit();
            return ['result' => 'wrong', 'attemptsLeft' => OTP_MAX_ATTEMPTS - $attempts];
        }
        $pdo->prepare('DELETE FROM otp_codes WHERE phone = ?')->execute([$phone]);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    start_customer_session($phone);
    return ['result' => 'ok', 'phone' => $phone];
}

function start_customer_session(string $phone): void
{
    $token = random_key();
    $expires = time() + CUSTOMER_SESSION_DAYS * 86400;
    $pdo = db();
    $pdo->prepare('INSERT INTO customer_sessions (token_hash, phone, created_at, expires_at) VALUES (?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $phone, now_utc(), gmdate('Y-m-d H:i:s', $expires)]);
    if (random_int(1, 20) === 1) {
        $pdo->prepare('DELETE FROM customer_sessions WHERE expires_at < ?')->execute([now_utc()]);
        $pdo->prepare('DELETE FROM otp_codes WHERE expires_at < ?')->execute([now_utc()]);
    }
    set_customer_cookie($token, $expires);
}

function set_customer_cookie(string $value, int $expires): void
{
    setcookie(CUSTOMER_COOKIE, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => (bool) (config()['secure_cookies'] ?? true),
        'httponly' => true,
        // Lax so the session is there when the customer opens the link in an SMS.
        'samesite' => 'Lax',
    ]);
}

/** The signed-in customer's phone, or null. */
function current_customer(): ?string
{
    static $phone = false;
    if ($phone !== false) {
        return $phone;
    }
    $token = $_COOKIE[CUSTOMER_COOKIE] ?? null;
    $phone = null;
    if (is_string($token) && $token !== '' && strlen($token) <= 100) {
        $stmt = db()->prepare('SELECT phone FROM customer_sessions WHERE token_hash = ? AND expires_at > ?');
        $stmt->execute([hash('sha256', $token), now_utc()]);
        $found = $stmt->fetchColumn();
        $phone = is_string($found) ? $found : null;
    }
    return $phone;
}

function customer_logout(): array
{
    $token = $_COOKIE[CUSTOMER_COOKIE] ?? null;
    if (is_string($token) && $token !== '') {
        db()->prepare('DELETE FROM customer_sessions WHERE token_hash = ?')->execute([hash('sha256', $token)]);
    }
    set_customer_cookie('', time() - 3600);
    return ['ok' => true];
}

/** GET auth/config: what this install offers (sign-in, contact links, customer e-mail), for the public site. */
function site_config(): array
{
    return [
        'sms' => sms_enabled(),
        'turnstile' => turnstile_site_key(),
        'whatsapp' => setting('contact_whatsapp'),
        'googleReview' => setting('contact_google_review'),
        'mail' => customer_mail_enabled(),
        'meeting' => meeting_settings(),
    ];
}

/** True when the signed-in customer owns the record (by the number they verified). */
function customer_owns(array $row): bool
{
    $phone = current_customer();
    return $phone !== null && isset($row['owner']) && hash_equals((string) $row['owner'], $phone);
}

/** A customer's record by key or, when signed in, by ownership. */
function customer_record_access(string $kind, mixed $id, mixed $key, bool $lock = false): array
{
    $id = record_id($id);
    if (key_matches($kind, $id, $key)) {
        $row = fetch_record($kind, $id, $lock);
    } else {
        $row = fetch_record($kind, $id, $lock);
        if ($row !== null && !customer_owns($row)) {
            $row = null;
        }
    }
    if ($row === null) {
        throw new HttpError(404, 'Kayıt bulunamadı ya da bağlantı geçersiz.');
    }
    return $row;
}

/** What a customer sees of their part request: no admin fields. */
function customer_request_view(array $request): array
{
    return array_intersect_key($request, array_flip(['id', 'part', 'category', 'maxBudget', 'note', 'name', 'phone', 'createdAt']));
}

/**
 * POST customer/records {offers, requests, interests, builds: [{id, key}]}: everything this
 * customer may see — records whose keys this browser holds, plus, when signed in, every record of their verified number.
 */
function customer_records(): array
{
    $in = input();
    $phone = current_customer();
    $result = ['customer' => $phone];
    $kinds = [
        'offer' => ['offers', 'missingOffers', 'seller_view'],
        'request' => ['requests', 'missingRequests', 'customer_request_view'],
        'interest' => ['interests', 'missingInterests', 'customer_interest_view'],
        'build-request' => ['builds', 'missingBuilds', 'customer_build_view'],
    ];
    foreach ($kinds as $kind => [$plural, $missing, $view]) {
        $result[$plural] = [];
        $result[$missing] = [];
        $items = $in[$plural] ?? [];
        if (!is_array($items) || count($items) > 50) {
            throw new HttpError(400, 'Geçersiz istek.');
        }
        $seen = [];
        foreach ($items as $item) {
            $id = is_array($item) && is_string($item['id'] ?? null) ? $item['id'] : '';
            try {
                $row = customer_record($kind, $id, $item['key'] ?? null);
                $seen[$row['id']] = true;
                $result[$plural][] = $view(decode_record($row));
            } catch (HttpError) {
                $result[$missing][] = $id;
            }
        }
        if ($phone !== null) {
            $stmt = db()->prepare('SELECT * FROM records WHERE kind = ? AND owner = ? ORDER BY created_at DESC LIMIT 100');
            $stmt->execute([$kind, $phone]);
            foreach ($stmt as $row) {
                if (!isset($seen[$row['id']])) {
                    $result[$plural][] = $view(decode_record($row));
                }
            }
        }
    }
    return $result;
}

/* ------------------------------- Turnstile ------------------------------- */

/*
 * Cloudflare Turnstile (optional) on public forms: 'turnstile' => ['site_key' => '…', 'secret' => '…'] in
 * config.php. Without it the forms rely on the per-visitor limits alone.
 */

function turnstile_site_key(): ?string
{
    $key = config()['turnstile']['site_key'] ?? null;
    $secret = config()['turnstile']['secret'] ?? null;
    return is_string($key) && $key !== '' && is_string($secret) && $secret !== '' ? $key : null;
}

function turnstile_check(): void
{
    if (turnstile_site_key() === null) {
        return;
    }
    $token = input()['turnstile'] ?? null;
    if (!is_string($token) || $token === '' || strlen($token) > 2048) {
        throw new HttpError(422, 'Robot olmadığını doğrulayamadık. Sayfayı yenileyip tekrar dene.');
    }
    $body = http_build_query(['secret' => config()['turnstile']['secret'], 'response' => $token, 'remoteip' => client_ip()]);
    [, $response] = http_post('https://challenges.cloudflare.com/turnstile/v0/siteverify', $body, ['Content-Type: application/x-www-form-urlencoded']);
    $result = is_string($response) ? json_decode($response, true) : null;
    if (!is_array($result) || ($result['success'] ?? false) !== true) {
        throw new HttpError(422, 'Robot olmadığını doğrulayamadık. Sayfayı yenileyip tekrar dene.');
    }
}
