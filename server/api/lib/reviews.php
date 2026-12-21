<?php
declare(strict_types=1);

/*
 * Reviews from verified buyers only: one per sale, written by the account the sale belongs to. The admin can
 * publish or hide a review but never change its words or stars. The site shows the first name and the initial of
 * the surname, the product and the date; an average only from three published reviews.
 */

const REVIEW_STATUSES = ['bekliyor', 'yayinda', 'gizli'];
const REVIEW_MIN_FOR_AVERAGE = 3;

/** "Ali Eren Conba" → "Ali C."; a single name stays as it is. */
function short_name(string $name): string
{
    $words = preg_split('/\s+/u', trim($name), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    if ($words === []) {
        return 'Kurozen alıcısı';
    }
    $first = $words[0];
    return count($words) === 1 ? $first : $first . ' ' . mb_strtoupper(mb_substr((string) end($words), 0, 1)) . '.';
}

function review_of_sale(string $saleId): ?array
{
    $row = fetch_record('review', 'rv-' . $saleId);
    return $row === null ? null : decode_record($row);
}

/** POST customer/review {saleId, rating, text}: the buyer's review of their own purchase, once. */
function customer_review(): array
{
    $in = input();
    $customer = current_customer() ?? throw new HttpError(401, 'Giriş yapmalısın.');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $row = owned_sale($in['saleId'] ?? null, true);
        $sale = decode_record($row);
        $rating = $in['rating'] ?? null;
        if (!is_int($rating) || $rating < 1 || $rating > 5) {
            throw new HttpError(422, 'Puan 1 ile 5 arasında olmalı.');
        }
        $text = text_field($in, 'text', 600, true, 'Yorum');
        if (mb_strlen($text) < 10) {
            throw new HttpError(422, 'Yorumun en az 10 karakter olmalı.');
        }
        $id = 'rv-' . $row['id'];
        if (fetch_record('review', $id, true) !== null) {
            throw new HttpError(409, 'Bu satın alma için zaten yorum yazdın.');
        }
        rate_limit('review', 10, 3600);
        $review = [
            'id' => $id,
            'saleId' => (string) $row['id'],
            'saleNumber' => (string) ($sale['number'] ?? ''),
            'listingId' => (string) ($sale['listingId'] ?? ''),
            'listingTitle' => (string) ($sale['listingTitle'] ?? ''),
            'name' => short_name((string) $customer['name']),
            'rating' => $rating,
            'text' => $text,
            'status' => 'bekliyor',
            'createdAt' => iso_now(),
            'publishedAt' => null,
        ];
        write_record('review', $id, $review, null, (string) $row['owner']);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    notify_event('admin-new-review', 'review:' . $id, [], ['listingTitle' => $review['listingTitle'], 'link' => panel_url('/yonetim/yorumlar/')]);
    return ['review' => customer_review_view($review)];
}

function customer_review_view(array $review): array
{
    return array_intersect_key($review, array_flip(['id', 'rating', 'text', 'status', 'createdAt']));
}

/** GET admin/reviews: newest first. */
function admin_reviews(): array
{
    require_user();
    $rows = db()->query("SELECT * FROM records WHERE kind = 'review' ORDER BY created_at DESC LIMIT 500")->fetchAll();
    return ['reviews' => array_map('decode_record', $rows)];
}

/** POST admin/review {id, status}: publish, hide or put back; nothing else of the review changes. */
function admin_review_save(): array
{
    require_user();
    $in = input();
    $status = is_string($in['status'] ?? null) ? $in['status'] : '';
    if (!in_array($status, REVIEW_STATUSES, true)) {
        throw new HttpError(422, 'Geçersiz durum.');
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = record_id($in['id'] ?? null);
        $row = fetch_record('review', $id, true) ?? throw new HttpError(404, 'Yorum bulunamadı.');
        $review = decode_record($row);
        if ($review['status'] !== $status) {
            $review['status'] = $status;
            $review['publishedAt'] = $status === 'yayinda' ? iso_now() : $review['publishedAt'];
            write_record('review', $id, $review, $row);
            audit('review-save', 'review:' . $id, ($review['saleNumber'] ?? '') . ' · ' . $status);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return ['review' => $review];
}

/** GET reviews/public: published reviews, newest first; the average only from three of them. */
function reviews_public(): array
{
    $rows = db()->query("SELECT data FROM records WHERE kind = 'review' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'yayinda'")->fetchAll();
    $reviews = array_map(static fn (array $row): array => json_decode((string) $row['data'], true) ?: [], $rows);
    usort($reviews, static fn (array $a, array $b): int => strcmp((string) ($b['publishedAt'] ?? ''), (string) ($a['publishedAt'] ?? '')));
    $count = count($reviews);
    $sum = array_sum(array_map(static fn (array $review): int => (int) ($review['rating'] ?? 0), $reviews));
    return [
        'reviews' => array_map(static fn (array $review): array => [
            'id' => (string) $review['id'],
            'name' => (string) ($review['name'] ?? ''),
            'title' => (string) ($review['listingTitle'] ?? ''),
            'listingId' => (string) ($review['listingId'] ?? ''),
            'rating' => (int) ($review['rating'] ?? 0),
            'text' => (string) ($review['text'] ?? ''),
            'at' => (string) ($review['createdAt'] ?? ''),
        ], array_slice($reviews, 0, 50)),
        'count' => $count,
        'average' => $count >= REVIEW_MIN_FOR_AVERAGE ? round($sum / $count, 1) : null,
    ];
}
