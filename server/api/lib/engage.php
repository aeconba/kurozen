<?php
declare(strict_types=1);

/*
 * Reactions and comments, shared by blog posts and KurozenNews. A signed-in account leaves one reaction per item
 * (like or dislike) and comments that show once the admin approves them.
 *
 *   Blog: 'post-like' (a record without a value is a like: every like from before v0.36) and 'post-comment'.
 *   News: 'news-reaction' and 'news-comment'.
 *
 * Visitors see like counts only; dislike counts are for the panel.
 */

const ENGAGE = [
    'post' => ['reaction' => 'post-like', 'comment' => 'post-comment', 'field' => 'postId', 'prefix' => 'pl', 'commentPrefix' => 'pc'],
    'news' => ['reaction' => 'news-reaction', 'comment' => 'news-comment', 'field' => 'newsId', 'prefix' => 'nr', 'commentPrefix' => 'nc'],
];
const ENGAGE_VALUES = ['like', 'dislike', 'none'];

function engage_reaction_id(string $type, string $targetId, int $customerId): string
{
    return ENGAGE[$type]['prefix'] . '-' . $targetId . '-' . $customerId;
}

/** The value sent with blog/react or news/react: like, dislike, or none to take the reaction back. */
function engage_value_input(array $in): string
{
    $value = $in['value'] ?? null;
    if (!is_string($value) || !in_array($value, ENGAGE_VALUES, true)) {
        throw new HttpError(422, 'Geçersiz tepki.');
    }
    return $value;
}

/** Likes, dislikes and published comments per item id (only for $targetId when given). */
function engage_counts(string $type, ?string $targetId = null): array
{
    $cfg = ENGAGE[$type];
    $target = "JSON_UNQUOTE(JSON_EXTRACT(data, '$.{$cfg['field']}'))";
    $sql = "SELECT $target AS target,
            CASE WHEN kind = ? THEN COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data, '$.value')), 'like') ELSE 'comment' END AS what,
            COUNT(*) AS n
        FROM records
        WHERE (kind = ? OR (kind = ? AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'yayinda'))"
        . ($targetId === null ? '' : " AND $target = ?")
        . ' GROUP BY target, what';
    $stmt = db()->prepare($sql);
    $stmt->execute(array_merge([$cfg['reaction'], $cfg['reaction'], $cfg['comment']], $targetId === null ? [] : [$targetId]));
    $counts = [];
    foreach ($stmt->fetchAll() as $row) {
        $key = match ((string) $row['what']) {
            'dislike' => 'dislikes',
            'comment' => 'comments',
            default => 'likes',
        };
        $id = (string) $row['target'];
        $counts[$id][$key] = ($counts[$id][$key] ?? 0) + (int) $row['n'];
    }
    return $counts;
}

/** The visitor's own reaction to an item: 'like', 'dislike', or null. */
function engage_mine(string $type, string $targetId, ?int $customerId): ?string
{
    if ($customerId === null) {
        return null;
    }
    $row = fetch_record(ENGAGE[$type]['reaction'], engage_reaction_id($type, $targetId, $customerId));
    if ($row === null) {
        return null;
    }
    return (decode_record($row)['value'] ?? 'like') === 'dislike' ? 'dislike' : 'like';
}

/** Sets, switches or takes back the account's one reaction to an item. */
function engage_react(string $type, string $targetId, int $customerId, string $value): array
{
    $cfg = ENGAGE[$type];
    $id = engage_reaction_id($type, $targetId, $customerId);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $existing = fetch_record($cfg['reaction'], $id, true);
        if ($value === 'none') {
            $pdo->prepare('DELETE FROM records WHERE kind = ? AND id = ?')->execute([$cfg['reaction'], $id]);
        } else {
            $data = [$cfg['field'] => $targetId, 'value' => $value, 'createdAt' => iso_now()];
            write_record($cfg['reaction'], $id, $data, $existing, 'c:' . $customerId);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    return [
        'likes' => engage_counts($type, $targetId)[$targetId]['likes'] ?? 0,
        'mine' => $value === 'none' ? null : $value,
    ];
}

/** A comment's words from the request: 3 to 1000 characters. */
function engage_comment_text(array $in): string
{
    $text = text_field($in, 'text', 1000, true, 'Yorum');
    if (mb_strlen($text) < 3) {
        throw new HttpError(422, 'Yorumun en az 3 karakter olmalı.');
    }
    return $text;
}

function engage_comment_view(array $comment, ?int $customerId): array
{
    $view = array_intersect_key($comment, array_flip(['id', 'postId', 'newsId', 'name', 'text', 'status', 'createdAt']));
    if ($customerId !== null && ($comment['customerId'] ?? null) === $customerId) {
        $view['mine'] = true;
    }
    return $view;
}

/** Saves a comment waiting for approval and tells the admin. $target is the post or news record. */
function engage_comment(string $type, array $target, array $customer, string $text): array
{
    $cfg = ENGAGE[$type];
    rate_limit($type === 'post' ? 'blog-comment' : 'news-comment', 5, 3600);
    $customerId = (int) $customer['id'];
    $comment = [
        'id' => random_id($cfg['commentPrefix']),
        $cfg['field'] => (string) $target['id'],
        'customerId' => $customerId,
        'name' => short_name((string) $customer['name']),
        'text' => $text,
        'status' => 'bekliyor',
        'createdAt' => iso_now(),
    ];
    write_record($cfg['comment'], $comment['id'], $comment, null, 'c:' . $customerId);
    notify_event('admin-blog-comment', $type . ':' . $target['id'], [], [
        'title' => ($type === 'news' ? 'Haber: ' : '') . (string) $target['title'],
        'link' => panel_url('/yonetim/blog/?sekme=yorumlar'),
    ]);
    return engage_comment_view($comment, $customerId);
}

/** An item's published comments, oldest first, plus the visitor's own that still wait for approval. */
function engage_comments_for(string $type, string $targetId, ?int $customerId): array
{
    $cfg = ENGAGE[$type];
    $stmt = db()->prepare("SELECT data FROM records WHERE kind = ? AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.{$cfg['field']}')) = ? ORDER BY created_at ASC");
    $stmt->execute([$cfg['comment'], $targetId]);
    $comments = [];
    foreach ($stmt->fetchAll() as $row) {
        $comment = json_decode((string) $row['data'], true) ?: [];
        $own = $customerId !== null && ($comment['customerId'] ?? null) === $customerId;
        if (($comment['status'] ?? '') === 'yayinda' || ($own && ($comment['status'] ?? '') === 'bekliyor')) {
            $comments[] = engage_comment_view($comment, $customerId);
        }
    }
    return $comments;
}

/** Removes every reaction and comment of an item (when the item itself is deleted). */
function engage_delete_target(string $type, string $targetId): void
{
    $cfg = ENGAGE[$type];
    db()->prepare("DELETE FROM records WHERE kind IN (?, ?) AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.{$cfg['field']}')) = ?")
        ->execute([$cfg['reaction'], $cfg['comment'], $targetId]);
}
