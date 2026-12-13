<?php
declare(strict_types=1);

/*
 * Customer e-mail. A customer may add an address to an offer, part request or interest. Notifications reach it
 * only after the owner of the address clicked the link in a verification mail, and only for the records it was
 * confirmed for, so nobody can sign someone else up for news about records that are not theirs.
 *
 * A browser that confirmed an address keeps a proof (a random token; the database has only its hash). With it the
 * same browser can add the address to new records without another verification mail.
 */

const CONTACT_TOKEN_SECONDS = 86400;
const CONTACT_TOKENS_PER_HOUR = 3;
const CONTACT_LINK_KINDS = ['offer', 'request', 'interest', 'build-request'];

/** Customer e-mails go out only when e-mail is configured AND switched on in the panel (off by default). */
function customer_mail_enabled(): bool
{
    return mail_configured() && setting('mail_customers') === '1';
}

/** A lower-cased address, or null when the field was left empty. */
function normalize_email(mixed $value): ?string
{
    if ($value === null) {
        return null;
    }
    $email = is_string($value) ? mb_strtolower(trim($value)) : false;
    if ($email === '') {
        return null;
    }
    if ($email === false || strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new HttpError(422, 'Geçerli bir e-posta adresi yaz.');
    }
    return $email;
}

/**
 * Adds an address to a record that was just saved. With this browser's proof for the address it counts at once;
 * otherwise a verification mail goes out. At most 3 such mails reach one address in an hour, but the answer is
 * "pending" either way, so the form never tells a visitor anything about someone else's address.
 */
function attach_email(string $kind, string $id, mixed $email, mixed $proof): array
{
    $email = normalize_email($email);
    if ($email === null) {
        return ['status' => 'none'];
    }
    if (!customer_mail_enabled()) {
        return ['status' => 'off'];
    }
    $contactId = proof_contact($email, $proof);
    if ($contactId !== null) {
        link_record($kind, $id, $contactId, true);
        resubscribe($contactId);
        return ['status' => 'confirmed'];
    }
    $contactId = contact_id_for($email);
    link_record($kind, $id, $contactId, false);
    try {
        rate_limit('contact', 20, 3600);
        issue_verification($contactId, $email, $kind, $id);
    } catch (HttpError $error) {
        // Past the visitor's limit the record stays saved; only the verification mail is skipped.
        if ($error->status !== 429) {
            throw $error;
        }
    }
    return ['status' => 'pending'];
}

/** The verified contact this browser's proof belongs to, if the proof is for this address. */
function proof_contact(string $email, mixed $proof): ?int
{
    if (!is_string($proof) || preg_match('/^[a-f0-9]{64}$/', $proof) !== 1) {
        return null;
    }
    $stmt = db()->prepare('SELECT c.id FROM contact_devices d JOIN contacts c ON c.id = d.contact_id
        WHERE d.token_hash = ? AND c.email = ? AND c.verified_at IS NOT NULL');
    $stmt->execute([hash('sha256', $proof), $email]);
    $id = $stmt->fetchColumn();
    return $id === false ? null : (int) $id;
}

function contact_id_for(string $email): int
{
    $pdo = db();
    $pdo->prepare('INSERT IGNORE INTO contacts (email, created_at) VALUES (?, ?)')->execute([$email, now_utc()]);
    $stmt = $pdo->prepare('SELECT id FROM contacts WHERE email = ?');
    $stmt->execute([$email]);
    return (int) $stmt->fetchColumn();
}

function link_record(string $kind, string $id, int $contactId, bool $confirmed): void
{
    $now = now_utc();
    db()->prepare('INSERT INTO record_contacts (kind, record_id, contact_id, confirmed_at, created_at) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE confirmed_at = COALESCE(confirmed_at, VALUES(confirmed_at))')
        ->execute([$kind, $id, $contactId, $confirmed ? $now : null, $now]);
}

/** Adding the address to a record again is a fresh request for news, so an earlier unsubscribe is lifted. */
function resubscribe(int $contactId): void
{
    db()->prepare('UPDATE contacts SET unsubscribed_at = NULL WHERE id = ?')->execute([$contactId]);
}

/** Queues a verification mail with a single-use link, unless this address already got 3 in the last hour. */
function issue_verification(int $contactId, string $email, ?string $kind, ?string $id): void
{
    $pdo = db();
    $recent = $pdo->prepare('SELECT COUNT(*) FROM contact_tokens WHERE contact_id = ? AND created_at > ?');
    $recent->execute([$contactId, gmdate('Y-m-d H:i:s', time() - 3600)]);
    if ((int) $recent->fetchColumn() >= CONTACT_TOKENS_PER_HOUR) {
        return;
    }
    $token = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO contact_tokens (token_hash, contact_id, kind, record_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $contactId, $kind, $id, gmdate('Y-m-d H:i:s', time() + CONTACT_TOKEN_SECONDS), now_utc()]);
    if (random_int(1, 50) === 1) {
        $pdo->prepare('DELETE FROM contact_tokens WHERE expires_at < ?')->execute([gmdate('Y-m-d H:i:s', time() - 7 * 86400)]);
    }
    $url = panel_url('/e-posta/?t=' . $token);
    $message = verification_message($url);
    $recordRef = $kind === null ? null : "$kind:$id";
    queue_notification(static fn () => send_email('email-verify', $recordRef, $email, $message['subject'], $message['text'], mail_html($message['text'], $url, null, '', 'Adresimi doğrula')));
}

/** POST contacts/confirm {t}: the link from the verification mail. Gives this browser a proof for the address. */
function contacts_confirm(): array
{
    rate_limit('contact-confirm', 30, 3600);
    $gone = static fn (): HttpError => new HttpError(410, 'Bu bağlantı kullanılmış ya da süresi dolmuş. Formu yeniden gönderebilirsin.');
    $token = input()['t'] ?? null;
    if (!is_string($token) || preg_match('/^[a-f0-9]{64}$/', $token) !== 1) {
        throw $gone();
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT t.token_hash, t.contact_id, t.kind, t.record_id, t.expires_at, t.used_at, c.email
            FROM contact_tokens t JOIN contacts c ON c.id = t.contact_id WHERE t.token_hash = ? FOR UPDATE');
        $stmt->execute([hash('sha256', $token)]);
        $row = $stmt->fetch();
        if (!$row || $row['used_at'] !== null || strtotime($row['expires_at'] . ' UTC') < time()) {
            throw $gone();
        }
        $now = now_utc();
        $contactId = (int) $row['contact_id'];
        $pdo->prepare('UPDATE contact_tokens SET used_at = ? WHERE token_hash = ?')->execute([$now, $row['token_hash']]);
        $pdo->prepare('UPDATE contacts SET verified_at = COALESCE(verified_at, ?), unsubscribed_at = NULL WHERE id = ?')->execute([$now, $contactId]);
        if ($row['kind'] !== null) {
            $pdo->prepare('UPDATE record_contacts SET confirmed_at = COALESCE(confirmed_at, ?) WHERE kind = ? AND record_id = ? AND contact_id = ?')
                ->execute([$now, $row['kind'], $row['record_id'], $contactId]);
        }
        $proof = bin2hex(random_bytes(32));
        $pdo->prepare('INSERT INTO contact_devices (token_hash, contact_id, created_at) VALUES (?, ?, ?)')->execute([hash('sha256', $proof), $contactId, $now]);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['email' => (string) $row['email'], 'proof' => $proof];
}

/** POST contacts/start {email}: a verification mail that is not tied to a record (Hesabım). */
function contacts_start(): array
{
    $email = normalize_email(input()['email'] ?? null) ?? throw new HttpError(422, 'Geçerli bir e-posta adresi yaz.');
    if (!customer_mail_enabled()) {
        throw new HttpError(422, 'E-posta bildirimleri şu an kapalı.');
    }
    rate_limit('contact', 20, 3600);
    turnstile_check();
    issue_verification(contact_id_for($email), $email, null, null);
    return ['status' => 'pending'];
}

/** POST contacts/link {email, proof, items: [{kind, id, key}]}: adds a verified address to records this browser holds. */
function contacts_link(): array
{
    $in = input();
    $email = normalize_email($in['email'] ?? null) ?? throw new HttpError(422, 'Geçerli bir e-posta adresi yaz.');
    $contactId = proof_contact($email, $in['proof'] ?? null)
        ?? throw new HttpError(403, 'Bu adres bu tarayıcıda doğrulanmamış. Adresini yeniden doğrula.');
    $items = $in['items'] ?? null;
    if (!is_array($items) || $items === [] || count($items) > 50) {
        throw new HttpError(400, 'Geçersiz istek.');
    }
    $targets = [];
    foreach ($items as $item) {
        $kind = is_array($item) ? ($item['kind'] ?? null) : null;
        if (!in_array($kind, CONTACT_LINK_KINDS, true)) {
            throw new HttpError(400, 'Geçersiz istek.');
        }
        $row = customer_record_access($kind, $item['id'] ?? null, $item['key'] ?? null);
        $targets["$kind:{$row['id']}"] = [$kind, (string) $row['id']];
    }
    foreach ($targets as [$kind, $id]) {
        link_record($kind, $id, $contactId, true);
    }
    resubscribe($contactId);
    return ['linked' => count($targets)];
}

/** POST contacts/unsubscribe {iptal} (the link in a notification mail) or {email, proof}: stops every customer mail. */
function contacts_unsubscribe(): array
{
    $in = input();
    $contactId = null;
    $code = $in['iptal'] ?? null;
    if (is_string($code) && preg_match('/^(\d{1,10})\.([a-f0-9]{64})$/', $code, $match) === 1
        && hash_equals(private_hash('unsub', $match[1]), $match[2])) {
        $contactId = (int) $match[1];
    } elseif (is_string($in['email'] ?? null) && filter_var(mb_strtolower(trim($in['email'])), FILTER_VALIDATE_EMAIL)) {
        $contactId = proof_contact(mb_strtolower(trim($in['email'])), $in['proof'] ?? null);
    }
    if ($contactId === null) {
        throw new HttpError(403, 'Bu iptal bağlantısı geçersiz.');
    }
    db()->prepare('UPDATE contacts SET unsubscribed_at = COALESCE(unsubscribed_at, ?) WHERE id = ?')->execute([now_utc(), $contactId]);
    return ['ok' => true];
}

/** Addresses that get news about a record: confirmed for it, verified, and not unsubscribed. */
function record_emails(string $kind, string $id): array
{
    $stmt = db()->prepare('SELECT c.id, c.email FROM record_contacts rc JOIN contacts c ON c.id = rc.contact_id
        WHERE rc.kind = ? AND rc.record_id = ? AND rc.confirmed_at IS NOT NULL AND c.verified_at IS NOT NULL AND c.unsubscribed_at IS NULL');
    $stmt->execute([$kind, $id]);
    return array_map(static fn (array $row): array => ['id' => (int) $row['id'], 'email' => (string) $row['email']], $stmt->fetchAll());
}

/** The link in every customer mail that stops all customer mails to that address. */
function unsubscribe_url(int $contactId): string
{
    return panel_url('/e-posta/?iptal=' . $contactId . '.' . private_hash('unsub', (string) $contactId));
}
