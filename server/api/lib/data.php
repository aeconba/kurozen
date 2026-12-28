<?php
declare(strict_types=1);

/*
 * Listings, offers, interests, part requests and photos.
 *
 * Admins read everything with one snapshot and write with a batch of record changes; each record carries a
 * version so a stale write is refused instead of silently undoing someone else's change. Customers never see
 * other people's data: they write through narrow endpoints and read their own offers with a secret key.
 */

const RECORD_KINDS = ['listing', 'offer', 'interest', 'request', 'build-request'];
const LISTING_CATEGORIES = [
    'hazir-sistem', 'dizustu', 'monitor', 'mini-pc', 'all-in-one', 'is-istasyonu',
    'ekran-karti', 'islemci', 'anakart', 'ram', 'depolama', 'guc-kaynagi', 'kasa', 'sogutma', 'fan', 'ses-karti', 'ag-karti', 'yakalama-karti', 'kablo', 'termal',
    'klavye', 'mouse', 'kulaklik', 'mikrofon', 'hoparlor', 'web-kamerasi', 'ag-cihazi', 'mousepad', 'oyuncu-koltugu', 'oyuncu-masasi', 'monitor-kolu', 'harici-depolama', 'usb-hub', 'yayin-ekipmani', 'ups', 'yazici', 'grafik-tablet', 'aksesuar',
    'telefon', 'tablet', 'akilli-saat',
    'konsol', 'oyun-kolu', 'vr-gozluk', 'direksiyon',
    'diger',
];
const MAX_RECORD_BYTES = 512 * 1024;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_PHOTOS_PER_OFFER = 10;
const PHOTO_MAX_EDGE = 1600;
const PHOTO_MAX_INPUT_EDGE = 5000;
const PHOTO_MAX_INPUT_PIXELS = 16_000_000;

/* -------------------------------- Helpers -------------------------------- */

function iso_now(): string
{
    return gmdate('Y-m-d\TH:i:s') . '.000Z';
}

function record_id(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^[A-Za-z0-9_-]{1,64}$/', $value)) {
        throw new HttpError(400, 'Geçersiz kayıt.');
    }
    return $value;
}

function random_id(string $prefix): string
{
    return $prefix . '_' . bin2hex(random_bytes(8));
}

function random_key(): string
{
    return rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
}

function valid_phone(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^(5\d{9}|\+[1-9]\d{6,14})$/', $value)) {
        throw new HttpError(422, 'Geçerli bir cep telefonu numarası yaz.');
    }
    return $value;
}

/** A trimmed string field from an array, with a length limit; empty strings allowed unless $required. */
function text_field(array $source, string $key, int $max, bool $required = false, string $label = ''): string
{
    $value = $source[$key] ?? '';
    if (!is_string($value)) {
        throw new HttpError(400, "Geçersiz alan: $key");
    }
    $value = trim($value);
    if ($required && $value === '') {
        throw new HttpError(422, ($label ?: $key) . ' gerekli.');
    }
    if (mb_strlen($value) > $max) {
        throw new HttpError(422, ($label ?: $key) . ' çok uzun.');
    }
    return $value;
}

/** Counts a form action for this visitor and refuses past the limit. */
function rate_limit(string $action, int $max, int $windowSeconds): void
{
    $ip = private_hash('form', client_ip());
    $pdo = db();
    $since = gmdate('Y-m-d H:i:s', time() - $windowSeconds);
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM form_hits WHERE action = ? AND ip_hash = ? AND at > ?');
    $stmt->execute([$action, $ip, $since]);
    if ((int) $stmt->fetchColumn() >= $max) {
        throw new HttpError(429, 'Çok fazla istek gönderildi. Biraz sonra tekrar dene.');
    }
    $pdo->prepare('INSERT INTO form_hits (action, ip_hash, at) VALUES (?, ?, ?)')->execute([$action, $ip, now_utc()]);
    if (random_int(1, 50) === 1) {
        $pdo->prepare('DELETE FROM form_hits WHERE at < ?')->execute([gmdate('Y-m-d H:i:s', time() - 2 * 86400)]);
    }
}

function fetch_record(string $kind, string $id, bool $lock = false): ?array
{
    $stmt = db()->prepare('SELECT * FROM records WHERE kind = ? AND id = ?' . ($lock ? ' FOR UPDATE' : ''));
    $stmt->execute([$kind, $id]);
    return $stmt->fetch() ?: null;
}

function encode_record(array $data): string
{
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false || strlen($json) > MAX_RECORD_BYTES) {
        throw new HttpError(413, 'Kayıt çok büyük.');
    }
    return $json;
}

/**
 * Inserts or updates a record and returns its new version. $owner ("c:<id>", the customer account a record belongs
 * to) is set when a signed-in customer makes the record and kept on every later save; it is not part of the data,
 * so no save from the panel can move a record to another account.
 */
function write_record(string $kind, string $id, array $data, ?array $current, ?string $owner = null): int
{
    $json = encode_record($data);
    $public = $kind === 'listing' && in_array($data['status'] ?? '', ['yayinda', 'rezerve', 'satildi'], true) ? 1 : 0;
    $owner ??= $current === null ? null : ($current['owner'] ?? null);
    $now = now_utc();
    if ($current === null) {
        db()->prepare('INSERT INTO records (kind, id, data, version, is_public, owner, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?)')
            ->execute([$kind, $id, $json, $public, $owner, $now, $now]);
        return 1;
    }
    $version = (int) $current['version'] + 1;
    db()->prepare('UPDATE records SET data = ?, version = ?, is_public = ?, owner = ?, updated_at = ? WHERE kind = ? AND id = ?')
        ->execute([$json, $version, $public, $owner, $now, $kind, $id]);
    return $version;
}

function decode_record(array $row): array
{
    return json_decode($row['data'], true) ?: [];
}

function store_key(string $kind, string $id): string
{
    $key = random_key();
    db()->prepare('REPLACE INTO record_keys (kind, id, key_hash) VALUES (?, ?, ?)')->execute([$kind, $id, hash('sha256', $key)]);
    return $key;
}

function key_matches(string $kind, string $id, mixed $key): bool
{
    if (!is_string($key) || $key === '' || strlen($key) > 100) {
        return false;
    }
    $stmt = db()->prepare('SELECT key_hash FROM record_keys WHERE kind = ? AND id = ?');
    $stmt->execute([$kind, $id]);
    $hash = $stmt->fetchColumn();
    return is_string($hash) && hash_equals($hash, hash('sha256', $key));
}

/** The record a customer may see, after checking their key. */
function customer_record(string $kind, mixed $id, mixed $key, bool $lock = false): array
{
    $id = record_id($id);
    $row = key_matches($kind, $id, $key) ? fetch_record($kind, $id, $lock) : null;
    if ($row === null) {
        throw new HttpError(404, 'Kayıt bulunamadı ya da bağlantı geçersiz.');
    }
    return $row;
}

/* --------------------------------- Photos -------------------------------- */

/** Server photo ids referenced by a record's photos (and, for offers, its events' photos). */
function photo_ids(array $data): array
{
    $photos = is_array($data['photos'] ?? null) ? $data['photos'] : [];
    if (is_array($data['inspection']['photos'] ?? null)) {
        $photos = array_merge($photos, $data['inspection']['photos']);
    }
    foreach (is_array($data['events'] ?? null) ? $data['events'] : [] as $event) {
        if (is_array($event['photos'] ?? null)) {
            $photos = array_merge($photos, $event['photos']);
        }
    }
    $ids = [];
    foreach ($photos as $photo) {
        if (is_array($photo) && ($photo['kind'] ?? '') === 'server' && is_string($photo['id'] ?? null)) {
            $ids[] = $photo['id'];
        }
    }
    return array_values(array_unique($ids));
}

/** Re-encodes an upload: drops metadata such as GPS position and caps the size. Falls back to the original bytes. */
function normalize_image(string $bytes, array $info): array
{
    [$width, $height] = $info;
    $mime = $info['mime'];
    if (!function_exists('imagecreatefromstring')) {
        return [$bytes, $mime, $width, $height];
    }
    $image = @imagecreatefromstring($bytes);
    if ($image === false) {
        throw new HttpError(422, 'Fotoğraf açılamadı.');
    }
    // WebP cannot encode palette images (8-bit PNGs, typical for compressed cut-outs); keep their transparency.
    if (!imageistruecolor($image)) {
        imagepalettetotruecolor($image);
    }
    imagealphablending($image, false);
    imagesavealpha($image, true);
    $scale =min(1, PHOTO_MAX_EDGE / max($width, $height));
    if ($scale < 1) {
        $w = max(1, (int) round($width * $scale));
        $h = max(1, (int) round($height * $scale));
        $resized = imagecreatetruecolor($w, $h);
        imagealphablending($resized, false);
        imagesavealpha($resized, true);
        imagecopyresampled($resized, $image, 0, 0, 0, 0, $w, $h, $width, $height);
        imagedestroy($image);
        $image = $resized;
        [$width, $height] = [$w, $h];
    }
    ob_start();
    if (function_exists('imagewebp')) {
        imagewebp($image, null, 82);
        $mime = 'image/webp';
    } elseif ($mime === 'image/png') {
        imagepng($image, null, 6);
        $mime = 'image/png';
    } else {
        imagejpeg($image, null, 85);
        $mime = 'image/jpeg';
    }
    $out = (string) ob_get_clean();
    imagedestroy($image);
    return [$out, $mime, $width, $height];
}

/**
 * Raw image body. Admins upload listing photos (public); anyone may upload offer photos (private until
 * attached to their offer). The response carries a claim code: only whoever holds it can attach the photo.
 */
function photos_upload(): array
{
    $admin = current_user();
    $scope = ($_GET['scope'] ?? '') === 'listing' ? 'listing' : 'offer';
    if ($scope === 'listing' && ($admin === null || (int) $admin['must_change'])) {
        throw new HttpError(401, 'Oturum açman gerekiyor.');
    }
    if ($admin === null) {
        rate_limit('upload', 80, 3600);
    }
    $bytes = file_get_contents('php://input', false, null, 0, MAX_PHOTO_BYTES + 1) ?: '';
    if ($bytes === '' || strlen($bytes) > MAX_PHOTO_BYTES) {
        throw new HttpError(413, 'Fotoğraf çok büyük ya da boş.');
    }
    $info = @getimagesizefromstring($bytes);
    if ($info === false || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true) ) {
        throw new HttpError(422, 'Yalnızca JPG, PNG veya WebP fotoğraf yükleyebilirsin.');
    }
    // The site shrinks photos to 1600 px before sending; a far larger image would only exhaust memory when decoded.
    if ($info[0] > PHOTO_MAX_INPUT_EDGE || $info[1] > PHOTO_MAX_INPUT_EDGE || $info[0] * $info[1] > PHOTO_MAX_INPUT_PIXELS) {
        throw new HttpError(422, 'Fotoğrafın çözünürlüğü çok yüksek.');
    }
    [$bytes, $mime, $width, $height] = normalize_image($bytes, $info);
    $id = random_id('ph');
    $claim = random_key();
    db()->prepare('INSERT INTO photos (id, mime, bytes, width, height, is_public, owner, uploader_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)')
        ->execute([$id, $mime, $bytes, $width, $height, $scope === 'listing' ? 1 : 0, hash('sha256', $claim), now_utc()]);
    if (random_int(1, 20) === 1) {
        // Uploads that were never attached (an abandoned form) are removed after a day.
        db()->prepare('DELETE FROM photos WHERE owner IS NULL AND created_at < ?')->execute([gmdate('Y-m-d H:i:s', time() - 86400)]);
    }
    return ['id' => $id, 'claim' => $claim, 'width' => $width, 'height' => $height];
}

function photos_get(): never
{
    $id = record_id($_GET['id'] ?? null);
    $stmt = db()->prepare('SELECT mime, bytes, is_public, owner FROM photos WHERE id = ?');
    $stmt->execute([$id]);
    $photo = $stmt->fetch();
    $allowed = false;
    if ($photo) {
        $allowed = (int) $photo['is_public'] === 1 || current_user() !== null;
        if (!$allowed && is_string($photo['owner']) && str_contains($photo['owner'], ':')) {
            [$kind, $ownerId] = explode(':', $photo['owner'], 2);
            $allowed = key_matches($kind, $ownerId, $_GET['k'] ?? null);
            if (!$allowed && in_array($kind, ['offer', 'request', 'issue'], true) && current_customer() !== null) {
                $row = fetch_record($kind, $ownerId);
                $allowed = $row !== null && customer_owns($row);
            }
        }
    }
    if (!$allowed) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Bulunamadı';
        exit;
    }
    header('Content-Type: ' . $photo['mime']);
    header('X-Content-Type-Options: nosniff');
    header('Content-Disposition: inline');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Cross-Origin-Resource-Policy: same-site');
    header((int) $photo['is_public'] === 1 ? 'Cache-Control: public, max-age=31536000, immutable' : 'Cache-Control: private, max-age=3600');
    echo $photo['bytes'];
    exit;
}

/** Attaches customer uploads to a record, checking each photo's claim code. Returns the photos for the record. */
function claim_customer_photos(mixed $photos, string $owner, int $max): array
{
    if (!is_array($photos) || count($photos) > $max) {
        throw new HttpError(422, "En fazla $max fotoğraf ekleyebilirsin.");
    }
    $result = [];
    foreach ($photos as $photo) {
        $id = record_id(is_array($photo) ? ($photo['id'] ?? null) : null);
        $claim = is_string($photo['claim'] ?? null) ? $photo['claim'] : '';
        $alt = mb_substr(is_string($photo['alt'] ?? null) ? trim($photo['alt']) : '', 0, 160);
        $stmt = db()->prepare('UPDATE photos SET owner = ? WHERE id = ? AND owner IS NULL AND uploader_hash = ?');
        $stmt->execute([$owner, $id, hash('sha256', $claim)]);
        if ($stmt->rowCount() !== 1) {
            throw new HttpError(422, 'Bir fotoğraf yüklemesi geçersiz ya da süresi doldu. Fotoğrafı kaldırıp yeniden ekle.');
        }
        $result[] = ['kind' => 'server', 'id' => $id, 'alt' => $alt];
    }
    return $result;
}

/**
 * Photos a record owned but no longer uses. A copied listing shares its photos, so a photo another listing
 * still shows is handed over to that listing instead of being deleted.
 */
function release_photos(string $owner, array $keep = []): void
{
    $stmt = db()->prepare('SELECT id FROM photos WHERE owner = ?');
    $stmt->execute([$owner]);
    foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $photoId) {
        if (in_array($photoId, $keep, true)) {
            continue;
        }
        $user = db()->prepare("SELECT id FROM records WHERE kind = 'listing' AND CONCAT('listing:', id) <> ? AND data LIKE ? LIMIT 1");
        $user->execute([$owner, '%"' . $photoId . '"%']);
        $other = $user->fetchColumn();
        if ($other !== false) {
            db()->prepare('UPDATE photos SET owner = ? WHERE id = ?')->execute(['listing:' . $other, $photoId]);
        } else {
            db()->prepare('DELETE FROM photos WHERE id = ?')->execute([$photoId]);
        }
    }
}

/** Keeps a listing's photos in step with the record: claims new ones and releases the ones no longer used. */
function sync_listing_photos(string $listingId, array $data): void
{
    $owner = 'listing:' . $listingId;
    $ids = photo_ids($data);
    if ($ids) {
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        db()->prepare("UPDATE photos SET owner = ?, is_public = 1 WHERE id IN ($placeholders) AND owner IS NULL")
            ->execute([$owner, ...$ids]);
    }
    release_photos($owner, $ids);
}

/* ------------------------------- Public data ----------------------------- */

function data_public(): array
{
    $rows = db()->query("SELECT data FROM records WHERE kind = 'listing' AND is_public = 1 ORDER BY updated_at DESC")->fetchAll();
    return ['listings' => array_map('decode_record', $rows)];
}

/* -------------------------------- Admin data ----------------------------- */

function admin_snapshot(): array
{
    require_user();
    $result = ['listings' => [], 'offers' => [], 'interests' => [], 'requests' => [], 'builds' => [], 'versions' => []];
    $plural = ['listing' => 'listings', 'offer' => 'offers', 'interest' => 'interests', 'request' => 'requests', 'build-request' => 'builds'];
    foreach (db()->query('SELECT kind, id, data, version FROM records ORDER BY created_at DESC') as $row) {
        if (!isset($plural[$row['kind']])) {
            continue;
        }
        $result[$plural[$row['kind']]][] = decode_record($row);
        $result['versions'][$row['kind'] . ':' . $row['id']] = (int) $row['version'];
    }
    $result['offerSeq'] = (int) (setting('offer_seq') ?? 0);
    $result['meta'] = [
        'sms' => sms_enabled(),
        'smsStatus' => sms_status(),
        'mail' => mail_configured(),
        'customerMail' => customer_mail_enabled(),
        'emailRecords' => email_record_refs(),
        'notifications' => recent_notifications(),
    ];
    $result['versions'] = (object) $result['versions'];
    return $result;
}

/**
 * A batch of record changes from the admin panel, applied all-or-nothing.
 * Each change names the version it was based on (null for a new record); a mismatch means someone else
 * changed the record first, and the whole batch is refused with 409 so the panel can reload.
 */
function admin_sync(): array
{
    input_limit(6 * 1024 * 1024);
    require_user();
    $changes = input()['changes'] ?? null;
    if (!is_array($changes) || count($changes) === 0 || count($changes) > 300) {
        throw new HttpError(400, 'Geçersiz değişiklik listesi.');
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $versions = [];
        foreach ($changes as $change) {
            $kind = is_array($change) ? ($change['kind'] ?? null) : null;
            if (!in_array($kind, RECORD_KINDS, true)) {
                throw new HttpError(400, 'Geçersiz kayıt türü.');
            }
            $id = record_id($change['id'] ?? null);
            $base = $change['base'] ?? null;
            if ($base !== null && !is_int($base)) {
                throw new HttpError(400, 'Geçersiz sürüm.');
            }
            $current = fetch_record($kind, $id, true);
            if (($current === null ? null : (int) $current['version']) !== $base) {
                throw new HttpError(409, 'Bu kayıt sen düzenlerken başka biri tarafından değiştirildi. Güncel hali yüklendi; değişikliğini tekrar yap.');
            }
            $op = $change['op'] ?? null;
            if ($op === 'delete') {
                if ($current !== null) {
                    if ($kind === 'listing') {
                        listing_status_events(decode_record($current), null, $id);
                    }
                    audit_record_change($kind, $id, decode_record($current), null);
                    $pdo->prepare('DELETE FROM records WHERE kind = ? AND id = ?')->execute([$kind, $id]);
                    $pdo->prepare('DELETE FROM record_keys WHERE kind = ? AND id = ?')->execute([$kind, $id]);
                    release_photos($kind . ':' . $id);
                }
                $versions["$kind:$id"] = null;
                continue;
            }
            $data = $change['data'] ?? null;
            if ($op !== 'put' || !is_array($data) || ($data['id'] ?? null) !== $id) {
                throw new HttpError(400, 'Geçersiz kayıt verisi.');
            }
            if ($kind === 'offer' && $current !== null) {
                offer_status_event(decode_record($current), $data);
            }
            if ($kind === 'build-request') {
                $before = $current === null ? null : decode_record($current);
                $data = clean_admin_build($before, $data);
                build_proposal_event($before, $data);
            }
            if ($kind === 'interest' && $current !== null) {
                $data = clean_bundle_quote(decode_record($current), clean_admin_interest(decode_record($current), $data));
                interest_visit_event(decode_record($current), $data);
                interest_bundle_event(decode_record($current), $data);
            }
            if ($kind === 'listing') {
                $data = clean_listing_attributes($data);
                $data = clean_listing_trust($data);
                $data = apply_price_change($current === null ? null : decode_record($current), $data, gmdate('Y-m-d\TH:i:s.v\Z'));
            }
            audit_record_change($kind, $id, $current === null ? null : decode_record($current), $data);
            $versions["$kind:$id"] = write_record($kind, $id, $data, $current);
            if ($kind === 'listing') {
                sync_listing_photos($id, $data);
                if (price_dropped($current === null ? null : decode_record($current), $data)) {
                    price_alert_event($data);
                }
                listing_status_events($current === null ? null : decode_record($current), $data, $id);
            }
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        $GLOBALS['kz_after_commit'] = [];
        throw $error;
    }
    return ['versions' => (object) $versions];
}

/* --------------------------------- Offers -------------------------------- */

const OFFER_TEXT_FIELDS = [
    'title' => [120, true, 'Başlık'],
    'cpu' => [120, true, 'İşlemci'],
    'gpu' => [120, true, 'Ekran kartı'],
    'ram' => [120, true, 'RAM'],
    'storage' => [120, true, 'Depolama'],
    'motherboard' => [120, false, 'Anakart'],
    'psu' => [120, false, 'Güç kaynağı'],
    'caseAndOther' => [1000, false, 'Kasa ve diğer'],
    'usage' => [1000, true, 'Kullanım durumu'],
    'knownIssues' => [1000, false, 'Bilinen sorunlar'],
    'accessories' => [1000, false, 'Aksesuarlar'],
    'expectedPrice' => [30, true, 'Beklenen fiyat'],
    'description' => [1000, false, 'Açıklama'],
];

/** What the seller sees: no internal notes and no note text on status changes. */
function seller_view(array $offer): array
{
    $events = [];
    foreach ($offer['events'] ?? [] as $event) {
        if (($event['kind'] ?? '') === 'dahili-not') {
            continue;
        }
        unset($event['note']);
        $events[] = $event;
    }
    $offer['events'] = $events;
    if (is_array($offer['trade'] ?? null)) {
        $offer['tradeListing'] = trade_listing($offer['trade']);
    }
    return $offer;
}

/**
 * The contact number of a new record. Signed in, it is the number typed in the form (filled in from the account,
 * the customer may change it) or the account's own; $accountNumber takes the account's number whatever the form says.
 * Without an account the form's number is used, unless $needsAccount and accounts are on.
 */
function customer_phone(array $in, string $signInMessage, bool $needsAccount = false, bool $accountNumber = false): string
{
    $customer = current_customer();
    if ($customer !== null) {
        $typed = $in['phone'] ?? null;
        return $accountNumber || $typed === null || $typed === '' ? (string) $customer['phone'] : loose_phone($typed);
    }
    if ($needsAccount && accounts_enabled()) {
        throw new HttpError(401, $signInMessage);
    }
    return loose_phone($in['phone'] ?? null);
}

/** The admin panel page of an offer. */
function admin_offer_link(string $id): string
{
    return panel_url('/yonetim/teklif/?id=' . rawurlencode($id));
}

/** Who a customer event about a part request goes to. */
function request_target(array $request): array
{
    return [
        'phone' => $request['phone'] ?? null,
        'phoneVerified' => ($request['phoneVerified'] ?? false) === true,
        'kind' => 'request',
        'id' => (string) $request['id'],
    ];
}

function offers_create(): array
{
    rate_limit('offer', 10, 86400);
    $in = input();
    // Offers need an account (when accounts are on); the account's number is the seller's contact number.
    $phone = customer_phone($in, 'Teklif göndermek için giriş yap.', true, true);
    $email = normalize_email($in['email'] ?? null);
    turnstile_check();
    $rawFields = is_array($in['fields'] ?? null) ? $in['fields'] : throw new HttpError(400, 'Geçersiz teklif.');
    $fields = [];
    foreach (OFFER_TEXT_FIELDS as $key => [$max, $required, $label]) {
        $fields[$key] = text_field($rawFields, $key, $max, $required, $label);
    }
    $fields['hasBox'] = ($rawFields['hasBox'] ?? false) === true;
    $fields['hasInvoice'] = ($rawFields['hasInvoice'] ?? false) === true;
    if (!is_array($in['photos'] ?? null) || count($in['photos']) < 1) {
        throw new HttpError(422, 'En az bir fotoğraf ekle.');
    }
    $trade = offer_trade($in['trade'] ?? null);

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = random_id('teklif');
        $photos = claim_customer_photos($in['photos'], 'offer:' . $id, MAX_PHOTOS_PER_OFFER);
        $seqStmt = $pdo->prepare("SELECT value FROM settings WHERE name = 'offer_seq' FOR UPDATE");
        $seqStmt->execute();
        $seq = (int) $seqStmt->fetchColumn() + 1;
        $pdo->prepare("REPLACE INTO settings (name, value) VALUES ('offer_seq', ?)")->execute([(string) $seq]);
        $now = iso_now();
        $offer = [
            'id' => $id,
            'number' => sprintf('KZ-%s-%04d', gmdate('Y'), $seq),
            'ownerPhone' => $phone,
            'createdAt' => $now,
            'updatedAt' => $now,
            'status' => 'inceleniyor',
            'fields' => $fields,
            'photos' => $photos,
            'quotedPrice' => null,
            'events' => [['id' => $id . '_e0', 'at' => $now, 'kind' => 'olusturuldu', 'status' => 'inceleniyor']],
            'isSample' => false,
            'phoneVerified' => false,
        ];
        if ($trade !== null) {
            $offer['trade'] = $trade;
        }
        write_record('offer', $id, $offer, null, current_owner());
        $key = store_key('offer', $id);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    notify_event('admin-new-offer', "offer:$id", [], ['number' => $offer['number'], 'title' => $fields['title'], 'link' => admin_offer_link($id)]);
    notify_event('offer-received', "offer:$id", offer_target($offer), offer_vars($offer));
    return ['offer' => seller_view($offer), 'key' => $key, 'email' => record_email('offer', $id, $in)];
}

/**
 * The listing a seller wants in exchange. Only a listing on sale can be picked; its title and price are copied
 * from the listing record, never taken from the form.
 */
function offer_trade(mixed $value): ?array
{
    if ($value === null) {
        return null;
    }
    $listingId = is_array($value) ? ($value['listingId'] ?? null) : null;
    $row = is_string($listingId) && preg_match('/^[A-Za-z0-9_-]{1,64}$/', $listingId) === 1 ? fetch_record('listing', $listingId) : null;
    $listing = $row === null ? null : decode_record($row);
    if ($listing === null || ($listing['status'] ?? '') !== 'yayinda') {
        throw new HttpError(422, 'Takas için seçtiğin ilan artık satışta değil. Başka bir ilan seç ya da takası kaldır.');
    }
    return ['listingId' => $listingId, 'listingTitle' => (string) ($listing['title'] ?? ''), 'listingPrice' => (int) round(listing_price($listing) ?? 0)];
}

/** The exchange listing as it is now: its price only while it is on sale; "yok" once deleted. */
function trade_listing(array $trade): array
{
    $row = fetch_record('listing', (string) ($trade['listingId'] ?? ''));
    if ($row === null) {
        return ['title' => (string) ($trade['listingTitle'] ?? ''), 'price' => null, 'status' => 'yok'];
    }
    $listing = decode_record($row);
    $status = (string) ($listing['status'] ?? '');
    $price = in_array($status, ALERT_STATUSES, true) ? listing_price($listing) : null;
    return ['title' => (string) ($listing['title'] ?? ''), 'price' => $price === null ? null : (int) round($price), 'status' => $status];
}

/** The customer's own offers, by the keys their browser kept. Unknown or wrong keys are skipped. */
function offers_mine(): array
{
    $items = input()['items'] ?? null;
    if (!is_array($items) || count($items) > 50) {
        throw new HttpError(400, 'Geçersiz istek.');
    }
    $offers = [];
    $missing = [];
    foreach ($items as $item) {
        $id = is_array($item) && is_string($item['id'] ?? null) ? $item['id'] : '';
        try {
            $offers[] = seller_view(decode_record(customer_record('offer', $id, $item['key'] ?? null)));
        } catch (HttpError) {
            $missing[] = $id;
        }
    }
    return ['offers' => $offers, 'missing' => $missing];
}

function offers_reply(): array
{
    $in = input();
    $message = text_field($in, 'message', 1000);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $row = customer_record_access('offer', $in['id'] ?? null, $in['key'] ?? null, true);
        $offer = decode_record($row);
        if (($offer['status'] ?? '') !== 'bilgi-bekleniyor') {
            throw new HttpError(422, 'Bu teklif için şu an bilgi beklenmiyor.');
        }
        $photos = claim_customer_photos($in['photos'] ?? [], 'offer:' . $offer['id'], MAX_PHOTOS_PER_OFFER);
        if ($message === '' && !$photos) {
            throw new HttpError(422, 'Bir mesaj yaz ya da fotoğraf ekle.');
        }
        $now = iso_now();
        $event = ['id' => $offer['id'] . '_e' . count($offer['events'] ?? []), 'at' => $now, 'kind' => 'kullanici-yaniti', 'status' => 'inceleniyor'];
        if ($message !== '') {
            $event['message'] = $message;
        }
        if ($photos) {
            $event['photos'] = $photos;
        }
        $offer['events'][] = $event;
        $offer['photos'] = array_merge($offer['photos'] ?? [], $photos);
        $offer['status'] = 'inceleniyor';
        $offer['updatedAt'] = $now;
        write_record('offer', $offer['id'], $offer, $row);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    $id = (string) $offer['id'];
    notify_event('admin-offer-reply', "offer:$id", [], ['number' => (string) ($offer['number'] ?? ''), 'link' => admin_offer_link($id)]);
    return ['offer' => seller_view($offer)];
}

/** The seller accepts or declines our price offer ("teklif-verildi"). */
function offers_decide(): array
{
    $in = input();
    $accept = ($in['accept'] ?? null) === true;
    $message = $accept ? '' : text_field($in, 'message', 1000);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $row = customer_record_access('offer', $in['id'] ?? null, $in['key'] ?? null, true);
        $offer = decode_record($row);
        if (($offer['status'] ?? '') !== 'teklif-verildi') {
            throw new HttpError(422, 'Bu teklif için bekleyen bir fiyat teklifi yok.');
        }
        $status = $accept ? 'kabul-edildi' : 'reddedildi';
        $now = iso_now();
        $event = ['id' => $offer['id'] . '_e' . count($offer['events'] ?? []), 'at' => $now, 'kind' => 'satici-karari', 'status' => $status];
        if ($message !== '') {
            $event['message'] = $message;
        }
        $offer['events'][] = $event;
        $offer['status'] = $status;
        $offer['updatedAt'] = $now;
        write_record('offer', $offer['id'], $offer, $row);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    $id = (string) $offer['id'];
    notify_event('admin-offer-decision', "offer:$id", [], [
        'number' => (string) ($offer['number'] ?? ''),
        'decision' => $accept ? 'kabul etti' : 'reddetti',
        'link' => admin_offer_link($id),
    ]);
    return ['offer' => seller_view($offer)];
}

/* ------------------------- Interests and part requests ------------------- */

function interests_create(): array
{
    rate_limit('interest', 20, 86400);
    require_member('İlgini bildirmek için giriş yap.');
    $in = input();
    turnstile_check();
    $email = normalize_email($in['email'] ?? null);
    // "Birlikte almak istiyorum": several listings in one request; the first one stands for the request.
    $bundle = array_key_exists('listingIds', $in) ? bundle_items($in['listingIds']) : null;
    $listingId = $bundle === null ? record_id($in['listingId'] ?? null) : $bundle[0]['listingId'];
    $listing = fetch_record('listing', $listingId);
    if ($listing === null || (int) $listing['is_public'] !== 1) {
        throw new HttpError(404, 'İlan bulunamadı.');
    }
    $name = text_field($in, 'name', 80, true, 'Ad');
    if (mb_strlen($name) < 2) {
        throw new HttpError(422, 'Adını yaz.');
    }
    $phone = customer_phone($in, '');
    $options = clean_visit_options($in['visitOptions'] ?? null, meeting_settings(), new DateTimeImmutable('now'));
    $listingData = decode_record($listing);
    $interest = [
        'id' => random_id('ilgi'),
        'listingId' => $listingId,
        'listingTitle' => $bundle === null ? (string) ($listingData['title'] ?? '') : bundle_title($bundle),
        'name' => $name,
        'phone' => $phone,
        'message' => text_field($in, 'message', 1000),
        'createdAt' => iso_now(),
        'handled' => false,
        'phoneVerified' => false,
        // Left while the listing was reserved: this visitor is waiting in line for it.
        'queued' => $bundle === null && ($listingData['status'] ?? '') === 'rezerve',
    ];
    if ($bundle !== null) {
        $interest['bundle'] = $bundle;
    }
    if ($options !== []) {
        $interest['visit'] = ['options' => $options, 'status' => 'bekliyor'];
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        write_record('interest', $interest['id'], $interest, null, current_owner());
        $key = store_key('interest', $interest['id']);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    $ref = 'interest:' . $interest['id'];
    $vars = ['listingTitle' => $interest['listingTitle'], 'listing' => mail_listing_card($listingData)];
    if ($bundle !== null) {
        $vars += ['bundleCount' => count($bundle), 'listings' => bundle_cards($bundle), 'price' => format_try(bundle_total($bundle))];
    }
    notify_event('admin-new-interest', $ref, [], $vars + ['link' => panel_url('/yonetim/ilgi/')]);
    notify_event('interest-received', $ref, ['phone' => $phone, 'phoneVerified' => $interest['phoneVerified'], 'kind' => 'interest', 'id' => $interest['id']],
        $vars + ['link' => panel_url('/ilan/?id=' . rawurlencode($listingId))]);
    return [
        'ok' => true,
        'key' => $key,
        'interest' => customer_interest_view($interest),
        'email' => record_email('interest', $interest['id'], $in),
    ];
}

function requests_create(): array
{
    rate_limit('request', 20, 86400);
    require_member('Parça talebi göndermek için giriş yap.');
    $in = input();
    $phone = customer_phone($in, '');
    $email = normalize_email($in['email'] ?? null);
    turnstile_check();
    $category = $in['category'] ?? null;
    if (!in_array($category, LISTING_CATEGORIES, true)) {
        throw new HttpError(422, 'Kategori seç.');
    }
    $budget = $in['maxBudget'] ?? null;
    if ($budget !== null && (!is_int($budget) || $budget < 0 || $budget > 100000000)) {
        throw new HttpError(422, 'Bütçeyi rakamla yaz.');
    }
    $part = text_field($in, 'part', 120, true, 'Aranan parça');
    $name = text_field($in, 'name', 80, true, 'Ad');
    if (mb_strlen($part) < 3 || mb_strlen($name) < 2) {
        throw new HttpError(422, 'Aradığın parçayı ve adını yaz.');
    }
    $request = [
        'id' => random_id('talep'),
        'part' => $part,
        'category' => $category,
        'maxBudget' => $budget,
        'note' => text_field($in, 'note', 1000),
        'name' => $name,
        'phone' => $phone,
        'createdAt' => iso_now(),
        'handled' => false,
        'phoneVerified' => false,
    ];
    write_record('request', $request['id'], $request, null, current_owner());
    $key = store_key('request', $request['id']);
    $ref = 'request:' . $request['id'];
    notify_event('admin-new-request', $ref, [], ['part' => $part, 'link' => panel_url('/yonetim/talepler/')]);
    notify_event('request-received', $ref, request_target($request), ['part' => $part, 'link' => panel_url('/hesabim/')]);
    return ['request' => customer_request_view($request), 'key' => $key, 'email' => record_email('request', $request['id'], $in)];
}

function requests_withdraw(): array
{
    $in = input();
    $row = customer_record_access('request', $in['id'] ?? null, $in['key'] ?? null);
    $part = mb_strimwidth((string) (decode_record($row)['part'] ?? ''), 0, 40, '…');
    db()->prepare('DELETE FROM records WHERE kind = ? AND id = ?')->execute(['request', $row['id']]);
    db()->prepare('DELETE FROM record_keys WHERE kind = ? AND id = ?')->execute(['request', $row['id']]);
    notify_event('admin-request-withdrawn', 'request:' . $row['id'], [], ['part' => $part, 'link' => panel_url('/yonetim/talepler/')]);
    return ['ok' => true];
}

/**
 * POST admin/request-notify {requestId, listingId}: texts the customer that a part they asked for is listed.
 * An admin decides the match; each request can be notified about a listing once.
 */
function admin_request_notify(): array
{
    require_user();
    $in = input();
    $request = fetch_record('request', record_id($in['requestId'] ?? null));
    $listing = fetch_record('listing', record_id($in['listingId'] ?? null));
    if ($request === null || $listing === null || (int) $listing['is_public'] !== 1) {
        throw new HttpError(404, 'Talep ya da yayındaki ilan bulunamadı.');
    }
    $data = decode_record($request);
    $ref = 'request:' . $request['id'];
    $detail = 'ilan ' . $listing['id'];
    $done = db()->prepare("SELECT COUNT(*) FROM notifications WHERE record_ref = ? AND purpose = 'part-found' AND status = 'sent' AND detail = ?");
    $done->execute([$ref, $detail]);
    if ((int) $done->fetchColumn() > 0) {
        throw new HttpError(409, 'Bu talep için bu ilanla zaten haber verildi.');
    }
    $target = request_target($data);
    $bySms = event_channel_on('part-found', 'sms') && sms_enabled() && $target['phoneVerified'] && sms_reachable($target['phone']);
    $byMail = event_channel_on('part-found', 'mail') && customer_mail_enabled() && record_emails('request', $target['id']) !== [];
    if (!$bySms && !$byMail) {
        throw new HttpError(422, 'Bu talebe SMS ya da e-postayla ulaşılamıyor; telefonla ara.');
    }
    $lastId = (int) db()->query('SELECT COALESCE(MAX(id), 0) FROM notifications')->fetchColumn();
    $sent = deliver_event('part-found', $ref, $target, [
        'part' => (string) ($data['part'] ?? 'aradığın parça'),
        'listingTitle' => (string) (decode_record($listing)['title'] ?? ''),
        'listing' => mail_listing_card(decode_record($listing)),
        'link' => panel_url('/ilan/?id=' . rawurlencode((string) $listing['id'])),
    ]);
    if (!$sent['sms'] && $sent['mail'] === 0) {
        throw new HttpError(502, 'Bildirim gönderilemedi. Ayrıntı için bildirim kayıtlarına bak.');
    }
    // The listing id is kept in the log detail so the same match is not sent twice.
    db()->prepare("UPDATE notifications SET detail = ? WHERE id > ? AND record_ref = ? AND purpose = 'part-found' AND status = 'sent'")
        ->execute([$detail, $lastId, $ref]);
    audit('parca-bulundu-bildir', $ref, $detail);
    return ['ok' => true, 'sent' => $sent, 'notifications' => recent_notifications()];
}
