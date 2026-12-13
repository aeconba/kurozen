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
