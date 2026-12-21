<?php
declare(strict_types=1);

/*
 * Sales: one private record per sold listing ("sale"), with the buyer, the delivery checklist and the Kurozen
 * warranty. When the buyer has an account (or opens one later with the same address) the sale is theirs: they see
 * it under "Satın aldıklarım", confirm the delivery, report a problem and leave a review.
 */

const SALE_CHECKLIST = ['shown', 'reportReviewed', 'warrantyExplained'];
/** The thank-you mail goes only for deliveries in the last 30 days. */
const SALE_THANKS_UNTIL_DAYS = 30;

/** A YYYY-MM-DD date that is not in the future (one day of slack for time zones). */
function sale_date(mixed $value, string $what): string
{
    $text = is_string($value) ? $value : '';
    $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', $text) ? DateTimeImmutable::createFromFormat('!Y-m-d', $text, new DateTimeZone('UTC')) : false;
    if ($date === false || $date->format('Y-m-d') !== $text || $date->getTimestamp() > time() + 86400) {
        throw new HttpError(422, "$what geçerli bir tarih olmalı (ileri tarih olamaz).");
    }
    return $text;
}

function add_days(string $date, int $days): string
{
    return (new DateTimeImmutable($date, new DateTimeZone('UTC')))->modify("+$days days")->format('Y-m-d');
}

/** Next sale number of the year: KZ-S-2026-0001. */
function next_sale_number(): string
{
    $year = gmdate('Y');
    $stmt = db()->prepare("SELECT COUNT(*) FROM records WHERE kind = 'sale' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.number')) LIKE ?");
    $stmt->execute(["KZ-S-$year-%"]);
    return sprintf('KZ-S-%s-%04d', $year, (int) $stmt->fetchColumn() + 1);
}

/** The owner value for a buyer's address, when it belongs to an account. */
function buyer_owner(?string $email): ?string
{
    if ($email === null) {
        return null;
    }
    $customer = customer_by_email($email);
    return $customer === null ? null : 'c:' . $customer['id'];
}

/**
 * What the admin sees of a sale. A sale that joined no account, whose phone is an account's number, suggests that
 * account; the admin links it by using its address (numbers are not verified, so nothing is linked on its own).
 */
function admin_sale_view(array $sale, ?string $owner): array
{
    $view = $sale + ['customer' => $owner !== null];
    $phone = (string) ($sale['phone'] ?? '');
    if ($owner === null && $phone !== '') {
        $stmt = db()->prepare('SELECT name, email FROM customers WHERE phone = ? AND email IS NOT NULL AND deleted_at IS NULL LIMIT 2');
        $stmt->execute([$phone]);
        $matches = $stmt->fetchAll();
        if (count($matches) === 1 && $matches[0]['email'] !== ($sale['email'] ?? '')) {
            $view['suggestion'] = ['name' => (string) $matches[0]['name'], 'email' => (string) $matches[0]['email']];
        }
    }
    return $view;
}

/** "13.01.2027" for a YYYY-MM-DD date. */
function day_tr(string $date): string
{
    return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m) === 1 ? "$m[3].$m[2].$m[1]" : $date;
}

/** The buyer's address as a contact the thank-you mail may go to, or null when mail is off or they unsubscribed. */
function sale_thanks_contact(?string $email): ?array
{
    if ($email === null || !event_channel_on('sale-thanks', 'mail') || !customer_mail_enabled()) {
        return null;
    }
    $contactId = contact_id_for($email);
    $stmt = db()->prepare('SELECT unsubscribed_at FROM contacts WHERE id = ?');
    $stmt->execute([$contactId]);
    return $stmt->fetchColumn() === null ? ['id' => $contactId, 'email' => $email] : null;
}

/**
 * The thank-you mail, sent once to each address a sale is saved with: it asks for a review, and asks a buyer
 * without an account to open one with that address (the sale then joins it).
 */
function send_sale_thanks(array $sale, ?string $owner, array $contact): void
{
    // Hesabım opens the review form of this purchase straight away.
    $review = '/hesabim/?yorum=' . rawurlencode((string) $sale['id']) . '#satin-aldiklarim';
    $link = $owner !== null ? panel_url($review) : panel_url('/kayit/?sonra=' . rawurlencode($review));
    $target = sale_target($sale) + ['contacts' => [$contact]];
    // array_merge, not sale_vars' "+": the link here replaces the usual one.
    notify_event('sale-thanks', 'sale:' . $sale['id'], $target, array_merge(sale_vars($sale), [
        'link' => $link,
        'warrantyUntil' => ($sale['warrantyUntil'] ?? null) === null ? '' : day_tr((string) $sale['warrantyUntil']),
        'account' => $owner !== null,
        'email' => (string) $sale['email'],
    ]));
}

/**
 * POST admin/sale {listingId, name, phone, email?, price, deliveredAt, warrantyDays, checklist, accessories?, note?}:
 * records (or updates) the sale of a listing. The number, the buyer's confirmation and the follow-up stay.
 */
function admin_sale_save(): array
{
    require_user();
    $in = input();
    $listingId = record_id($in['listingId'] ?? null);
    $listingRow = fetch_record('listing', $listingId);
    if ($listingRow === null) {
        throw new HttpError(404, 'İlan bulunamadı.');
    }
    $listing = decode_record($listingRow);
    $name = text_field($in, 'name', 80, true, 'Alıcının adı');
    // Optional: a sale can be written down without a number, and a deleted account's sale has none.
    $phone = trim(is_string($in['phone'] ?? null) ? $in['phone'] : '') === '' ? '' : loose_phone($in['phone']);
    $email = null;
    if (is_string($in['email'] ?? null) && trim($in['email']) !== '') {
        $email = normalize_email($in['email']) ?? throw new HttpError(422, 'E-posta adresi geçersiz.');
    }
    $price = $in['price'] ?? null;
    if (!is_int($price) || $price < 0 || $price > 10_000_000) {
        throw new HttpError(422, 'Satış fiyatı geçersiz.');
    }
    $warrantyDays = $in['warrantyDays'] ?? null;
    if (!is_int($warrantyDays) || $warrantyDays < 0 || $warrantyDays > 365) {
        throw new HttpError(422, 'Garanti süresi 0 ile 365 gün arasında olmalı.');
    }
    $deliveredAt = sale_date($in['deliveredAt'] ?? null, 'Teslim tarihi');
    $checklist = [];
    foreach (SALE_CHECKLIST as $key) {
        $checklist[$key] = ($in['checklist'][$key] ?? false) === true;
    }

    $id = 's-' . $listingId;
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $current = fetch_record('sale', $id, true);
        $before = $current === null ? [] : decode_record($current);
        $now = iso_now();
        $sale = [
            'id' => $id,
            'number' => $before['number'] ?? next_sale_number(),
            'listingId' => $listingId,
            'listingTitle' => (string) ($listing['title'] ?? ''),
            'price' => $price,
            'deliveredAt' => $deliveredAt,
            'warrantyDays' => $warrantyDays,
            'warrantyUntil' => $warrantyDays > 0 ? add_days($deliveredAt, $warrantyDays) : null,
            'name' => $name,
            'phone' => $phone,
            'email' => $email ?? '',
            'checklist' => $checklist,
            'accessories' => text_field($in, 'accessories', 200),
            'note' => text_field($in, 'note', 500),
            'confirmedAt' => $before['confirmedAt'] ?? null,
            'followupAt' => $before['followupAt'] ?? null,
            // When the thank-you mail went to this address; a changed address gets its own.
            'thanksAt' => ($before['email'] ?? null) === ($email ?? '') ? ($before['thanksAt'] ?? null) : null,
            'createdAt' => $before['createdAt'] ?? $now,
            'updatedAt' => $now,
        ];
        // A sale keeps the account it joined, unless the admin changed the buyer's address.
        $owner = ($before['email'] ?? null) === $sale['email'] && $current !== null && $current['owner'] !== null
            ? (string) $current['owner']
            : buyer_owner($email);
        // Old deliveries written down later (or edited after this mail existed) are not thanked months on.
        $recent = $deliveredAt >= gmdate('Y-m-d', time() - SALE_THANKS_UNTIL_DAYS * 86400);
        $thanksTo = $sale['thanksAt'] === null && $recent ? sale_thanks_contact($email) : null;
        if ($thanksTo !== null) {
            $sale['thanksAt'] = $now;
        }
        write_record('sale', $id, $sale, $current, $owner);
        if ($current !== null && $owner === null) {
            $pdo->prepare("UPDATE records SET owner = NULL WHERE kind = 'sale' AND id = ?")->execute([$id]);
        }
        $pdo->prepare("DELETE FROM record_contacts WHERE kind = 'sale' AND record_id = ?")->execute([$id]);
        if ($email !== null) {
            link_record('sale', $id, $owner !== null ? account_contact(customer_by_email($email)) : contact_id_for($email), $owner !== null);
        }
        audit('sale-save', 'sale:' . $id, $sale['number'] . ' · ' . $sale['listingTitle']);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if ($thanksTo !== null) {
        send_sale_thanks($sale, $owner, $thanksTo);
    }
    return ['sale' => admin_sale_view($sale, $owner)];
}

/** GET admin/sale&listingId= */
function admin_sale_get(): array
{
    require_user();
    $row = fetch_record('sale', 's-' . record_id($_GET['listingId'] ?? null));
    return ['sale' => $row === null ? null : admin_sale_view(decode_record($row), $row['owner'])];
}

/** GET admin/sales: every sale, newest first. */
function admin_sales(): array
{
    require_user();
    $rows = db()->query("SELECT * FROM records WHERE kind = 'sale' ORDER BY created_at DESC LIMIT 500")->fetchAll();
    return ['sales' => array_map(static fn (array $row): array => admin_sale_view(decode_record($row), $row['owner']), $rows)];
}

/** What the buyer sees of their purchase: no admin note, no stored contact details. */
function purchase_view(array $sale): array
{
    return array_intersect_key($sale, array_flip([
        'id', 'number', 'listingId', 'listingTitle', 'price', 'deliveredAt', 'warrantyDays', 'warrantyUntil',
        'checklist', 'accessories', 'confirmedAt',
    ]));
}

/** The signed-in customer's purchases, newest first. */
function customer_purchases(?string $owner): array
{
    if ($owner === null) {
        return [];
    }
    $stmt = db()->prepare("SELECT * FROM records WHERE kind = 'sale' AND owner = ? ORDER BY created_at DESC LIMIT 100");
    $stmt->execute([$owner]);
    return array_map(static fn (array $row): array => purchase_view(decode_record($row)) + [
        'issues' => array_map('issue_view', sale_issues((string) $row['id'])),
        'review' => ($review = review_of_sale((string) $row['id'])) === null ? null : customer_review_view($review),
    ], $stmt->fetchAll());
}

/** A sale of the signed-in customer, or 404. */
function owned_sale(mixed $id, bool $lock = false): array
{
    $owner = current_owner() ?? throw new HttpError(401, 'Giriş yapmalısın.');
    $row = fetch_record('sale', record_id($id), $lock);
    if ($row === null || $row['owner'] === null || !hash_equals((string) $row['owner'], $owner)) {
        throw new HttpError(404, 'Satış bulunamadı.');
    }
    return $row;
}

/** POST customer/sale/confirm {id}: "Teslim aldım, bilgiler doğru", once. */
function customer_sale_confirm(): array
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $row = owned_sale(input()['id'] ?? null, true);
        $sale = decode_record($row);
        $confirmed = ($sale['confirmedAt'] ?? null) === null;
        if ($confirmed) {
            $sale['confirmedAt'] = iso_now();
            write_record('sale', (string) $row['id'], $sale, $row, (string) $row['owner']);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if ($confirmed) {
        notify_event('admin-sale-confirmed', 'sale:' . $row['id'], [], [
            'number' => (string) ($sale['number'] ?? ''),
            'listingTitle' => (string) ($sale['listingTitle'] ?? ''),
            'link' => panel_url('/yonetim/satis/'),
        ]);
    }
    return ['purchase' => purchase_view($sale)];
}

/** Sales recorded with this address before the account existed join the account; the sign-in code proved the address. */
function adopt_sales(array $customer): void
{
    $contactId = account_contact($customer);
    db()->prepare("UPDATE records r JOIN record_contacts rc ON rc.kind = 'sale' AND rc.record_id = r.id
        SET r.owner = ? WHERE r.kind = 'sale' AND r.owner IS NULL AND rc.contact_id = ?")
        ->execute(['c:' . $customer['id'], $contactId]);
    db()->prepare("UPDATE record_contacts SET confirmed_at = COALESCE(confirmed_at, ?) WHERE kind = 'sale' AND contact_id = ?")
        ->execute([now_utc(), $contactId]);
}
