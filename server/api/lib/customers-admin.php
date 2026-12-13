<?php
declare(strict_types=1);

/*
 * Admin: the Customers tab. Accounts with their history, bans of an e-mail address and phone number (kept only as
 * hashes) and, as a last resort, blocking a connection by the hash of its IP address (the address is never stored).
 */

const CUSTOMER_ONLINE_SECONDS = 300;
const IP_BLOCK_DAYS = [0, 1, 7, 30];
const ADMIN_ROUTE_PREFIXES = ['auth/', 'users/', 'admin/', 'messages/'];

function ban_hash(string $kind, string $value): string
{
    return private_hash('ban', $kind, $value);
}

/** True when the address or the number belongs to a banned customer. */
function is_banned(?string $email, ?string $phone): bool
{
    $hashes = [];
    if ($email !== null && $email !== '') {
        $hashes[] = ban_hash('email', $email);
    }
    if ($phone !== null && $phone !== '') {
        $hashes[] = ban_hash('phone', $phone);
    }
    if ($hashes === []) {
        return false;
    }
    $stmt = db()->prepare('SELECT 1 FROM customer_bans WHERE value_hash IN (' . implode(',', array_fill(0, count($hashes), '?')) . ') LIMIT 1');
    $stmt->execute($hashes);
    return $stmt->fetchColumn() !== false;
}

/**
 * Refuses blocked connections. Admin routes and signed-in admins pass, so a block never locks the shop out of its
 * own panel (an admin may share the blocked address, as a home or mobile network often does).
 */
function customer_gate(string $route): void
{
    foreach (ADMIN_ROUTE_PREFIXES as $prefix) {
        if (str_starts_with($route, $prefix)) {
            return;
        }
    }
    try {
        if (current_user() !== null) {
            return;
        }
        $stmt = db()->prepare('SELECT 1 FROM ip_blocks WHERE ip_hash = ? AND (until IS NULL OR until > ?)');
        $stmt->execute([private_hash('form', client_ip()), now_utc()]);
        $blocked = $stmt->fetchColumn() !== false;
    } catch (PDOException) {
        return; // Not set up yet.
    }
    if ($blocked) {
        throw new HttpError(403, 'Bu bağlantıdan erişim engellendi.');
    }
}

/** @return list<array> customers with their record count and block state, optionally only one */
function customer_rows(?int $id = null): array
{
    $sql = "SELECT c.*,
            (SELECT COUNT(*) FROM records r WHERE r.owner = CONCAT('c:', c.id))
              + (SELECT COUNT(*) FROM price_alerts a WHERE a.customer_id = c.id) AS record_count,
            EXISTS(SELECT 1 FROM ip_blocks b WHERE (b.customer_id = c.id OR b.ip_hash = c.last_ip_hash) AND (b.until IS NULL OR b.until > ?)) AS ip_blocked
        FROM customers c";
    $args = [now_utc()];
    if ($id !== null) {
        $sql .= ' WHERE c.id = ?';
        $args[] = $id;
    }
    $sql .= ' ORDER BY c.deleted_at IS NOT NULL, COALESCE(c.last_seen_at, c.created_at) DESC';
    $stmt = db()->prepare($sql);
    $stmt->execute($args);
    return array_map('customer_row', $stmt->fetchAll());
}

function customer_row(array $c): array
{
    $status = $c['deleted_at'] !== null ? 'deleted' : ($c['banned_at'] !== null ? 'banned' : 'active');
    $seen = $c['last_seen_at'];
    return [
        'id' => (int) $c['id'],
        'name' => (string) $c['name'],
        'email' => $c['email'],
        'phone' => (string) $c['phone'],
        'createdAt' => iso($c['created_at']),
        'lastLoginAt' => iso($c['last_login_at']),
        'lastSeenAt' => iso($seen),
        'deletedAt' => iso($c['deleted_at']),
        'online' => $status === 'active' && $seen !== null && strtotime($seen . ' UTC') > time() - CUSTOMER_ONLINE_SECONDS,
        'status' => $status,
        'ipBlocked' => (bool) $c['ip_blocked'],
        'records' => (int) $c['record_count'],
    ];
}

/** The customer row of `id` in the request body, or 404. */
function customer_from_input(): array
{
    $id = input()['id'] ?? null;
    if (!is_int($id) || $id < 1) {
        throw new HttpError(422, 'Müşteri seçilmedi.');
    }
    $stmt = db()->prepare('SELECT * FROM customers WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->fetch() ?: throw new HttpError(404, 'Müşteri bulunamadı.');
}

/** GET admin/customers */
function admin_customers(): array
{
    require_user();
    $customers = customer_rows();
    $count = static fn (callable $test): int => count(array_filter($customers, $test));
    return [
        'customers' => $customers,
        'counts' => [
            'total' => $count(static fn (array $c): bool => $c['status'] !== 'deleted'),
            'online' => $count(static fn (array $c): bool => $c['online']),
            'deleted' => $count(static fn (array $c): bool => $c['status'] === 'deleted'),
            'banned' => $count(static fn (array $c): bool => $c['status'] === 'banned'),
        ],
    ];
}

/** GET admin/customer&id=N: one customer and everything they left on the site, newest first. */
function admin_customer(): array
{
    require_user();
    $id = $_GET['id'] ?? '';
    $row = is_string($id) && ctype_digit($id) ? (customer_rows((int) $id)[0] ?? null) : null;
    if ($row === null) {
        throw new HttpError(404, 'Müşteri bulunamadı.');
    }
    $records = [];
    $stmt = db()->prepare('SELECT * FROM records WHERE owner = ?');
    $stmt->execute(['c:' . $row['id']]);
    foreach ($stmt->fetchAll() as $record) {
        $data = decode_record($record);
        $kind = (string) $record['kind'];
        $records[] = [
            'kind' => $kind === 'build-request' ? 'build' : $kind,
            'id' => (string) $record['id'],
            'title' => match ($kind) {
                'offer' => trim(($data['number'] ?? '') . ' ' . ($data['fields']['title'] ?? '')),
                'interest' => (string) ($data['listingTitle'] ?? ''),
                'request' => (string) ($data['part'] ?? ''),
                'build-request' => 'Sistem talebi · ' . number_format((float) ($data['budget'] ?? 0), 0, ',', '.') . ' ₺',
                default => (string) $record['id'],
            },
            'status' => isset($data['status']) ? (string) $data['status'] : null,
            'createdAt' => iso($record['created_at']),
        ];
    }
    $alerts = db()->prepare('SELECT id, listing_id, created_at FROM price_alerts WHERE customer_id = ?');
    $alerts->execute([$row['id']]);
    foreach ($alerts->fetchAll() as $alert) {
        $listing = fetch_record('listing', (string) $alert['listing_id']);
        $records[] = [
            'kind' => 'alert',
            'id' => (string) $alert['id'],
            'title' => $listing === null ? (string) $alert['listing_id'] : (string) (decode_record($listing)['title'] ?? ''),
            'status' => null,
            'createdAt' => iso($alert['created_at']),
            'listingId' => (string) $alert['listing_id'],
        ];
    }
    usort($records, static fn (array $a, array $b): int => strcmp((string) $b['createdAt'], (string) $a['createdAt']));
    return ['customer' => $row, 'records' => $records];
}

/** POST admin/customer-ban {id}: bans the address and number for good, closes the account and ends its sessions. */
function admin_customer_ban(): array
{
    require_user();
    $customer = customer_from_input();
    if ($customer['deleted_at'] !== null) {
        throw new HttpError(409, 'Silinmiş bir hesap yasaklanamaz.');
    }
    $pdo = db();
    $insert = $pdo->prepare('INSERT IGNORE INTO customer_bans (value_hash, kind, customer_id, created_at) VALUES (?, ?, ?, ?)');
    foreach (['email' => (string) $customer['email'], 'phone' => (string) $customer['phone']] as $kind => $value) {
        if ($value !== '') {
            $insert->execute([ban_hash($kind, $value), $kind, $customer['id'], now_utc()]);
        }
    }
    $pdo->prepare('UPDATE customers SET banned_at = ? WHERE id = ?')->execute([now_utc(), $customer['id']]);
    $pdo->prepare('DELETE FROM customer_sessions WHERE customer_id = ?')->execute([$customer['id']]);
    $pdo->prepare('DELETE FROM email_codes WHERE email = ?')->execute([(string) $customer['email']]);
    audit('customer-ban', 'c:' . $customer['id'], (string) $customer['name']);
    return ['customer' => customer_rows((int) $customer['id'])[0]];
}

/** POST admin/customer-unban {id} */
function admin_customer_unban(): array
{
    require_user();
    $customer = customer_from_input();
    db()->prepare('DELETE FROM customer_bans WHERE customer_id = ?')->execute([$customer['id']]);
    db()->prepare('UPDATE customers SET banned_at = NULL WHERE id = ?')->execute([$customer['id']]);
    audit('customer-unban', 'c:' . $customer['id'], (string) $customer['name']);
    return ['customer' => customer_rows((int) $customer['id'])[0]];
}

/** POST admin/ip-block {id, days: 0|1|7|30}: blocks the customer's last connection; 0 is without end. */
function admin_ip_block(): array
{
    $user = require_user();
    $customer = customer_from_input();
    $days = input()['days'] ?? null;
    if (!is_int($days) || !in_array($days, IP_BLOCK_DAYS, true)) {
        throw new HttpError(422, 'Engel süresi 1, 7, 30 gün ya da süresiz olmalı.');
    }
    if (empty($customer['last_ip_hash'])) {
        throw new HttpError(409, 'Bu müşterinin bağlantı bilgisi yok.');
    }
    $until = $days === 0 ? null : gmdate('Y-m-d H:i:s', time() + $days * 86400);
    db()->prepare('REPLACE INTO ip_blocks (ip_hash, customer_id, until, created_by, created_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([$customer['last_ip_hash'], $customer['id'], $until, $user['id'], now_utc()]);
    audit('ip-block', 'c:' . $customer['id'], $days === 0 ? 'Süresiz' : "$days gün");
    return ['customer' => customer_rows((int) $customer['id'])[0]];
}

/** POST admin/ip-unblock {id} */
function admin_ip_unblock(): array
{
    require_user();
    $customer = customer_from_input();
    db()->prepare('DELETE FROM ip_blocks WHERE customer_id = ? OR ip_hash = ?')->execute([$customer['id'], (string) ($customer['last_ip_hash'] ?? '')]);
    audit('ip-unblock', 'c:' . $customer['id'], (string) $customer['name']);
    return ['customer' => customer_rows((int) $customer['id'])[0]];
}
