<?php
declare(strict_types=1);

/*
 * Customer accounts. Sign-up asks for a name, an e-mail address and a contact number; a 6-digit code goes to the
 * address and the account exists once the code is confirmed. Every later sign-in is a fresh code to the same
 * address (no passwords). The number is only for reaching the customer about a sale: it is never texted a code.
 *
 * The answers never tell a visitor whether an address has an account: sign-up with a known address sends a
 * sign-in code, and sign-in with an unknown address sends a mail that points to sign-up.
 */

const ACCOUNT_CODE_TTL = 600;
const ACCOUNT_CODE_RESEND = 60;
const ACCOUNT_CODE_ATTEMPTS = 5;
const ACCOUNT_CODES_PER_HOUR = 5;
const CUSTOMER_SESSION_DAYS = 30;
const CUSTOMER_COOKIE = 'kz_customer';

/** Accounts need e-mail: the codes travel by mail. */
function accounts_enabled(): bool
{
    return mail_configured();
}

/**
 * Interests, part and system requests, price alerts and favourites are for members: while accounts are on (mail is
 * set up), a visitor who is not signed in is refused before the request is read.
 */
function require_member(string $message): void
{
    if (current_customer() === null && accounts_enabled()) {
        throw new HttpError(401, $message);
    }
}

function require_accounts(): void
{
    if (!accounts_enabled()) {
        throw new HttpError(503, 'Hesap sistemi şu an kullanılamıyor.');
    }
}

/** A Turkish mobile number as typed ("0532 111 22 33", "+90 532…") or an international one ("+49…"), normalised. */
function loose_phone(mixed $value): string
{
    $raw = is_string($value) ? preg_replace('/[\s().-]/', '', $value) : '';
    if (preg_match('/^(?:\+90|0090|90)?0?(5\d{9})$/', (string) $raw, $match) === 1) {
        return $match[1];
    }
    return valid_phone($raw);
}

function account_name(mixed $value): string
{
    $name = text_field(['name' => $value], 'name', 80, true, 'Ad soyad');
    if (mb_strlen($name) < 3 || !str_contains($name, ' ')) {
        throw new HttpError(422, 'Adını ve soyadını yaz.');
    }
    return $name;
}

function account_code_hash(string $email, string $code): string
{
    return private_hash('account-code', $email, $code);
}

function customer_by_email(string $email): ?array
{
    $stmt = db()->prepare('SELECT * FROM customers WHERE email = ?');
    $stmt->execute([$email]);
    return $stmt->fetch() ?: null;
}

/**
 * Stores a new code for the address and mails it (or, for sign-in without an account, the sign-up pointer).
 * Limited to one code a minute and 5 an hour per address, and 20 an hour per visitor.
 */
function issue_account_code(string $email, string $purpose, ?array $payload): array
{
    $pdo = db();
    $stmt = $pdo->prepare('SELECT sent_at, purpose FROM email_codes WHERE email = ?');
    $stmt->execute([$email]);
    $last = $stmt->fetch() ?: null;
    // The "no account" mail points to sign-up, so it does not hold back the sign-up code that follows it; the hourly
    // limits below still apply.
    $paused = $last !== null && !($last['purpose'] === 'none' && $purpose !== 'none');
    if ($paused && strtotime($last['sent_at'] . ' UTC') > time() - ACCOUNT_CODE_RESEND) {
        throw new HttpError(429, 'Yeni kodu bir dakika sonra isteyebilirsin.');
    }
    $target = private_hash('notify', $email);
    $count = $pdo->prepare("SELECT COUNT(*) FROM notifications WHERE channel = 'mail' AND purpose IN ('account-code', 'account-none') AND target_hash = ? AND created_at > ?");
    $count->execute([$target, gmdate('Y-m-d H:i:s', time() - 3600)]);
    if ((int) $count->fetchColumn() >= ACCOUNT_CODES_PER_HOUR) {
        throw new HttpError(429, 'Bu adrese çok fazla kod gönderildi. Bir saat sonra tekrar dene.');
    }
    rate_limit('account-code', 20, 3600);

    $now = time();
    if ($purpose === 'none') {
        // No account: nothing to confirm. A placeholder row keeps the one-a-minute pause for this address.
        $pdo->prepare('REPLACE INTO email_codes (email, code_hash, purpose, payload, attempts, sent_at, expires_at) VALUES (?, ?, ?, NULL, ?, ?, ?)')
            ->execute([$email, str_repeat('0', 64), 'none', ACCOUNT_CODE_ATTEMPTS, gmdate('Y-m-d H:i:s', $now), gmdate('Y-m-d H:i:s', $now)]);
        $message = account_missing_message(panel_url('/kayit/'));
        $sent = send_email('account-none', null, $email, $message['subject'], $message['text'], mail_html($message['mail']));
    } else {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $pdo->prepare('REPLACE INTO email_codes (email, code_hash, purpose, payload, attempts, sent_at, expires_at) VALUES (?, ?, ?, ?, 0, ?, ?)')
            ->execute([
                $email, account_code_hash($email, $code), $purpose, $payload === null ? null : json_encode($payload, JSON_UNESCAPED_UNICODE),
                gmdate('Y-m-d H:i:s', $now), gmdate('Y-m-d H:i:s', $now + ACCOUNT_CODE_TTL),
            ]);
        $message = account_code_message($code, $purpose, intdiv(ACCOUNT_CODE_TTL, 60));
        $sent = send_email('account-code', null, $email, $message['subject'], $message['text'], mail_html($message['mail']));
    }
    if (!$sent) {
        $pdo->prepare('DELETE FROM email_codes WHERE email = ?')->execute([$email]);
        throw new HttpError(502, 'E-posta gönderilemedi. Biraz sonra tekrar dene.');
    }
    return ['status' => 'sent', 'expiresIn' => ACCOUNT_CODE_TTL, 'resendIn' => ACCOUNT_CODE_RESEND, 'attempts' => ACCOUNT_CODE_ATTEMPTS];
}

/**
 * Checks $code against the pending code of $email inside the caller's transaction. Wrong tries count and the fifth
 * cancels the code; a right one is used up. Codes of another purpose read as no code at all, so a deletion code never
 * signs anyone in and a sign-in code never deletes an account.
 *
 * @param list<string> $purposes
 * @return array{result: 'ok'|'none'|'expired'|'locked'|'wrong', row?: array, attemptsLeft?: int}
 */
function take_email_code(PDO $pdo, string $email, string $code, array $purposes): array
{
    $stmt = $pdo->prepare('SELECT * FROM email_codes WHERE email = ? FOR UPDATE');
    $stmt->execute([$email]);
    $row = $stmt->fetch();
    $delete = $pdo->prepare('DELETE FROM email_codes WHERE email = ?');
    if (!$row || !in_array($row['purpose'], $purposes, true)) {
        return ['result' => 'none'];
    }
    if (strtotime($row['expires_at'] . ' UTC') < time()) {
        $delete->execute([$email]);
        return ['result' => 'expired'];
    }
    if (!hash_equals($row['code_hash'], account_code_hash($email, $code))) {
        $attempts = (int) $row['attempts'] + 1;
        if ($attempts >= ACCOUNT_CODE_ATTEMPTS) {
            $delete->execute([$email]);
            return ['result' => 'locked'];
        }
        $pdo->prepare('UPDATE email_codes SET attempts = ? WHERE email = ?')->execute([$attempts, $email]);
        return ['result' => 'wrong', 'attemptsLeft' => ACCOUNT_CODE_ATTEMPTS - $attempts];
    }
    $delete->execute([$email]);
    return ['result' => 'ok', 'row' => $row];
}

/** POST customer/delete-code {}: e-mails the signed-in customer a code that confirms deleting the account. */
function customer_delete_code(): array
{
    require_accounts();
    $customer = current_customer() ?? throw new HttpError(401, 'Önce giriş yap.');
    return issue_account_code((string) $customer['email'], 'delete', null);
}

/** POST customer/delete {code}: with the right deletion code, deletes the signed-in account for good. */
function customer_delete(): array
{
    require_accounts();
    $customer = current_customer() ?? throw new HttpError(401, 'Önce giriş yap.');
    $code = is_string(input()['code'] ?? null) ? input()['code'] : '';
    if (!preg_match('/^\d{6}$/', $code)) {
        throw new HttpError(422, 'Kod 6 haneli olmalı.');
    }
    rate_limit('account-verify', 60, 3600);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $check = take_email_code($pdo, (string) $customer['email'], $code, ['delete']);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if ($check['result'] !== 'ok') {
        return array_diff_key($check, ['row' => true]);
    }
    delete_customer($customer);
    set_customer_cookie('', time() - 3600);
    audit('customer-delete', 'c:' . $customer['id'], 'Müşteri hesabını kendisi sildi');
    notify_event('admin-customer-deleted', 'customer:' . $customer['id'], [], ['link' => panel_url('/yonetim/musteriler/')]);
    return ['result' => 'deleted'];
}

/**
 * Deletes an account for good. Its name, address, number, sessions, alerts and e-mail links go; its offers, interests
 * and requests stay as the shop's records, with "Silinmiş müşteri" for the name and no number. Only the id and dates
 * remain in `customers`, so the admin list can count deleted accounts.
 */
function delete_customer(array $customer): void
{
    $pdo = db();
    $id = (int) $customer['id'];
    $owner = 'c:' . $id;
    $pdo->beginTransaction();
    try {
        // Reviews, blog and news comments and reactions are the customer's own: they go with the account.
        $pdo->prepare("DELETE FROM records WHERE kind IN ('review', 'post-comment', 'post-like', 'news-comment', 'news-reaction', 'pc-build') AND owner = ?")->execute([$owner]);
        // Unanswered questions go too; answered ones stay on the listing (they never showed a name) as the shop's answers.
        $pdo->prepare("DELETE FROM records WHERE kind = 'listing-question' AND owner = ? AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data, '$.answer')), '') = ''")->execute([$owner]);
        $rows = $pdo->prepare('SELECT * FROM records WHERE owner = ? FOR UPDATE');
        $rows->execute([$owner]);
        foreach ($rows->fetchAll() as $row) {
            $data = decode_record($row);
            foreach (['name' => 'Silinmiş müşteri', 'phone' => '', 'ownerPhone' => '', 'email' => ''] as $field => $blank) {
                if (array_key_exists($field, $data)) {
                    $data[$field] = $blank;
                }
            }
            write_record((string) $row['kind'], (string) $row['id'], $data, $row);
        }
        $pdo->prepare('UPDATE records SET owner = NULL WHERE owner = ?')->execute([$owner]);
        $pdo->prepare('DELETE FROM price_alerts WHERE customer_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM customer_sessions WHERE customer_id = ?')->execute([$id]);
        $email = (string) ($customer['email'] ?? '');
        if ($email !== '') {
            $pdo->prepare('DELETE FROM email_codes WHERE email = ?')->execute([$email]);
            $contact = $pdo->prepare('SELECT id FROM contacts WHERE email = ?');
            $contact->execute([$email]);
            $contactId = $contact->fetchColumn();
            if ($contactId !== false) {
                foreach (['record_contacts', 'contact_tokens', 'contact_devices'] as $table) {
                    $pdo->prepare("DELETE FROM `$table` WHERE contact_id = ?")->execute([$contactId]);
                }
                $pdo->prepare('DELETE FROM contacts WHERE id = ?')->execute([$contactId]);
            }
        }
        $pdo->prepare("UPDATE customers SET email = NULL, name = '', phone = '', last_ip_hash = NULL, newsletter_at = NULL, deleted_at = ? WHERE id = ?")
            ->execute([now_utc(), $id]);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
}

/** POST customer/register {name, email, phone, terms, turnstile?} */
function customer_register(): array
{
    require_accounts();
    $in = input();
    $name = account_name($in['name'] ?? null);
    $email = normalize_email($in['email'] ?? null) ?? throw new HttpError(422, 'Geçerli bir e-posta adresi yaz.');
    $phone = loose_phone($in['phone'] ?? null);
    if (($in['terms'] ?? false) !== true) {
        throw new HttpError(422, 'Devam etmek için kullanım koşullarını kabul etmelisin.');
    }
    refuse_banned($email, $phone);
    turnstile_check();
    // A known address gets a sign-in code; its name and number stay as they are.
    if (customer_by_email($email) !== null) {
        return issue_account_code($email, 'login', null);
    }
    return issue_account_code($email, 'register', ['name' => $name, 'phone' => $phone]);
}

/** POST customer/login {email, turnstile?} */
function customer_login(): array
{
    require_accounts();
    $email = normalize_email(input()['email'] ?? null) ?? throw new HttpError(422, 'Geçerli bir e-posta adresi yaz.');
    refuse_banned($email, null);
    turnstile_check();
    return issue_account_code($email, customer_by_email($email) === null ? 'none' : 'login', null);
}

/**
 * POST customer/verify {email, code}. Five wrong tries cancel the code; a correct one is used up at once and
 * signs the customer in (creating the account after a sign-up).
 */
function customer_verify(): array
{
    require_accounts();
    $in = input();
    $email = normalize_email($in['email'] ?? null) ?? throw new HttpError(422, 'Geçerli bir e-posta adresi yaz.');
    refuse_banned($email, null);
    $code = is_string($in['code'] ?? null) ? $in['code'] : '';
    if (!preg_match('/^\d{6}$/', $code)) {
        throw new HttpError(422, 'Kod 6 haneli olmalı.');
    }
    rate_limit('account-verify', 60, 3600);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $check = take_email_code($pdo, $email, $code, ['register', 'login']);
        if ($check['result'] !== 'ok') {
            $pdo->commit();
            return array_diff_key($check, ['row' => true]);
        }
        $row = $check['row'];
        $customer = customer_by_email($email);
        $created = false;
        if ($customer === null && $row['purpose'] === 'register') {
            $payload = json_decode((string) $row['payload'], true);
            // The number may have been banned after this code was mailed.
            refuse_banned(null, (string) ($payload['phone'] ?? ''));
            $pdo->prepare('INSERT INTO customers (email, name, phone, created_at) VALUES (?, ?, ?, ?)')
                ->execute([$email, (string) ($payload['name'] ?? ''), (string) ($payload['phone'] ?? ''), now_utc()]);
            $customer = customer_by_email($email);
            adopt_confirmed_records($customer);
            $created = true;
        }
        if ($customer === null) {
            $pdo->commit();
            return ['result' => 'none'];
        }
        adopt_sales($customer);
        $pdo->prepare('UPDATE customers SET last_login_at = ?, last_seen_at = ?, last_ip_hash = ? WHERE id = ?')->execute([now_utc(), now_utc(), private_hash('form', client_ip()), $customer['id']]);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    start_customer_session((int) $customer['id']);
    if ($created) {
        notify_event('admin-new-customer', 'customer:' . $customer['id'], [], ['link' => panel_url('/yonetim/musteriler/')]);
    }
    return ['result' => 'ok', 'customer' => customer_out($customer)];
}

/**
 * The account's address as a verified contact, so notifications reach it. The code proved the address, so no
 * extra verification link is needed.
 */
function account_contact(array $customer): int
{
    $contactId = contact_id_for((string) $customer['email']);
    db()->prepare('UPDATE contacts SET verified_at = COALESCE(verified_at, ?) WHERE id = ?')->execute([now_utc(), $contactId]);
    return $contactId;
}

/** Records left before the account, whose news the same address confirmed by the old link, join the account. */
function adopt_confirmed_records(array $customer): void
{
    $contactId = account_contact($customer);
    db()->prepare("UPDATE records r JOIN record_contacts rc ON rc.kind = r.kind AND rc.record_id = r.id
        SET r.owner = ? WHERE rc.contact_id = ? AND rc.confirmed_at IS NOT NULL AND r.owner IS NULL AND r.kind IN ('offer', 'request', 'interest', 'build-request')")
        ->execute(['c:' . $customer['id'], $contactId]);
    db()->prepare("UPDATE price_alerts a JOIN record_contacts rc ON rc.kind = 'alert' AND rc.record_id = a.id
        SET a.customer_id = ? WHERE rc.contact_id = ? AND rc.confirmed_at IS NOT NULL AND a.customer_id IS NULL")
        ->execute([$customer['id'], $contactId]);
}

/** What the customer sees of their account. notify is false after they stopped e-mails; newsletter is the blog opt-in. */
function customer_out(array $customer): array
{
    $stmt = db()->prepare('SELECT unsubscribed_at FROM contacts WHERE email = ?');
    $stmt->execute([$customer['email']]);
    $unsubscribed = $stmt->fetchColumn();
    return [
        'email' => (string) $customer['email'],
        'name' => (string) $customer['name'],
        'phone' => (string) $customer['phone'],
        'notify' => !is_string($unsubscribed),
        'newsletter' => is_string($customer['newsletter_at'] ?? null),
    ];
}

function start_customer_session(int $customerId): void
{
    $token = random_key();
    $expires = time() + CUSTOMER_SESSION_DAYS * 86400;
    $pdo = db();
    $pdo->prepare('INSERT INTO customer_sessions (token_hash, phone, customer_id, created_at, expires_at) VALUES (?, \'\', ?, ?, ?)')
        ->execute([hash('sha256', $token), $customerId, now_utc(), gmdate('Y-m-d H:i:s', $expires)]);
    if (random_int(1, 20) === 1) {
        $pdo->prepare('DELETE FROM customer_sessions WHERE expires_at < ?')->execute([now_utc()]);
        $pdo->prepare('DELETE FROM email_codes WHERE expires_at < ?')->execute([gmdate('Y-m-d H:i:s', time() - 3600)]);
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
        // Lax so the session is there when the customer opens a link from a notification mail.
        'samesite' => 'Lax',
    ]);
}

/** The signed-in customer's account row, or null. */
function current_customer(): ?array
{
    static $customer = false;
    if ($customer !== false) {
        return $customer;
    }
    $token = $_COOKIE[CUSTOMER_COOKIE] ?? null;
    $customer = null;
    if (is_string($token) && $token !== '' && strlen($token) <= 100) {
        $stmt = db()->prepare('SELECT c.* FROM customer_sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token_hash = ? AND s.expires_at > ? AND c.deleted_at IS NULL AND c.banned_at IS NULL');
        $stmt->execute([hash('sha256', $token), now_utc()]);
        $customer = $stmt->fetch() ?: null;
    }
    if ($customer !== null) {
        note_customer_seen($customer);
    }
    return $customer;
}

/** Keeps "last seen" and the hash of the last connection current, at most once a minute. */
function note_customer_seen(array $customer): void
{
    $seen = $customer['last_seen_at'] ?? null;
    $ipHash = private_hash('form', client_ip());
    if ($seen !== null && strtotime($seen . ' UTC') > time() - 60 && ($customer['last_ip_hash'] ?? null) === $ipHash) {
        return;
    }
    db()->prepare('UPDATE customers SET last_seen_at = ?, last_ip_hash = ? WHERE id = ?')->execute([now_utc(), $ipHash, $customer['id']]);
}

function refuse_banned(?string $email, ?string $phone): void
{
    if (is_banned($email, $phone)) {
        throw new HttpError(403, 'Bu bilgilerle kayıt ya da giriş yapılamıyor.');
    }
}

/** The owner value of the signed-in customer's records ("c:<id>"), or null. */
function current_owner(): ?string
{
    $customer = current_customer();
    return $customer === null ? null : 'c:' . $customer['id'];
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

/** GET customer/me */
function customer_me(): array
{
    $customer = current_customer();
    return ['customer' => $customer === null ? null : customer_out($customer)];
}

/**
 * POST customer/profile {name, phone, notify?, newsletter?}: the signed-in customer's name, contact number and (when
 * sent) the e-mail switch and the blog newsletter opt-in. The newsletter is only ever switched on by the member.
 */
function customer_profile(): array
{
    $customer = current_customer() ?? throw new HttpError(401, 'Giriş yapmalısın.');
    $in = input();
    $name = account_name($in['name'] ?? null);
    $phone = loose_phone($in['phone'] ?? null);
    if ($phone !== (string) $customer['phone'] && is_banned(null, $phone)) {
        throw new HttpError(403, 'Bu telefon numarası kullanılamıyor.');
    }
    db()->prepare('UPDATE customers SET name = ?, phone = ? WHERE id = ?')->execute([$name, $phone, $customer['id']]);
    if (is_bool($in['notify'] ?? null)) {
        db()->prepare('UPDATE contacts SET unsubscribed_at = ? WHERE id = ?')
            ->execute([$in['notify'] ? null : now_utc(), account_contact($customer)]);
    }
    if (is_bool($in['newsletter'] ?? null) && $in['newsletter'] !== is_string($customer['newsletter_at'] ?? null)) {
        $customer['newsletter_at'] = $in['newsletter'] ? now_utc() : null;
        db()->prepare('UPDATE customers SET newsletter_at = ? WHERE id = ?')->execute([$customer['newsletter_at'], $customer['id']]);
    }
    return ['customer' => customer_out(['name' => $name, 'phone' => $phone] + $customer)];
}

/**
 * Adds the record's e-mail: the signed-in customer's own address (no verification needed), otherwise the address
 * typed into the form through the verification link, as before accounts.
 */
function record_email(string $kind, string $id, array $in): array
{
    $customer = current_customer();
    if ($customer === null) {
        return attach_email($kind, $id, $in['email'] ?? null, $in['emailProof'] ?? null);
    }
    link_record($kind, $id, account_contact($customer), true);
    return ['status' => 'account'];
}

/** GET auth/config: what this install offers (accounts, contact links, customer e-mail), for the public site. */
function site_config(): array
{
    return [
        'sms' => sms_enabled(),
        'accounts' => accounts_enabled(),
        'turnstile' => turnstile_site_key(),
        'whatsapp' => setting('contact_whatsapp'),
        'googleReview' => setting('contact_google_review'),
        'mail' => customer_mail_enabled(),
        'meeting' => meeting_settings(),
    ];
}

/** True when the record belongs to the signed-in customer's account. */
function customer_owns(array $row): bool
{
    $owner = current_owner();
    return $owner !== null && isset($row['owner']) && hash_equals((string) $row['owner'], $owner);
}

/** A customer's record by key or, when signed in, by ownership. */
function customer_record_access(string $kind, mixed $id, mixed $key, bool $lock = false): array
{
    $id = record_id($id);
    $row = fetch_record($kind, $id, $lock);
    if ($row !== null && !key_matches($kind, $id, $key) && !customer_owns($row)) {
        $row = null;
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
 * POST customer/records {offers, requests, interests, builds: [{id, key}]}: everything this customer may see —
 * records whose keys this browser holds, plus, when signed in, every record of their account.
 */
function customer_records(): array
{
    $in = input();
    $customer = current_customer();
    $owner = current_owner();
    $result = ['customer' => $customer === null ? null : customer_out($customer), 'purchases' => customer_purchases($owner)];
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
        if ($owner !== null) {
            $stmt = db()->prepare('SELECT * FROM records WHERE kind = ? AND owner = ? ORDER BY created_at DESC LIMIT 100');
            $stmt->execute([$kind, $owner]);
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
