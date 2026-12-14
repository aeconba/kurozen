<?php
declare(strict_types=1);

/*
 * Trust features: the inspection report and Kurozen warranty on a listing (public), the private device record
 * behind it (serial number, purchase) and the public device passport built from both.
 */

const INSPECTION_RESULTS = ['ok', 'note', 'fail'];
const INSPECTION_MAX_ITEMS = 40;
const INSPECTION_MAX_PHOTOS = 8;
const WARRANTY_MAX_DAYS = 365;

function bad_listing(string $what): never
{
    throw new HttpError(422, 'İlan bilgisi geçersiz: ' . $what . '.');
}

/** A trimmed string of at most $max characters, or null when empty; anything else is refused. */
function short_text(mixed $value, int $max, string $what, bool $required = false): ?string
{
    if ($value === null || $value === '') {
        return $required ? bad_listing($what) : null;
    }
    if (!is_string($value)) {
        bad_listing($what);
    }
    $value = trim(preg_replace('/\s+/u', ' ', $value) ?? '');
    if ($value === '') {
        return $required ? bad_listing($what) : null;
    }
    if (mb_strlen($value) > $max) {
        bad_listing($what);
    }
    return $value;
}

/** A YYYY-MM-DD (or ISO date-time) that is not later than tomorrow (time zones), as YYYY-MM-DD. */
function past_date(mixed $value, string $what): string
{
    if (!is_string($value) || !preg_match('/^(\d{4}-\d{2}-\d{2})(T[\d:.]+Z?)?$/', $value, $m)) {
        bad_listing($what);
    }
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $m[1], new DateTimeZone('UTC'));
    if ($date === false || $date->format('Y-m-d') !== $m[1] || $date->getTimestamp() > time() + 86400) {
        bad_listing($what);
    }
    return $m[1];
}

/** Checks the report and warranty of a listing from the panel and rebuilds them with known keys only. */
function clean_listing_trust(array $data): array
{
    if (array_key_exists('kzWarrantyDays', $data)) {
        $days = $data['kzWarrantyDays'];
        if ($days === null) {
            unset($data['kzWarrantyDays']);
        } elseif (!is_int($days) || $days < 0 || $days > WARRANTY_MAX_DAYS) {
            bad_listing('garanti süresi');
        }
    }
    $report = $data['inspection'] ?? null;
    if ($report === null) {
        unset($data['inspection']);
        return $data;
    }
    if (!is_array($report) || !is_array($report['items'] ?? null) || !array_is_list($report['items'])) {
        bad_listing('kontrol raporu');
    }
    $items = $report['items'];
    if (count($items) === 0 || count($items) > INSPECTION_MAX_ITEMS) {
        bad_listing('kontrol raporu maddeleri');
    }
    $clean = [];
    $ids = [];
    foreach ($items as $item) {
        if (!is_array($item) || !is_string($item['id'] ?? null) || !preg_match('/^[a-z0-9-]{1,40}$/', $item['id']) || isset($ids[$item['id']])) {
            bad_listing('kontrol raporu maddesi');
        }
        $ids[$item['id']] = true;
        if (!in_array($item['result'] ?? null, INSPECTION_RESULTS, true)) {
            bad_listing('kontrol sonucu');
        }
        $row = ['id' => $item['id'], 'label' => short_text($item['label'] ?? null, 80, 'madde başlığı', true), 'result' => $item['result']];
        $value = short_text($item['value'] ?? null, 60, 'ölçülen değer');
        $note = short_text($item['note'] ?? null, 200, 'madde notu');
        if ($value !== null) {
            $row['value'] = $value;
        }
        if ($note !== null) {
            $row['note'] = $note;
        }
        $clean[] = $row;
    }
    $photos = $report['photos'] ?? [];
    if (!is_array($photos) || !array_is_list($photos) || count($photos) > INSPECTION_MAX_PHOTOS) {
        bad_listing('rapor fotoğrafları');
    }
    // Only server photos, rebuilt with their id and a short caption: nothing else (an access key, an outside address) is kept.
    $photos = array_map(static function (mixed $photo): array {
        if (!is_array($photo) || ($photo['kind'] ?? null) !== 'server' || !is_string($photo['id'] ?? null) || !preg_match('/^[A-Za-z0-9_-]{1,64}$/', $photo['id'])) {
            bad_listing('rapor fotoğrafı');
        }
        $alt = is_string($photo['alt'] ?? null) ? mb_substr(trim($photo['alt']), 0, 120) : '';
        return ['kind' => 'server', 'id' => $photo['id'], 'alt' => $alt];
    }, $photos);
    $out = [
        'checkedAt' => past_date($report['checkedAt'] ?? null, 'kontrol tarihi'),
        'checkedBy' => short_text($report['checkedBy'] ?? null, 80, 'kontrol eden', true),
        'items' => $clean,
        'photos' => $photos,
    ];
    $summary = short_text($report['summary'] ?? null, 400, 'rapor özeti');
    if ($summary !== null) {
        $out['summary'] = $summary;
    }
    $data['inspection'] = $out;
    return $data;
}

/* --------------------------------- Devices -------------------------------- */

/** The serial number as compared: upper case, no spaces. */
function serial_key(string $serial): string
{
    return mb_strtoupper(preg_replace('/\s+/u', '', $serial) ?? '');
}

function device_out(array $row): array
{
    return [
        'listingId' => (string) $row['listing_id'],
        'serial' => (string) $row['serial'],
        'acquiredAt' => $row['acquired_at'],
        'sourceOfferId' => $row['source_offer_id'],
        'notes' => (string) $row['notes'],
        'updatedAt' => iso($row['updated_at']),
    ];
}

function device_row(string $listingId): ?array
{
    $stmt = db()->prepare('SELECT * FROM devices WHERE listing_id = ?');
    $stmt->execute([$listingId]);
    return $stmt->fetch() ?: null;
}

/** Other listings that held the same device, oldest first. */
function same_device_listings(string $listingId, string $key): array
{
    $stmt = db()->prepare('SELECT d.listing_id, d.acquired_at, r.data, r.is_public, r.created_at FROM devices d LEFT JOIN records r ON r.kind = ? AND r.id = d.listing_id WHERE d.serial_key = ? AND d.listing_id <> ? ORDER BY r.created_at, d.updated_at');
    $stmt->execute(['listing', $key, $listingId]);
    return $stmt->fetchAll();
}

/** GET admin/device&id=<listing id>: the device record and other listings with the same serial number. */
function admin_device_get(): array
{
    require_user();
    $id = record_id($_GET['id'] ?? null);
    $row = device_row($id);
    $duplicates = [];
    if ($row !== null) {
        foreach (same_device_listings($id, (string) $row['serial_key']) as $other) {
            $data = $other['data'] === null ? null : json_decode((string) $other['data'], true);
            $duplicates[] = [
                'listingId' => (string) $other['listing_id'],
                'title' => is_array($data) ? (string) ($data['title'] ?? '') : null,
                'status' => is_array($data) ? (string) ($data['status'] ?? '') : 'silindi',
                'soldAt' => is_array($data) ? ($data['soldAt'] ?? null) : null,
            ];
        }
    }
    return ['device' => $row === null ? null : device_out($row), 'duplicates' => $duplicates];
}

/** POST admin/device {listingId, serial, acquiredAt?, sourceOfferId?, notes?}. An empty serial removes the record. */
function admin_device_save(): array
{
    $user = require_user();
    $in = input();
    $id = record_id($in['listingId'] ?? null);
    if (fetch_record('listing', $id) === null) {
        throw new HttpError(404, 'İlan bulunamadı.');
    }
    $serial = is_string($in['serial'] ?? null) ? trim(preg_replace('/\s+/u', ' ', $in['serial']) ?? '') : '';
    if ($serial === '') {
        db()->prepare('DELETE FROM devices WHERE listing_id = ?')->execute([$id]);
        audit('device-save', 'listing:' . $id, 'Cihaz bilgisi kaldırıldı');
        return ['device' => null];
    }
    if (mb_strlen($serial) > 64 || !preg_match('/^[\p{L}\p{N}\-\/. ]+$/u', $serial)) {
        throw new HttpError(422, 'Seri numarası yalnızca harf, rakam, boşluk ve - / . içerebilir (en çok 64 karakter).');
    }
    $acquired = null;
    if (($in['acquiredAt'] ?? null) !== null && ($in['acquiredAt'] ?? '') !== '') {
        try {
            $acquired = past_date($in['acquiredAt'], 'alış tarihi');
        } catch (HttpError) {
            throw new HttpError(422, 'Alış tarihi geçersiz.');
        }
    }
    $offer = null;
    if (is_string($in['sourceOfferId'] ?? null) && $in['sourceOfferId'] !== '') {
        $offer = record_id($in['sourceOfferId']);
        if (fetch_record('offer', $offer) === null) {
            throw new HttpError(422, 'Seçilen teklif bulunamadı.');
        }
    }
    $notes = is_string($in['notes'] ?? null) ? trim($in['notes']) : '';
    if (mb_strlen($notes) > 500) {
        throw new HttpError(422, 'Not en çok 500 karakter olabilir.');
    }
    db()->prepare('REPLACE INTO devices (listing_id, serial, serial_key, acquired_at, source_offer_id, notes, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $serial, serial_key($serial), $acquired, $offer, $notes, $user['id'], now_utc()]);
    audit('device-save', 'listing:' . $id, 'Cihaz bilgisi kaydedildi');
    return ['device' => device_out(device_row($id))];
}

/* -------------------------------- Passport -------------------------------- */

/** Order of events that share a moment. */
const PASSPORT_ORDER = ['returned' => 1, 'acquired' => 1, 'inspected' => 2, 'listed' => 3, 'sold' => 4];

/** Serials this short would be shown whole by their last four characters, so the passport shows none of them. */
const PASSPORT_MIN_SERIAL = 7;

function passport_event(array &$events, string $type, ?string $at, ?array $about = null): void
{
    if ($at === null || $at === '' || ($time = strtotime($at)) === false) {
        return;
    }
    $event = ['type' => $type, 'at' => gmdate('Y-m-d\TH:i:s\Z', $time)];
    if ($about !== null) {
        $event += $about;
    }
    $events[] = $event;
}

/**
 * GET passport/view&id=<listing id>: what can be told about a listed device without personal data. The serial
 * number shows only its last four characters; earlier listings of the same device show only when public.
 */
function passport_view(): array
{
    $id = record_id($_GET['id'] ?? null);
    $record = fetch_record('listing', $id);
    if ($record === null || (int) $record['is_public'] !== 1) {
        throw new HttpError(404, 'İlan bulunamadı.');
    }
    $listing = decode_record($record);
    $device = device_row($id);
    $events = [];
    $soldBefore = false;
    if ($device !== null) {
        foreach (same_device_listings($id, (string) $device['serial_key']) as $other) {
            if ($other['data'] === null || (int) $other['is_public'] !== 1) {
                continue;
            }
            $data = json_decode((string) $other['data'], true);
            if (!is_array($data) || strtotime((string) ($data['createdAt'] ?? '')) >= strtotime((string) ($listing['createdAt'] ?? ''))) {
                continue; // Only earlier listings tell this device's past.
            }
            $about = ['listingId' => (string) $other['listing_id'], 'title' => (string) ($data['title'] ?? '')];
            passport_event($events, 'listed', $data['createdAt'] ?? null, $about);
            if (!empty($data['soldAt'])) {
                passport_event($events, 'sold', $data['soldAt'], $about);
                $soldBefore = true;
            }
        }
        // A device that was sold by us before comes back: one event, not "returned" and "bought" twice.
        passport_event($events, $soldBefore ? 'returned' : 'acquired', $device['acquired_at'] ?? null);
    }
    $checkedAt = $listing['inspection']['checkedAt'] ?? null;
    passport_event($events, 'inspected', $checkedAt);
    // A listing may be opened as a draft before the device is bought or checked: it is never shown as listed before them.
    $listedAt = $listing['createdAt'] ?? null;
    foreach ([$device['acquired_at'] ?? null, $checkedAt] as $earlier) {
        if (is_string($earlier) && is_string($listedAt) && strtotime($earlier) > strtotime($listedAt)) {
            $listedAt = $earlier;
        }
    }
    passport_event($events, 'listed', $listedAt);
    passport_event($events, 'sold', $listing['soldAt'] ?? null);
    usort($events, static fn (array $a, array $b): int => [$a['at'], PASSPORT_ORDER[$a['type']]] <=> [$b['at'], PASSPORT_ORDER[$b['type']]]);
    $key = $device === null ? null : (string) $device['serial_key'];
    return [
        'serialTail' => $key === null || mb_strlen($key) < PASSPORT_MIN_SERIAL ? null : mb_substr($key, -4),
        'warrantyDays' => isset($listing['kzWarrantyDays']) && is_int($listing['kzWarrantyDays']) ? $listing['kzWarrantyDays'] : null,
        'events' => $events,
    ];
}
