<?php
declare(strict_types=1);

/*
 * PC Toplama Sihirbazı. The parts catalog itself ships with the site (src/lib/pc-catalog.ts); the server keeps only
 * what the panel adds (parts, game images) and what customers save (their builds, max WIZARD_BUILD_LIMIT each).
 */

const WIZARD_SLOTS = ['cpu', 'board', 'ram', 'gpu', 'storage', 'psu', 'case', 'cooler'];
const WIZARD_SOCKETS = ['AM4', 'AM5', 'LGA1200', 'LGA1700', 'LGA1851'];
const WIZARD_MEMORY = ['DDR4', 'DDR5'];
const WIZARD_BOARD_FORMS = ['E-ATX', 'ATX', 'Micro-ATX', 'Mini-ITX'];
const WIZARD_CASE_FORMS = ['Full Tower', 'Mid Tower', 'Mini Tower (mATX)', 'Mini-ITX'];
const WIZARD_STORAGE = ['NVMe Gen5', 'NVMe Gen4', 'NVMe Gen3', 'SATA SSD', 'HDD'];
const WIZARD_PSU_RATINGS = ['80+ Standart', '80+ Bronze', '80+ Gold', '80+ Platinum'];
const WIZARD_PSU_MODULAR = ['Tam modüler', 'Yarı modüler', 'Modüler değil'];
const WIZARD_COOLER_KINDS = ['Hava', 'Sıvı (AIO)'];
const WIZARD_BUILD_LIMIT = 20;
const WIZARD_PART_LIMIT = 500;

function wizard_enum(array $in, string $key, array $allowed, string $message): string
{
    $value = $in[$key] ?? null;
    if (!is_string($value) || !in_array($value, $allowed, true)) {
        throw new HttpError(422, $message);
    }
    return $value;
}

function wizard_number(array $in, string $key, float $min, float $max, string $message, bool $integer = true): int|float
{
    $value = $in[$key] ?? null;
    if (!(is_int($value) || (!$integer && is_float($value))) || $value < $min || $value > $max) {
        throw new HttpError(422, $message);
    }
    return $integer ? (int) $value : round((float) $value, 2);
}

function wizard_enum_list(array $in, string $key, array $allowed, string $message): array
{
    $value = $in[$key] ?? null;
    if (!is_array($value) || !array_is_list($value) || $value === []) {
        throw new HttpError(422, $message);
    }
    $clean = [];
    foreach ($value as $item) {
        if (!is_string($item) || !in_array($item, $allowed, true)) {
            throw new HttpError(422, $message);
        }
        $clean[$item] = true;
    }
    return array_keys($clean);
}

/** A part the panel adds: the fields the wizard's checks read, each checked here. */
function wizard_clean_part(array $in): array
{
    $slot = wizard_enum($in, 'slot', WIZARD_SLOTS, 'Parça türünü seç.');
    $name = text_field($in, 'name', 120, true, 'Model adı');
    if (mb_strlen($name) < 2) {
        throw new HttpError(422, 'Model adını yaz.');
    }
    $part = ['slot' => $slot, 'name' => $name, 'brand' => text_field($in, 'brand', 40)];
    $equivalent = static function () use ($in): string {
        $value = $in['equivalent'] ?? null;
        if (!is_string($value) || !preg_match('/^[a-z0-9-]{2,64}$/', $value)) {
            throw new HttpError(422, 'Performans tahmini için katalogdan benzer bir model seç.');
        }
        return $value;
    };
    switch ($slot) {
        case 'cpu':
            $igpu = $in['igpu'] ?? null;
            if ($igpu !== null && (!is_string($igpu) || mb_strlen(trim($igpu)) > 60)) {
                throw new HttpError(422, 'Dahili grafik adı en fazla 60 karakter olabilir.');
            }
            $part += [
                'socket' => wizard_enum($in, 'socket', WIZARD_SOCKETS, 'Soketi seç.'),
                'memory' => wizard_enum_list($in, 'memory', WIZARD_MEMORY, 'Desteklenen bellek türünü seç.'),
                'cores' => wizard_number($in, 'cores', 1, 128, 'Çekirdek sayısını yaz.'),
                'threads' => wizard_number($in, 'threads', 1, 256, 'İş parçacığı sayısını yaz.'),
                'boostGhz' => wizard_number($in, 'boostGhz', 1, 7, 'Turbo hızını GHz olarak yaz.', false),
                'power' => wizard_number($in, 'power', 10, 500, 'Güç tüketimini W olarak yaz.'),
                'igpu' => $igpu === null || trim($igpu) === '' ? null : trim($igpu),
                'boxCooler' => ($in['boxCooler'] ?? false) === true,
                'equivalent' => $equivalent(),
            ];
            break;
        case 'gpu':
            $part += [
                'vram' => wizard_number($in, 'vram', 1, 64, 'Video belleğini GB olarak yaz.'),
                'power' => wizard_number($in, 'power', 10, 700, 'Güç tüketimini W olarak yaz.'),
                'equivalent' => $equivalent(),
            ];
            break;
        case 'board':
            $part += [
                'socket' => wizard_enum($in, 'socket', WIZARD_SOCKETS, 'Soketi seç.'),
                'chipset' => text_field($in, 'chipset', 20, true, 'Yonga seti'),
                'form' => wizard_enum($in, 'form', WIZARD_BOARD_FORMS, 'Anakart boyutunu seç.'),
                'memory' => wizard_enum($in, 'memory', WIZARD_MEMORY, 'Bellek türünü seç.'),
            ];
            break;
        case 'ram':
            $part += [
                'memory' => wizard_enum($in, 'memory', WIZARD_MEMORY, 'Bellek türünü seç.'),
                'capacity' => wizard_number($in, 'capacity', 2, 512, 'Toplam kapasiteyi GB olarak yaz.'),
                'sticks' => wizard_number($in, 'sticks', 1, 8, 'Modül sayısını yaz.'),
                'speed' => wizard_number($in, 'speed', 1000, 12000, 'Hızı MHz olarak yaz.'),
            ];
            break;
        case 'storage':
            $part += [
                'kind' => wizard_enum($in, 'kind', WIZARD_STORAGE, 'Depolama türünü seç.'),
                'capacity' => wizard_number($in, 'capacity', 32, 64000, 'Kapasiteyi GB olarak yaz.'),
            ];
            break;
        case 'psu':
            $part += [
                'watt' => wizard_number($in, 'watt', 150, 3000, 'Gücü W olarak yaz.'),
                'rating' => wizard_enum($in, 'rating', WIZARD_PSU_RATINGS, 'Verim sınıfını seç.'),
                'modular' => wizard_enum($in, 'modular', WIZARD_PSU_MODULAR, 'Kablo yapısını seç.'),
            ];
            break;
        case 'case':
            $part += ['form' => wizard_enum($in, 'form', WIZARD_CASE_FORMS, 'Kasa boyutunu seç.')];
            break;
        case 'cooler':
            $part += [
                'kind' => wizard_enum($in, 'kind', WIZARD_COOLER_KINDS, 'Soğutucu türünü seç.'),
                'sockets' => wizard_enum_list($in, 'sockets', WIZARD_SOCKETS, 'Desteklediği soketleri seç.'),
            ];
            break;
    }
    return $part;
}

function wizard_parts(): array
{
    $rows = db()->query("SELECT * FROM records WHERE kind = 'pc-part' ORDER BY created_at")->fetchAll();
    return array_map(static fn(array $row) => decode_record($row), $rows);
}

function wizard_game_images(): array
{
    $stored = json_decode(setting('wizard_games') ?? '{}', true);
    return is_array($stored) ? $stored : [];
}

function wizard_game_requirements(): array
{
    $stored = json_decode(setting('wizard_requirements') ?? '{}', true);
    return is_array($stored) ? $stored : [];
}

/** GET wizard/catalog: the parts the panel added, the game images and the panel's requirement overrides. Public. */
function wizard_catalog(): array
{
    return ['parts' => wizard_parts(), 'games' => (object) wizard_game_images(), 'requirements' => (object) wizard_game_requirements()];
}

/** One requirement text: trimmed, at most 200 characters; null when empty. Mirrors src/lib/game-requirements.ts. */
function wizard_req_text(mixed $value, string $field): ?string
{
    if ($value === null) {
        return null;
    }
    if (!is_string($value)) {
        throw new HttpError(422, $field . ' metin olmalı.');
    }
    $value = trim($value);
    if (mb_strlen($value) > 200) {
        throw new HttpError(422, $field . ' en fazla 200 karakter olabilir.');
    }
    return $value === '' ? null : $value;
}

function wizard_req_spec(mixed $value): ?array
{
    if ($value === null) {
        return null;
    }
    if (!is_array($value)) {
        throw new HttpError(422, 'Gereksinim seviyesi geçersiz.');
    }
    $labels = ['os' => 'İşletim sistemi', 'cpu' => 'İşlemci', 'gpu' => 'Ekran kartı', 'ram' => 'Bellek', 'storage' => 'Depolama'];
    $spec = [];
    foreach ($labels as $key => $label) {
        $text = wizard_req_text($value[$key] ?? null, $label);
        if ($text !== null) {
            $spec[$key] = $text;
        }
    }
    return $spec === [] ? null : $spec;
}

function wizard_clean_requirements(mixed $in): array
{
    if (!is_array($in)) {
        throw new HttpError(422, 'Geçersiz gereksinim.');
    }
    $source = is_array($in['source'] ?? null) ? $in['source'] : [];
    $url = wizard_req_text($source['url'] ?? null, 'Kaynak adresi');
    if ($url === null || !preg_match('~^https://[^\s/]+\.[^\s]+$~', $url)) {
        throw new HttpError(422, 'Kaynak adresi https:// ile başlamalı.');
    }
    $label = wizard_req_text($source['label'] ?? null, 'Kaynak adı') ?? 'Resmi sayfa';
    $checked = $in['checked'] ?? null;
    if (!is_string($checked) || !preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $checked)) {
        throw new HttpError(422, 'Kontrol tarihi geçersiz.');
    }
    $out = [];
    foreach (['min', 'rec'] as $tier) {
        $spec = wizard_req_spec($in[$tier] ?? null);
        if ($spec !== null) {
            $out[$tier] = $spec;
        }
    }
    $note = wizard_req_text($in['note'] ?? null, 'Not');
    if ($note !== null) {
        $out['note'] = $note;
    }
    return $out + ['source' => ['label' => $label, 'url' => $url], 'checked' => $checked];
}

/** POST admin/game-requirements {game, requirements|null}: replaces a game's built-in requirements, or null goes back to them. */
function admin_game_requirements(): array
{
    $user = require_user();
    $in = input();
    $game = $in['game'] ?? null;
    if (!is_string($game) || !preg_match('/^[a-z0-9]{1,20}$/', $game)) {
        throw new HttpError(422, 'Geçersiz oyun.');
    }
    $all = wizard_game_requirements();
    if (($in['requirements'] ?? null) === null) {
        unset($all[$game]);
    } else {
        $all[$game] = wizard_clean_requirements($in['requirements']);
    }
    $json = json_encode((object) $all, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (strlen($json) > 60000) {
        throw new HttpError(422, 'Gereksinim metinleri çok uzun; birkaç oyunu varsayılana döndür.');
    }
    db()->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)')
        ->execute(['wizard_requirements', $json]);
    audit('game-requirements', 'game:' . $game, isset($all[$game]) ? 'değişti' : 'varsayılana döndü', $user);
    return ['requirements' => (object) $all];
}

/** POST admin/pc-part {part}: adds or edits a panel part. */
function admin_pc_part(): array
{
    $user = require_user();
    $in = input()['part'] ?? null;
    if (!is_array($in)) {
        throw new HttpError(400, 'Geçersiz parça.');
    }
    $part = wizard_clean_part($in);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = isset($in['id']) && $in['id'] !== '' ? record_id($in['id']) : null;
        $row = $id === null ? null : (fetch_record('pc-part', $id, true) ?? throw new HttpError(404, 'Parça bulunamadı.'));
        if ($row === null && (int) $pdo->query("SELECT COUNT(*) FROM records WHERE kind = 'pc-part'")->fetchColumn() >= WIZARD_PART_LIMIT) {
            throw new HttpError(422, 'En fazla ' . WIZARD_PART_LIMIT . ' parça eklenebilir.');
        }
        $before = $row === null ? null : decode_record($row);
        $id ??= random_id('pp');
        $part = ['id' => $id] + $part + ['custom' => true, 'createdAt' => $before['createdAt'] ?? iso_now()];
        write_record('pc-part', $id, $part, $row);
        audit('pc-part-save', 'pc-part:' . $id, $part['name'], $user);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['part' => $part];
}

/** POST admin/pc-part-delete {id} */
function admin_pc_part_delete(): array
{
    $user = require_user();
    $id = record_id(input()['id'] ?? null);
    $row = fetch_record('pc-part', $id) ?? throw new HttpError(404, 'Parça bulunamadı.');
    db()->prepare("DELETE FROM records WHERE kind = 'pc-part' AND id = ?")->execute([$id]);
    audit('pc-part-delete', 'pc-part:' . $id, (string) (decode_record($row)['name'] ?? ''), $user);
    return ['ok' => true];
}

/** POST admin/game-image {game, photoId|null}: a game's picture on the FPS cards, or back to the name card. */
function admin_game_image(): array
{
    $user = require_user();
    $in = input();
    $game = $in['game'] ?? null;
    if (!is_string($game) || !preg_match('/^[a-z0-9]{1,20}$/', $game)) {
        throw new HttpError(422, 'Geçersiz oyun.');
    }
    $photoId = $in['photoId'] ?? null;
    $owner = 'game:' . $game;
    $images = wizard_game_images();
    $pdo = db();
    $pdo->beginTransaction();
    try {
        if ($photoId === null) {
            unset($images[$game]);
            release_photos($owner);
        } else {
            $photoId = record_id($photoId);
            $claim = $pdo->prepare('UPDATE photos SET owner = ?, is_public = 1 WHERE id = ? AND (owner IS NULL OR owner = ?)');
            $claim->execute([$owner, $photoId, $owner]);
            $exists = $pdo->prepare('SELECT COUNT(*) FROM photos WHERE id = ? AND owner = ?');
            $exists->execute([$photoId, $owner]);
            if ((int) $exists->fetchColumn() === 0) {
                throw new HttpError(422, 'Görsel bulunamadı; yeniden yükle.');
            }
            $images[$game] = $photoId;
            release_photos($owner, [$photoId]);
        }
        $pdo->prepare('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)')
            ->execute(['wizard_games', json_encode((object) $images)]);
        audit('game-image', $owner, $photoId === null ? 'kaldırıldı' : 'değişti', $user);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['games' => (object) $images];
}

/** A wizard selection: slot => part id, each id in the catalog's id format. */
function wizard_clean_selection(mixed $value): array
{
    if (!is_array($value)) {
        throw new HttpError(422, 'Geçersiz seçim.');
    }
    $selection = [];
    foreach ($value as $slot => $id) {
        if (!in_array($slot, WIZARD_SLOTS, true) || !is_string($id) || !preg_match('/^[a-z0-9_-]{1,64}$/i', $id)) {
            throw new HttpError(422, 'Geçersiz seçim.');
        }
        $selection[$slot] = $id;
    }
    if ($selection === []) {
        throw new HttpError(422, 'Kaydetmek için en az bir parça seç.');
    }
    return $selection;
}

function wizard_customer(): array
{
    return current_customer() ?? throw new HttpError(401, 'Sistemini kaydetmek için giriş yapmalısın.');
}

function wizard_own_builds(int $customerId): array
{
    $stmt = db()->prepare("SELECT * FROM records WHERE kind = 'pc-build' AND owner = ? ORDER BY updated_at DESC");
    $stmt->execute(['c:' . $customerId]);
    return array_map(static fn(array $row) => decode_record($row), $stmt->fetchAll());
}

/** GET wizard/builds: the signed-in customer's saved builds, newest first. */
function wizard_builds(): array
{
    return ['builds' => wizard_own_builds((int) wizard_customer()['id'])];
}

/** POST wizard/save {build: {id?, name, selection}} */
function wizard_save(): array
{
    $customer = wizard_customer();
    rate_limit('wizard-save', 60, 3600);
    $in = input()['build'] ?? null;
    if (!is_array($in)) {
        throw new HttpError(400, 'Geçersiz sistem.');
    }
    $name = text_field($in, 'name', 60, true, 'Sistem adı');
    $selection = wizard_clean_selection($in['selection'] ?? null);
    $owner = 'c:' . (int) $customer['id'];
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = isset($in['id']) && $in['id'] !== '' ? record_id($in['id']) : null;
        $row = null;
        if ($id !== null) {
            $row = fetch_record('pc-build', $id, true);
            if ($row === null || $row['owner'] !== $owner) {
                throw new HttpError(404, 'Kayıtlı sistem bulunamadı.');
            }
        } else {
            $count = $pdo->prepare("SELECT COUNT(*) FROM records WHERE kind = 'pc-build' AND owner = ?");
            $count->execute([$owner]);
            if ((int) $count->fetchColumn() >= WIZARD_BUILD_LIMIT) {
                throw new HttpError(422, 'En fazla ' . WIZARD_BUILD_LIMIT . ' sistem kaydedebilirsin; eskilerden birini sil.');
            }
        }
        $before = $row === null ? null : decode_record($row);
        $id ??= random_id('pcb');
        $now = iso_now();
        $build = ['id' => $id, 'name' => $name, 'selection' => $selection, 'createdAt' => $before['createdAt'] ?? $now, 'updatedAt' => $now];
        write_record('pc-build', $id, $build, $row, $owner);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['build' => $build];
}

/** POST wizard/delete {id} */
function wizard_delete(): array
{
    $customer = wizard_customer();
    $id = record_id(input()['id'] ?? null);
    $stmt = db()->prepare("DELETE FROM records WHERE kind = 'pc-build' AND id = ? AND owner = ?");
    $stmt->execute([$id, 'c:' . (int) $customer['id']]);
    if ($stmt->rowCount() === 0) {
        throw new HttpError(404, 'Kayıtlı sistem bulunamadı.');
    }
    return ['ok' => true];
}

/** The parts a build request was sent with from the wizard: [{slot, name}], plus the wizard address to reopen it. */
function wizard_request_parts(array $in): array
{
    $parts = $in['parts'] ?? null;
    if ($parts === null) {
        return [];
    }
    if (!is_array($parts) || !array_is_list($parts) || count($parts) > 10) {
        throw new HttpError(422, 'Parça listesi geçersiz.');
    }
    $clean = [];
    foreach ($parts as $part) {
        if (!is_array($part)) {
            throw new HttpError(422, 'Parça listesi geçersiz.');
        }
        $clean[] = ['slot' => wizard_enum($part, 'slot', WIZARD_SLOTS, 'Parça listesi geçersiz.'), 'name' => text_field($part, 'name', 120, true, 'Parça')];
    }
    $wizard = $in['wizard'] ?? '';
    if (!is_string($wizard) || !preg_match('/^[a-z0-9=&_-]{0,800}$/i', $wizard)) {
        throw new HttpError(422, 'Parça listesi geçersiz.');
    }
    return ['parts' => $clean, 'wizard' => $wizard];
}
