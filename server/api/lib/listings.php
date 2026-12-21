<?php
declare(strict_types=1);

/*
 * Listings: category templates (attributes.json, shared with the site), and later price history and price alerts.
 */

const TEXT_ATTRIBUTE_LIMIT = 80;

/** The template file: field definitions and the field list of each category. */
function attribute_templates(): array
{
    static $templates = null;
    if ($templates === null) {
        $decoded = json_decode((string) file_get_contents(__DIR__ . '/attributes.json'), true);
        $templates = is_array($decoded) ? $decoded : ['fields' => [], 'categories' => []];
    }
    return $templates;
}

/**
 * Checks a listing's category details against its template before it is saved. A key the category does not have,
 * an option outside the list, a number out of bounds or a value of the wrong type is refused; an empty list is
 * dropped. The site cleans values the same way first, so only a tampered request reaches the error.
 */
function clean_listing_attributes(array $data): array
{
    $attrs = $data['attributes'] ?? null;
    if ($attrs === null || $attrs === []) {
        unset($data['attributes']);
        return $data;
    }
    if (!is_array($attrs) || array_is_list($attrs)) {
        throw new HttpError(422, 'İlan bilgisi geçersiz.');
    }
    $templates = attribute_templates();
    $allowed = $templates['categories'][(string) ($data['category'] ?? '')] ?? [];
    foreach ($attrs as $key => $value) {
        if (!in_array($key, $allowed, true)) {
            throw new HttpError(422, 'İlan bilgisi geçersiz.');
        }
        $field = $templates['fields'][$key];
        if (!attribute_value_ok($field, $value)) {
            throw new HttpError(422, 'İlan bilgisi geçersiz: ' . $field['label'] . '.');
        }
    }
    return $data;
}

function attribute_value_ok(array $field, mixed $value): bool
{
    switch ($field['type']) {
        case 'select':
            return is_string($value) && in_array($value, $field['options'] ?? [], true);
        case 'boolean':
            return is_bool($value);
        case 'text':
            return is_string($value) && trim($value) !== '' && mb_strlen($value) <= TEXT_ATTRIBUTE_LIMIT;
        case 'number':
            if (!is_int($value) && !is_float($value)) {
                return false;
            }
            $step = (float) ($field['step'] ?? 1);
            $ratio = $value / $step;
            return $value >= $field['min'] && $value <= $field['max'] && abs($ratio - round($ratio)) < 1e-9;
    }
    return false;
}

/* ------------------------------- Price history ------------------------------- */

function listing_price(?array $listing): ?float
{
    $price = $listing['price'] ?? null;
    return is_int($price) || is_float($price) ? (float) $price : null;
}

/** True when this save lowers the price of a listing that already existed. */
function price_dropped(?array $before, array $after): bool
{
    $old = listing_price($before);
    $new = listing_price($after);
    return $old !== null && $new !== null && $new < $old;
}

/**
 * The same rule as applyPriceChange in src/lib/domain.ts: a lower price remembers the one before it, a higher one
 * forgets it, an unchanged one keeps what was stored. What the admin client sends for these two keys never counts.
 */
function apply_price_change(?array $before, array $after, string $now): array
{
    unset($after['previousPrice'], $after['priceDroppedAt']);
    $old = listing_price($before);
    $new = listing_price($after);
    if ($before === null || $old === null || $new === null || $new > $old) {
        return $after;
    }
    if ($new < $old) {
        $after['previousPrice'] = $before['price'];
        $after['priceDroppedAt'] = $now;
        return $after;
    }
    $previous = $before['previousPrice'] ?? null;
    $droppedAt = $before['priceDroppedAt'] ?? null;
    if ((is_int($previous) || is_float($previous)) && is_string($droppedAt) && $droppedAt !== '') {
        $after['previousPrice'] = $previous;
        $after['priceDroppedAt'] = $droppedAt;
    }
    return $after;
}

/* ------------------------------- Mail cards ------------------------------- */

/**
 * A listing as an e-mail shows it: title, price (with the one before a recent drop), its first public photo cropped
 * for mail, a status label and the public link. Nothing here is personal data.
 */
function mail_listing_card(array $listing): array
{
    $id = (string) ($listing['id'] ?? '');
    $price = listing_price($listing);
    $previous = $listing['previousPrice'] ?? null;
    $image = null;
    foreach (is_array($listing['photos'] ?? null) ? $listing['photos'] : [] as $photo) {
        if (is_array($photo) && ($photo['kind'] ?? '') === 'server' && is_string($photo['id'] ?? null)) {
            $image = panel_url('/api/?r=photos/card&id=' . rawurlencode($photo['id']));
            break;
        }
    }
    return [
        'title' => (string) ($listing['title'] ?? ''),
        'price' => $price === null ? '' : format_try($price),
        'oldPrice' => (is_int($previous) || is_float($previous)) && $price !== null && $previous > $price ? format_try((float) $previous) : '',
        'image' => $image,
        'badge' => ['satildi' => 'Satıldı', 'rezerve' => 'Rezerve', 'kaldirildi' => 'Yayında değil', 'taslak' => 'Yayında değil'][$listing['status'] ?? ''] ?? '',
        'url' => panel_url('/ilan/?id=' . rawurlencode($id)),
    ];
}

/** The card of a stored listing, or null when it no longer exists. */
function mail_listing_card_by_id(string $listingId): ?array
{
    $row = fetch_record('listing', $listingId);
    return $row === null ? null : mail_listing_card(decode_record($row));
}

/* -------------------------------- Price alerts ------------------------------- */

const ALERT_STATUSES = ['yayinda', 'rezerve'];

function format_try(float $price): string
{
    return '₺' . number_format($price, 0, ',', '.');
}

/** The alert row the visitor may manage: its key matches, or it belongs to the signed-in customer's account. */
function alert_access(mixed $id, mixed $key): ?array
{
    if (!is_string($id) || preg_match('/^[A-Za-z0-9_-]{1,40}$/', $id) !== 1) {
        return null;
    }
    $stmt = db()->prepare('SELECT * FROM price_alerts WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch() ?: null;
    if ($row === null) {
        return null;
    }
    $byKey = is_string($key) && $key !== '' && strlen($key) <= 100 && hash_equals((string) $row['key_hash'], hash('sha256', $key));
    $customer = current_customer();
    $byOwner = $customer !== null && (int) ($row['customer_id'] ?? 0) === (int) $customer['id'];
    return $byKey || $byOwner ? $row : null;
}

function alert_view(array $row): array
{
    $record = fetch_record('listing', (string) $row['listing_id']);
    $listing = $record === null ? null : decode_record($record);
    $live = $listing !== null && in_array($listing['status'] ?? '', ALERT_STATUSES, true);
    $price = $live ? listing_price($listing) : null;
    return [
        'id' => (string) $row['id'],
        'listingId' => (string) $row['listing_id'],
        'listingTitle' => $listing === null ? 'Kaldırılan ilan' : (string) ($listing['title'] ?? ''),
        'price' => $price === null ? null : (int) round($price),
        'baseline' => (int) $row['baseline'],
        'channel' => $row['phone'] === null ? 'mail' : 'sms',
    ];
}

/**
 * POST alerts/create {listingId, email?, emailProof?, turnstile?}: follows a listing's price. A signed-in customer's
 * alert goes to their account's address; anyone else needs a confirmed e-mail address.
 */
function alerts_create(): array
{
    rate_limit('alert', 20, 3600);
    $in = input();
    turnstile_check();
    $listingId = record_id($in['listingId'] ?? null);
    $record = fetch_record('listing', $listingId);
    $listing = $record === null ? null : decode_record($record);
    $price = $listing === null ? null : listing_price($listing);
    if ($listing === null || $price === null || !in_array($listing['status'] ?? '', ALERT_STATUSES, true)) {
        throw new HttpError(404, 'İlan bulunamadı.');
    }
    $customer = current_customer();
    $email = $customer === null ? normalize_email($in['email'] ?? null) : null;
    if (!customer_mail_enabled() || ($customer === null && $email === null)) {
        throw new HttpError(422, 'Fiyat alarmı için giriş yap.');
    }
    $key = random_key();
    $baseline = (int) round($price);
    $existing = null;
    if ($customer !== null) {
        $stmt = db()->prepare('SELECT * FROM price_alerts WHERE listing_id = ? AND customer_id = ?');
        $stmt->execute([$listingId, $customer['id']]);
        $existing = $stmt->fetch() ?: null;
    }
    if ($existing !== null) {
        // The same account following the same listing again: one alert, with a fresh key for this device.
        db()->prepare('UPDATE price_alerts SET key_hash = ? WHERE id = ?')->execute([hash('sha256', $key), $existing['id']]);
        $id = (string) $existing['id'];
        $baseline = (int) $existing['baseline'];
    } else {
        $id = random_id('alarm');
        db()->prepare('INSERT INTO price_alerts (id, listing_id, phone, customer_id, key_hash, baseline, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)')
            ->execute([$id, $listingId, $customer['id'] ?? null, hash('sha256', $key), $baseline, now_utc()]);
        notify_event('admin-new-alert', "alert:$id", [], [
            'listingTitle' => (string) ($listing['title'] ?? ''),
            'listing' => mail_listing_card($listing),
            'link' => panel_url('/yonetim/ilanlar/'),
        ]);
    }
    return [
        'alert' => ['id' => $id, 'listingId' => $listingId, 'baseline' => $baseline],
        'key' => $key,
        'channel' => 'mail',
        'email' => record_email('alert', $id, $in),
    ];
}

/** POST alerts/mine {items: [{id, key}]}: the alerts this browser holds keys for, plus the signed-in account's. */
function alerts_mine(): array
{
    $items = input()['items'] ?? [];
    if (!is_array($items) || count($items) > 50) {
        throw new HttpError(400, 'Geçersiz istek.');
    }
    $rows = [];
    foreach ($items as $item) {
        $row = is_array($item) ? alert_access($item['id'] ?? null, $item['key'] ?? null) : null;
        if ($row !== null) {
            $rows[(string) $row['id']] = $row;
        }
    }
    $customer = current_customer();
    if ($customer !== null) {
        $stmt = db()->prepare('SELECT * FROM price_alerts WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100');
        $stmt->execute([$customer['id']]);
        foreach ($stmt->fetchAll() as $row) {
            $rows[(string) $row['id']] = $row;
        }
    }
    return ['alerts' => array_values(array_map('alert_view', $rows))];
}

/** POST alerts/remove {id, key}: needs the alert's key, or the signed-in account it belongs to. */
function alerts_remove(): array
{
    $in = input();
    $row = alert_access($in['id'] ?? null, $in['key'] ?? null) ?? throw new HttpError(404, 'Alarm bulunamadı.');
    db()->prepare('DELETE FROM price_alerts WHERE id = ?')->execute([$row['id']]);
    db()->prepare("DELETE FROM record_contacts WHERE kind = 'alert' AND record_id = ?")->execute([$row['id']]);
    return ['ok' => true];
}

/**
 * Runs when an admin lowers a listing's price. Every alert set above the new price hears about it (by SMS to its
 * verified phone, by e-mail to its confirmed address), and its baseline moves down, so the same drop is sent once.
 * A sold, hidden or draft listing sends nothing.
 */
function price_alert_event(array $listing): void
{
    $price = listing_price($listing);
    if ($price === null || !in_array($listing['status'] ?? '', ALERT_STATUSES, true)) {
        return;
    }
    $listingId = (string) $listing['id'];
    $stmt = db()->prepare('SELECT id, phone FROM price_alerts WHERE listing_id = ? AND baseline > ?');
    $stmt->execute([$listingId, $price]);
    $vars = [
        'listingTitle' => (string) ($listing['title'] ?? ''),
        'price' => format_try($price),
        'listing' => mail_listing_card($listing),
        'link' => panel_url('/ilan/?id=' . rawurlencode($listingId)),
    ];
    $update = db()->prepare('UPDATE price_alerts SET baseline = ?, notified_at = ? WHERE id = ?');
    foreach ($stmt->fetchAll() as $row) {
        $id = (string) $row['id'];
        $phone = $row['phone'] === null ? null : (string) $row['phone'];
        notify_event('price-drop', "alert:$id", ['phone' => $phone, 'phoneVerified' => $phone !== null, 'kind' => 'alert', 'id' => $id], $vars);
        $update->execute([(int) round($price), now_utc(), $id]);
    }
}

/**
 * Runs after an admin saves or deletes a listing ($after null when deleted):
 *  - reserved → on sale: everyone who asked while it was reserved hears about it, once;
 *  - sold: every price alert says so and closes;
 *  - removed or deleted: the alerts close without a message.
 */
function listing_status_events(?array $before, ?array $after, string $listingId): void
{
    $was = (string) ($before['status'] ?? '');
    $now = $after === null ? null : (string) ($after['status'] ?? '');
    if ($was === 'rezerve' && $now === 'yayinda') {
        listing_available_event($after, $listingId);
    }
    if ($now === $was || !in_array($now, [null, 'satildi', 'kaldirildi'], true)) {
        return;
    }
    $stmt = db()->prepare('SELECT id, phone FROM price_alerts WHERE listing_id = ?');
    $stmt->execute([$listingId]);
    $alerts = $stmt->fetchAll();
    if ($now === 'satildi') {
        $vars = ['listingTitle' => (string) ($after['title'] ?? ''), 'listing' => mail_listing_card($after), 'link' => panel_url('/ilan/?id=' . rawurlencode($listingId))];
        foreach ($alerts as $row) {
            $id = (string) $row['id'];
            $phone = $row['phone'] === null ? null : (string) $row['phone'];
            notify_event('alert-sold', "alert:$id", [
                'phone' => $phone,
                'phoneVerified' => $phone !== null,
                'kind' => 'alert',
                'id' => $id,
                'contacts' => record_emails('alert', $id),
            ], $vars);
        }
    }
    $deleteAlert = db()->prepare('DELETE FROM price_alerts WHERE id = ?');
    $deleteContacts = db()->prepare("DELETE FROM record_contacts WHERE kind = 'alert' AND record_id = ?");
    foreach ($alerts as $row) {
        $deleteAlert->execute([$row['id']]);
        $deleteContacts->execute([$row['id']]);
    }
}

/** The interests left while the listing was reserved hear that it is back on sale; each is told once. */
function listing_available_event(array $listing, string $listingId): void
{
    $stmt = db()->prepare("SELECT * FROM records WHERE kind = 'interest' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.listingId')) = ? FOR UPDATE");
    $stmt->execute([$listingId]);
    $vars = ['listingTitle' => (string) ($listing['title'] ?? ''), 'listing' => mail_listing_card($listing), 'link' => panel_url('/ilan/?id=' . rawurlencode($listingId))];
    foreach ($stmt->fetchAll() as $row) {
        $interest = decode_record($row);
        if (($interest['queued'] ?? false) !== true) {
            continue;
        }
        $id = (string) $interest['id'];
        notify_event('listing-available', "interest:$id", [
            'phone' => $interest['phone'] ?? null,
            'phoneVerified' => ($interest['phoneVerified'] ?? false) === true,
            'kind' => 'interest',
            'id' => $id,
        ], $vars);
        $interest['queued'] = false;
        write_record('interest', $id, $interest, $row);
    }
}
