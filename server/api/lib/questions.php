<?php
declare(strict_types=1);

/*
 * Listing questions. Only a signed-in member asks; the shop answers in the panel. The listing shows answered questions
 * only, and never who asked. The asker hears by e-mail when the answer is up and sees it under Hesabım. The same text
 * rules run in the browser (src/lib/questions.ts).
 */

const QUESTION_MIN = 10;
const QUESTION_MAX = 500;
const ANSWER_MAX = 1000;
/** Questions one account may send in a day, and unanswered ones it may have open on one listing. */
const QUESTION_DAILY = 10;
const QUESTION_OPEN_PER_LISTING = 3;
const QUESTION_MAIL_FOOTER = "Bu e-postayı Kurozen Gear'da bir ilana soru sorduğun için aldın.";

/** Why a question cannot be stored, or null: links and contact details never go on a public page. */
function question_error(string $text): ?string
{
    $length = mb_strlen($text);
    if ($length < QUESTION_MIN) {
        return 'Sorun en az ' . QUESTION_MIN . ' karakter olmalı.';
    }
    if ($length > QUESTION_MAX) {
        return 'Sorun en fazla ' . QUESTION_MAX . ' karakter olabilir.';
    }
    if (preg_match('~https?://|www\.|\b[a-z0-9-]+\.(com|net|org|tr|io|me|ly|gl|co|info|biz|xyz|link)\b~iu', $text)) {
        return 'Soruya bağlantı ekleyemezsin.';
    }
    if (preg_match('/[^\s@]+@[^\s@]+\.[^\s@]+/u', $text) || preg_match('/(?:\+?\d[\s().-]*){10,}/', $text)) {
        return 'Soruya e-posta adresi ya da telefon numarası yazma; yanıtı sana e-postayla haber veririz.';
    }
    return null;
}

/** @return list<array> every question, newest first; with $listingId only that listing's */
function questions_all(?string $listingId = null): array
{
    if ($listingId === null) {
        $rows = db()->query("SELECT data FROM records WHERE kind = 'listing-question' ORDER BY created_at DESC LIMIT 1000")->fetchAll();
    } else {
        $stmt = db()->prepare("SELECT data FROM records WHERE kind = 'listing-question' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.listingId')) = ? ORDER BY created_at DESC");
        $stmt->execute([$listingId]);
        $rows = $stmt->fetchAll();
    }
    return array_map(static fn (array $row): array => json_decode((string) $row['data'], true) ?: [], $rows);
}

function question_answered(array $question): bool
{
    return trim((string) ($question['answer'] ?? '')) !== '';
}

function question_public_view(array $question): array
{
    return [
        'id' => (string) $question['id'],
        'text' => (string) $question['text'],
        'answer' => (string) $question['answer'],
        'answeredAt' => (string) ($question['answeredAt'] ?? ''),
        'faq' => ($question['faq'] ?? false) === true,
    ];
}

/** @param array<string, string> $titles listing id => title */
function question_member_view(array $question, array $titles): array
{
    return [
        'id' => (string) $question['id'],
        'listingId' => (string) $question['listingId'],
        'listingTitle' => $titles[$question['listingId']] ?? 'Kaldırılmış ilan',
        'text' => (string) $question['text'],
        'answer' => (string) ($question['answer'] ?? ''),
        'answeredAt' => $question['answeredAt'] ?? null,
        'createdAt' => (string) $question['createdAt'],
        'hidden' => ($question['hidden'] ?? false) === true,
    ];
}

/** @return array<string, string> listing id => title, for every listing (the panel also sees drafts) */
function question_listing_titles(): array
{
    $titles = [];
    foreach (db()->query("SELECT id, data FROM records WHERE kind = 'listing'")->fetchAll() as $row) {
        $titles[(string) $row['id']] = (string) (json_decode((string) $row['data'], true)['title'] ?? '');
    }
    return $titles;
}

/** A listing a member may ask about: on the site and not sold. */
function question_listing(mixed $id): array
{
    $row = fetch_record('listing', record_id($id));
    $listing = $row === null ? null : decode_record($row);
    if ($listing === null || !in_array($listing['status'] ?? '', ['yayinda', 'rezerve'], true)) {
        throw new HttpError(404, 'Bu ilana soru sorulamıyor.');
    }
    return $listing;
}

/* --------------------------------- Public --------------------------------- */

/** GET questions/list&listing=: the answered questions of a listing, and the signed-in member's own ones. */
function questions_list(): array
{
    $listingId = record_id($_GET['listing'] ?? null);
    $customer = current_customer();
    $public = [];
    $mine = [];
    foreach (questions_all($listingId) as $question) {
        if (question_answered($question) && ($question['hidden'] ?? false) !== true) {
            $public[] = question_public_view($question);
        }
        if ($customer !== null && ($question['customerId'] ?? null) === (int) $customer['id']) {
            $mine[] = question_member_view($question, []);
        }
    }
    return ['questions' => $public, 'mine' => $mine];
}

/** POST questions/ask {listingId, text}: a member's question, shown once the shop answers it. */
function questions_ask(): array
{
    $customer = current_customer() ?? throw new HttpError(401, 'Soru sormak için giriş yapmalısın.');
    $in = input();
    $listing = question_listing($in['listingId'] ?? null);
    $text = text_field($in, 'text', QUESTION_MAX + 50, true, 'Soru');
    $text = trim(preg_replace('/[ \t]+/u', ' ', $text) ?? $text);
    $error = question_error($text);
    if ($error !== null) {
        throw new HttpError(422, $error);
    }
    $customerId = (int) $customer['id'];
    $since = gmdate('Y-m-d H:i:s', time() - 86400);
    $today = db()->prepare("SELECT COUNT(*) FROM records WHERE kind = 'listing-question' AND owner = ? AND created_at > ?");
    $today->execute(['c:' . $customerId, $since]);
    if ((int) $today->fetchColumn() >= QUESTION_DAILY) {
        throw new HttpError(429, 'Bugün için soru sınırına ulaştın. Yarın yeniden sorabilirsin.');
    }
    $open = array_filter(
        questions_all((string) $listing['id']),
        static fn (array $question): bool => ($question['customerId'] ?? null) === $customerId && !question_answered($question),
    );
    if (count($open) >= QUESTION_OPEN_PER_LISTING) {
        throw new HttpError(429, 'Bu ilanda yanıt bekleyen ' . QUESTION_OPEN_PER_LISTING . ' sorun var. Yanıtlanınca yenisini sorabilirsin.');
    }
    rate_limit('question-ask', 15, 3600);
    $question = [
        'id' => random_id('lq'),
        'listingId' => (string) $listing['id'],
        'customerId' => $customerId,
        'name' => short_name((string) $customer['name']),
        'text' => $text,
        'answer' => '',
        'answeredAt' => null,
        'hidden' => false,
        'faq' => false,
        'createdAt' => iso_now(),
    ];
    write_record('listing-question', $question['id'], $question, null, 'c:' . $customerId);
    notify_event('admin-new-question', 'listing:' . $listing['id'], [], [
        'listingTitle' => (string) $listing['title'],
        'link' => panel_url('/yonetim/sorular/'),
    ]);
    return ['question' => question_member_view($question, [$listing['id'] => (string) $listing['title']])];
}

/** GET questions/mine: the signed-in member's questions on every listing, newest first. */
function questions_mine(): array
{
    $customer = current_customer() ?? throw new HttpError(401, 'Giriş yapmalısın.');
    $stmt = db()->prepare("SELECT data FROM records WHERE kind = 'listing-question' AND owner = ? ORDER BY created_at DESC LIMIT 200");
    $stmt->execute(['c:' . (int) $customer['id']]);
    $titles = question_listing_titles();
    return ['questions' => array_map(
        static fn (array $row): array => question_member_view(json_decode((string) $row['data'], true) ?: [], $titles),
        $stmt->fetchAll(),
    )];
}

/* ---------------------------------- Panel --------------------------------- */

function question_admin_view(array $question, array $titles): array
{
    return question_member_view($question, $titles) + [
        'name' => (string) ($question['name'] ?? ''),
        'faq' => ($question['faq'] ?? false) === true,
    ];
}

/** GET admin/questions: every question with its listing's title and the asker's first name. */
function admin_questions(): array
{
    require_user();
    $titles = question_listing_titles();
    return ['questions' => array_map(static fn (array $question): array => question_admin_view($question, $titles), questions_all())];
}

/** Unanswered questions, for the panel menu's badge. */
function questions_open_count(): int
{
    return (int) db()->query("SELECT COUNT(*) FROM records WHERE kind = 'listing-question'
        AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data, '$.answer')), '') = ''
        AND COALESCE(JSON_EXTRACT(data, '$.hidden'), false) = false")->fetchColumn();
}

function question_answer_field(array $in): string
{
    $answer = trim(text_field($in, 'answer', ANSWER_MAX, false, 'Yanıt'));
    if ($answer !== '' && mb_strlen($answer) < 2) {
        throw new HttpError(422, 'Yanıtı yaz.');
    }
    return $answer;
}

/**
 * POST admin/question {id, answer, hidden}: answers or edits the answer, hides or shows. The question's words stay
 * as the member wrote them. The member hears once, the first time an answer goes up.
 */
function admin_question_save(): array
{
    $user = require_user();
    $in = input();
    $answer = question_answer_field($in);
    $hidden = ($in['hidden'] ?? false) === true;
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $id = record_id($in['id'] ?? null);
        $row = fetch_record('listing-question', $id, true) ?? throw new HttpError(404, 'Soru bulunamadı.');
        $question = decode_record($row);
        $wasAnswered = question_answered($question);
        $question['answer'] = $answer;
        $question['hidden'] = $hidden;
        if ($answer === '') {
            $question['answeredAt'] = null;
        } elseif (!$wasAnswered || ($question['answeredAt'] ?? null) === null) {
            $question['answeredAt'] = iso_now();
        }
        $tell = $answer !== '' && !$hidden && isset($question['customerId']) && !isset($question['notifiedAt']);
        if ($tell) {
            $question['notifiedAt'] = iso_now();
        }
        write_record('listing-question', $id, $question, $row);
        audit('question', 'listing-question:' . $id, $hidden ? 'gizli' : ($answer === '' ? 'yanitsiz' : 'yanitlandi'), $user);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    if ($tell) {
        $saved = $question;
        queue_notification(static fn () => question_answered_mail($saved));
    }
    return ['question' => question_admin_view($question, question_listing_titles())];
}

/** POST admin/question-add {listingId, text, answer}: the shop's own common question, answered and shown at the top. */
function admin_question_add(): array
{
    $user = require_user();
    $in = input();
    $row = fetch_record('listing', record_id($in['listingId'] ?? null)) ?? throw new HttpError(404, 'İlan bulunamadı.');
    $text = trim(text_field($in, 'text', QUESTION_MAX, true, 'Soru'));
    if (mb_strlen($text) < 5) {
        throw new HttpError(422, 'Soruyu yaz.');
    }
    $answer = question_answer_field($in);
    if ($answer === '') {
        throw new HttpError(422, 'Yanıtı yaz.');
    }
    $question = [
        'id' => random_id('lq'),
        'listingId' => (string) $row['id'],
        'name' => 'Kurozen Gear',
        'text' => $text,
        'answer' => $answer,
        'answeredAt' => iso_now(),
        'hidden' => false,
        'faq' => true,
        'createdAt' => iso_now(),
    ];
    write_record('listing-question', $question['id'], $question, null);
    audit('question', 'listing-question:' . $question['id'], 'sss-eklendi', $user);
    return ['question' => question_admin_view($question, question_listing_titles())];
}

/** POST admin/question-delete {id}: removes a question for good (spam, abuse, a duplicate). */
function admin_question_delete(): array
{
    $user = require_user();
    $id = record_id(input()['id'] ?? null);
    $stmt = db()->prepare("DELETE FROM records WHERE kind = 'listing-question' AND id = ?");
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        throw new HttpError(404, 'Soru bulunamadı.');
    }
    audit('question', 'listing-question:' . $id, 'silindi', $user);
    return ['ok' => true];
}

/* ---------------------------------- Mail ---------------------------------- */

/** Tells the member their question is answered. Skipped if the account is gone or they stopped all mail from the site. */
function question_answered_mail(array $question): void
{
    if (!customer_mail_enabled()) {
        return;
    }
    $stmt = db()->prepare('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL AND banned_at IS NULL AND email IS NOT NULL');
    $stmt->execute([(int) ($question['customerId'] ?? 0)]);
    $customer = $stmt->fetch();
    if (!$customer) {
        return;
    }
    $contactId = account_contact($customer);
    $stopped = db()->prepare('SELECT unsubscribed_at FROM contacts WHERE id = ?');
    $stopped->execute([$contactId]);
    if (is_string($stopped->fetchColumn())) {
        return;
    }
    $row = fetch_record('listing', (string) $question['listingId']);
    $title = $row === null ? 'İlan' : (string) (decode_record($row)['title'] ?? 'İlan');
    $link = panel_url('/ilan/?id=' . rawurlencode((string) $question['listingId']) . '#sorular');
    $unsubscribe = unsubscribe_url($contactId);
    $asked = (string) $question['text'];
    $answer = (string) $question['answer'];
    $text = "Sorun yanıtlandı.\n\n“{$title}” ilanına sorduğun soru:\n$asked\n\nYanıtımız:\n$answer\n\nİlana git: $link\n\n—\n" . QUESTION_MAIL_FOOTER . "\nBu bildirimleri almak istemiyorsan: $unsubscribe\n";
    $html = mail_html([
        'preheader' => 'Sorduğun soruyu yanıtladık.',
        'eyebrow' => 'Soru-Cevap',
        'title' => 'Sorun yanıtlandı',
        'paragraphs' => ["“{$title}” ilanına sorduğun soruyu yanıtladık. Yanıt ilan sayfasında da görünüyor; adın gösterilmez."],
        'rows' => [['Sorun', $asked], ['Yanıtımız', $answer]],
        'button' => ['İlana Git', $link],
    ], QUESTION_MAIL_FOOTER, $unsubscribe);
    send_email('question-answered', 'listing-question:' . $question['id'], (string) $customer['email'], 'Sorun yanıtlandı: ' . $title, $text, $html, ['List-Unsubscribe' => "<$unsubscribe>"]);
}
