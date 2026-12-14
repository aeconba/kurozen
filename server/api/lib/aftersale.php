<?php
declare(strict_types=1);

/*
 * After the sale: warranty claims ("issue", the buyer's own) and the follow-up mail a week after delivery. The
 * follow-up runs from ordinary requests, at most every 10 minutes, so shared hosting needs no cron job.
 */

const ISSUE_STATUSES = [
    'alindi' => 'Alındı',
    'inceleniyor' => 'İnceleniyor',
    'onarim' => 'Onarımda',
    'degisim' => 'Değişim yapılacak',
    'geri-alim' => 'Geri alım yapılacak',
    'kapsam-disi' => 'Garanti kapsamı dışında',
    'cozuldu' => 'Çözüldü',
];
/** A claim in one of these is over; the buyer may open a new one. */
const ISSUE_CLOSED = ['kapsam-disi', 'cozuldu'];
const ISSUE_MAX_PHOTOS = 4;
const JOBS_EVERY_SECONDS = 600;
const FOLLOWUP_AFTER_DAYS = 7;
/** Older deliveries (entered later, or an account opened months after) get no "a week has passed" mail. */
const FOLLOWUP_UNTIL_DAYS = 21;

function sale_target(array $sale): array
{
    return ['phone' => null, 'phoneVerified' => false, 'kind' => 'sale', 'id' => (string) $sale['id']];
}

function sale_vars(array $sale, array $extra = []): array
{
    return [
        'number' => (string) ($sale['number'] ?? ''),
        'listingTitle' => (string) ($sale['listingTitle'] ?? ''),
        'link' => panel_url('/hesabim/#satin-aldiklarim'),
    ] + $extra;
}

/** Claims of one sale, oldest first. */
function sale_issues(string $saleId): array
{
    $stmt = db()->prepare("SELECT * FROM records WHERE kind = 'issue' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.saleId')) = ? ORDER BY created_at");
    $stmt->execute([$saleId]);
    return array_map('decode_record', $stmt->fetchAll());
}

/** What the buyer sees of a claim. */
function issue_view(array $issue): array
{
    return array_intersect_key($issue, array_flip(['id', 'status', 'text', 'photos', 'reply', 'createdAt', 'updatedAt']));
}

/** POST customer/issue {saleId, text, photos?}: a warranty claim on the buyer's own sale, while the warranty runs. */
function customer_issue(): array
{
    $in = input();
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $row = owned_sale($in['saleId'] ?? null, true);
        $sale = decode_record($row);
        $text = text_field($in, 'text', 1000, true, 'Sorunun açıklaması');
        if (mb_strlen($text) < 10) {
            throw new HttpError(422, 'Sorunu biraz daha ayrıntılı anlat (en az 10 karakter).');
        }
        $until = $sale['warrantyUntil'] ?? null;
        if (!is_string($until) || $until < gmdate('Y-m-d', time() + 3 * 3600)) {
            throw new HttpError(422, 'Bu ürünün Kurozen garantisi bitmiş ya da garantisiz satılmış. Yine de bize yazabilirsin; yasal hakların saklıdır.');
        }
        foreach (sale_issues((string) $row['id']) as $open) {
            if (!in_array($open['status'] ?? '', ISSUE_CLOSED, true)) {
                throw new HttpError(409, 'Bu ürün için açık bir talebin var; yanıtımızı oradan takip edebilirsin.');
            }
        }
        rate_limit('issue', 10, 3600);
        $id = random_id('is');
        $now = iso_now();
        $issue = [
            'id' => $id,
            'saleId' => (string) $row['id'],
            'saleNumber' => (string) ($sale['number'] ?? ''),
            'listingId' => (string) ($sale['listingId'] ?? ''),
            'listingTitle' => (string) ($sale['listingTitle'] ?? ''),
            'text' => $text,
            'photos' => claim_customer_photos($in['photos'] ?? [], 'issue:' . $id, ISSUE_MAX_PHOTOS),
            'status' => 'alindi',
            'reply' => '',
            'history' => [['status' => 'alindi', 'at' => $now]],
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        write_record('issue', $id, $issue, null, (string) $row['owner']);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    notify_event('issue-received', "sale:{$sale['id']}", sale_target($sale), sale_vars($sale));
    notify_event('admin-new-issue', "sale:{$sale['id']}", [], sale_vars($sale, ['link' => panel_url('/yonetim/garanti/')]));
    return ['issue' => issue_view($issue)];
}

/** GET admin/issues: every claim, open ones first, with the buyer's name and phone from the sale. */
function admin_issues(): array
{
    require_user();
    $rows = db()->query("SELECT * FROM records WHERE kind = 'issue' ORDER BY created_at DESC LIMIT 500")->fetchAll();
    $issues = [];
    foreach ($rows as $row) {
        $issue = decode_record($row);
        $saleRow = fetch_record('sale', (string) ($issue['saleId'] ?? ''));
        $sale = $saleRow === null ? [] : decode_record($saleRow);
        $issues[] = $issue + [
            'buyerName' => (string) ($sale['name'] ?? ''),
            'buyerPhone' => (string) ($sale['phone'] ?? ''),
            'warrantyUntil' => $sale['warrantyUntil'] ?? null,
            'open' => !in_array($issue['status'] ?? '', ISSUE_CLOSED, true),
        ];
    }
    usort($issues, static fn (array $a, array $b): int => [$b['open'], $b['createdAt']] <=> [$a['open'], $a['createdAt']]);
    return ['issues' => $issues];
}

/** POST admin/issue {id, status, reply?}: moves a claim on; the buyer hears of every change. */
function admin_issue_save(): array
{
    require_user();
    $in = input();
    $status = is_string($in['status'] ?? null) ? $in['status'] : '';
    if (!array_key_exists($status, ISSUE_STATUSES)) {
        throw new HttpError(422, 'Geçersiz durum.');
    }
    $reply = text_field($in, 'reply', 500);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = record_id($in['id'] ?? null);
        $row = fetch_record('issue', $id, true) ?? throw new HttpError(404, 'Talep bulunamadı.');
        $issue = decode_record($row);
        $changed = $issue['status'] !== $status || ($issue['reply'] ?? '') !== $reply;
        if ($changed) {
            $now = iso_now();
            if ($issue['status'] !== $status) {
                $issue['history'][] = ['status' => $status, 'at' => $now];
            }
            $issue['status'] = $status;
            $issue['reply'] = $reply;
            $issue['updatedAt'] = $now;
            write_record('issue', $id, $issue, $row);
            audit('issue-save', 'issue:' . $id, ($issue['saleNumber'] ?? '') . ' · ' . ISSUE_STATUSES[$status]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    $saleRow = fetch_record('sale', (string) $issue['saleId']);
    if ($changed && $saleRow !== null) {
        $sale = decode_record($saleRow);
        notify_event('issue-update', "sale:{$sale['id']}", sale_target($sale), sale_vars($sale, [
            'decision' => ISSUE_STATUSES[$status],
            'reply' => $reply,
        ]));
    }
    return ['issue' => $issue];
}

/* --------------------------------- Jobs ---------------------------------- */

/**
 * Work that is due, run after a request has been answered: at most once every 10 minutes across all visitors
 * (the conditional update lets only one request through).
 */
function run_due_jobs(bool $force = false): int
{
    $pdo = db();
    if (!$force) {
        $pdo->prepare("INSERT IGNORE INTO settings (name, value) VALUES ('jobs_at', '0')")->execute();
        $claim = $pdo->prepare("UPDATE settings SET value = ? WHERE name = 'jobs_at' AND CAST(value AS UNSIGNED) <= ?");
        $claim->execute([(string) time(), time() - JOBS_EVERY_SECONDS]);
        if ($claim->rowCount() !== 1) {
            return 0;
        }
    }
    return send_due_followups();
}

/** "Nasıl gidiyor?" once per sale, a week after delivery, to buyers with an account. */
function send_due_followups(): int
{
    $pdo = db();
    $due = gmdate('Y-m-d', time() - FOLLOWUP_AFTER_DAYS * 86400);
    $oldest = gmdate('Y-m-d', time() - FOLLOWUP_UNTIL_DAYS * 86400);
    $stmt = $pdo->prepare("SELECT id FROM records WHERE kind = 'sale' AND owner IS NOT NULL
        AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.deliveredAt')) <= ?
        AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.deliveredAt')) >= ?
        AND (JSON_EXTRACT(data, '$.followupAt') IS NULL OR JSON_TYPE(JSON_EXTRACT(data, '$.followupAt')) = 'NULL')
        LIMIT 20");
    $stmt->execute([$due, $oldest]);
    $sent = 0;
    foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $id) {
        $pdo->beginTransaction();
        try {
            $row = fetch_record('sale', (string) $id, true);
            $sale = $row === null ? null : decode_record($row);
            if ($sale === null || ($sale['followupAt'] ?? null) !== null) {
                $pdo->commit();
                continue;
            }
            $sale['followupAt'] = iso_now();
            write_record('sale', (string) $id, $sale, $row);
            $pdo->commit();
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
        deliver_event('sale-followup', "sale:$id", sale_target($sale), sale_vars($sale, ['warranty' => ($sale['warrantyUntil'] ?? null) !== null]));
        $sent++;
    }
    return $sent;
}

/** POST admin/run-jobs: runs the due work now (the panel's "şimdi çalıştır", and the tests). */
function admin_run_jobs(): array
{
    require_user();
    return ['sent' => run_due_jobs(true)];
}
