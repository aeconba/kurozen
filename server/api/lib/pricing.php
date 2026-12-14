<?php
declare(strict_types=1);

/*
 * Kurozen's own price data. Hardware is matched by a "model key" (rtx 3060 ti, rx 6700 xt, i5-12400f,
 * ryzen 5 5600x): the part of a name that decides the price. Same rules as src/lib/pricing.ts; both are checked
 * against scripts/fixtures/model-keys.json.
 */

/*
 * The public range needs five purchases and is rounded to 500 ₺, and it never says how many purchases it rests on:
 * with fewer, or finer steps, comparing answers before and after one purchase would give away what one seller was
 * paid. The panel (admin only) uses the finer TypeScript priceRange.
 */
const VALUATION_MIN = 5;
const VALUATION_DAYS = 365;
const VALUATION_ROUND = 500;

/**
 * Every model key in a text, GPUs first. A laptop graphics chip shares a desktop card's name but not its price, so
 * its key ends in "laptop" and the two are never pooled.
 */
function model_keys(string $text): array
{
    $lower = str_replace('İ', 'i', $text);
    $lower = str_replace("\u{0307}", '', mb_strtolower($lower));
    $lower = (string) preg_replace('/[\s\x{00a0}\x{2000}-\x{200b}\x{202f}\x{205f}\x{3000}]+/u', ' ', $lower);
    $mobile = preg_match('/(?<![a-z0-9])(laptop|mobile|max ?-?q|dizüstü|notebook)(?![a-z0-9])/u', $lower) === 1;
    $gpu = [];
    if (preg_match('/\b(rtx|gtx)\s*(\d{3,4})\s*(ti\s*super|ti|super)?(?![a-z0-9])/', $lower, $m) === 1) {
        $suffix = isset($m[3]) && $m[3] !== '' ? ' ' . preg_replace('/\s+/', ' ', $m[3]) : '';
        $gpu[] = "{$m[1]} {$m[2]}$suffix";
    }
    if (preg_match('/\brx\s*(\d{3,4})(m)?\s*(xtx|xt|gre)?(?![a-z0-9])/', $lower, $m) === 1) {
        $mobile = $mobile || (isset($m[2]) && $m[2] !== '');
        $gpu[] = 'rx ' . $m[1] . (isset($m[3]) && $m[3] !== '' ? ' ' . $m[3] : '');
    }
    if (preg_match('/\barc\s*([ab]\d{3})(?![a-z0-9])/', $lower, $m) === 1) {
        $gpu[] = 'arc ' . $m[1];
    }
    $keys = array_map(static fn (string $key): string => $mobile ? "$key laptop" : $key, $gpu);
    if (preg_match('/\bi([3579])\s*-?\s*(\d{4,5})([a-z]{0,2})(?![a-z0-9])/', $lower, $m) === 1) {
        $keys[] = "i{$m[1]}-{$m[2]}{$m[3]}";
    }
    if (preg_match('/\bryzen\s*([3579])\s*(\d{4})(x3d|xt|x|ge|g)?(?![a-z0-9])/', $lower, $m) === 1) {
        $keys[] = "ryzen {$m[1]} {$m[2]}" . ($m[3] ?? '');
    }
    return $keys;
}

function model_key(string $text): ?string
{
    return model_keys($text)[0] ?? null;
}

/** The middle half of the prices, rounded to 500 ₺; null below five prices. No count: see VALUATION_MIN. */
function price_range(array $values): ?array
{
    $count = count($values);
    if ($count < VALUATION_MIN) {
        return null;
    }
    sort($values);
    $at = static function (float $p) use ($values, $count): float {
        $index = $p * ($count - 1);
        $below = (int) floor($index);
        return $values[$below] + ($values[(int) ceil($index)] - $values[$below]) * ($index - $below);
    };
    return [
        'low' => (int) (round($at(0.25) / VALUATION_ROUND) * VALUATION_ROUND),
        'high' => (int) (round($at(0.75) / VALUATION_ROUND) * VALUATION_ROUND),
    ];
}

/** What Kurozen paid in the last year: accepted offers with a price, as [gpuKey, price]. */
function paid_prices(): array
{
    $since = gmdate('Y-m-d\TH:i:s', time() - VALUATION_DAYS * 86400);
    $stmt = db()->prepare("SELECT data FROM records WHERE kind = 'offer'
        AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'kabul-edildi'
        AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.updatedAt')) >= ?");
    $stmt->execute([$since]);
    $result = [];
    foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $json) {
        $offer = json_decode((string) $json, true);
        $price = $offer['quotedPrice'] ?? null;
        if (!is_array($offer) || !is_int($price) || $price <= 0 || ($offer['isSample'] ?? false) === true) {
            continue;
        }
        $result[] = [model_key((string) ($offer['fields']['gpu'] ?? '')), $price];
    }
    return $result;
}

/**
 * GET valuation&gpu= : a non-binding range from what Kurozen paid for systems with the same graphics card. Only
 * the graphics card: narrowing by processor too would let two answers be compared down to a single deal.
 * GET valuation&keys=[...] : the model keys of up to 50 names (lets the tests compare with the site's rules).
 */
function valuation(): array
{
    rate_limit('valuation', 60, 3600);
    if (isset($_GET['keys'])) {
        $names = json_decode((string) $_GET['keys'], true);
        if (!is_array($names) || count($names) > 50) {
            throw new HttpError(422, 'Geçersiz liste.');
        }
        return ['keys' => array_map(static fn (mixed $name): ?string => model_key(mb_substr(is_string($name) ? $name : '', 0, 200)), $names)];
    }
    $gpu = model_key(mb_substr((string) ($_GET['gpu'] ?? ''), 0, 200));
    $result = ['key' => $gpu, 'range' => null, 'basis' => null];
    if ($gpu === null) {
        return $result;
    }
    $range = price_range(array_column(array_filter(paid_prices(), static fn (array $row): bool => $row[0] === $gpu), 1));
    return $range === null ? $result : ['range' => $range, 'basis' => 'gpu'] + $result;
}
