<?php
declare(strict_types=1);

/*
 * What a listed device cost Kurozen: the purchase price and extra costs (repair, parts, cleaning). Admin only, in
 * its own table: the listing record is served whole to the public (data/public, share pages, mail cards), so a
 * cost there would leak. Feeds the "Raporlar" page (gross profit).
 */

const COST_MAX = 10_000_000;

function cost_out(array $row): array
{
    return [
        'listingId' => (string) $row['listing_id'],
        'purchaseCost' => $row['purchase_cost'] === null ? null : (int) $row['purchase_cost'],
        'extraCost' => (int) $row['extra_cost'],
        'note' => (string) $row['note'],
        'updatedAt' => iso($row['updated_at']),
    ];
}

function cost_amount(mixed $value, string $what, bool $nullable): ?int
{
    if ($value === null && $nullable) {
        return null;
    }
    if (!is_int($value) || $value < 0 || $value > COST_MAX) {
        throw new HttpError(422, "$what 0 ile 10.000.000 ₺ arasında, kuruşsuz bir tutar olmalı.");
    }
    return $value;
}

/** GET admin/costs: every cost record. */
function admin_costs(): array
{
    require_user();
    $rows = db()->query('SELECT * FROM listing_costs ORDER BY updated_at DESC')->fetchAll();
    return ['costs' => array_map('cost_out', $rows)];
}

/**
 * POST admin/cost {listingId, purchaseCost: int|null, extraCost: int, note}. 0 is a real cost (a trade-in, a gift);
 * no purchase cost, no extra cost and no note removes the record.
 */
function admin_cost_save(): array
{
    $user = require_user();
    $in = input();
    $id = record_id($in['listingId'] ?? null);
    if (fetch_record('listing', $id) === null) {
        throw new HttpError(404, 'İlan bulunamadı.');
    }
    $purchase = cost_amount($in['purchaseCost'] ?? null, 'Alış maliyeti', true);
    $extra = cost_amount($in['extraCost'] ?? 0, 'Ek masraf', false);
    $note = text_field($in, 'note', 200, false, 'Not');
    if ($purchase === null && $extra === 0 && $note === '') {
        db()->prepare('DELETE FROM listing_costs WHERE listing_id = ?')->execute([$id]);
        audit('cost-save', 'listing:' . $id, 'Maliyet kaldırıldı');
        return ['cost' => null];
    }
    db()->prepare('REPLACE INTO listing_costs (listing_id, purchase_cost, extra_cost, note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$id, $purchase, $extra, $note, $user['id'], now_utc()]);
    audit('cost-save', 'listing:' . $id, 'Maliyet kaydedildi');
    $stmt = db()->prepare('SELECT * FROM listing_costs WHERE listing_id = ?');
    $stmt->execute([$id]);
    return ['cost' => cost_out($stmt->fetch())];
}
