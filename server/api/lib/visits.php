<?php
declare(strict_types=1);

/*
 * Coming to see a listing. The owner sets in Ayarlar → Buluşma which weekdays and parts of the day are offered
 * (setting "meeting", JSON {days, slots, place}); the interest form offers those days among the next week, counted
 * in Istanbul days exactly as src/lib/visits.ts does. No clock hours are named: the owner has not given any.
 */

const VISIT_SLOTS = ['sabah' => 'Sabah', 'ogle' => 'Öğle', 'aksam' => 'Akşam'];
const MAX_VISIT_OPTIONS = 3;
const VISIT_WINDOW_DAYS = 7;
const VISIT_PLACE_MAX = 200;
const VISIT_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const VISIT_WEEKDAYS = [1 => 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

function istanbul_zone(): DateTimeZone
{
    return new DateTimeZone('Europe/Istanbul');
}

/** The owner's meeting settings, or null when visits are off (nothing set, or no day or no slot ticked). */
function meeting_settings(): ?array
{
    $stored = setting('meeting');
    $data = $stored === null ? null : json_decode($stored, true);
    if (!is_array($data) || !is_array($data['days'] ?? null) || !is_array($data['slots'] ?? null) || $data['days'] === [] || $data['slots'] === []) {
        return null;
    }
    return ['days' => array_values($data['days']), 'slots' => array_values($data['slots']), 'place' => (string) ($data['place'] ?? '')];
}

/**
 * Checks a meeting setting from the panel. Returns the JSON to store, or null to switch visits off
 * (an empty day or slot list).
 */
function clean_meeting(mixed $meeting): ?string
{
    $error = 'Buluşma günlerini ve saat aralıklarını listeden seç.';
    if (!is_array($meeting) || !is_array($meeting['days'] ?? null) || !is_array($meeting['slots'] ?? null)) {
        throw new HttpError(422, $error);
    }
    $days = [];
    foreach ($meeting['days'] as $day) {
        if (!is_int($day) || $day < 1 || $day > 7) {
            throw new HttpError(422, $error);
        }
        $days[$day] = $day;
    }
    ksort($days);
    $slots = [];
    foreach (array_keys(VISIT_SLOTS) as $slot) {
        if (in_array($slot, $meeting['slots'], true)) {
            $slots[] = $slot;
        }
    }
    foreach ($meeting['slots'] as $slot) {
        if (!is_string($slot) || !isset(VISIT_SLOTS[$slot])) {
            throw new HttpError(422, $error);
        }
    }
    $place = $meeting['place'] ?? '';
    if (!is_string($place) || mb_strlen(trim($place)) > VISIT_PLACE_MAX) {
        throw new HttpError(422, 'Buluşma yeri en fazla ' . VISIT_PLACE_MAX . ' karakter olabilir.');
    }
    if ($days === [] || $slots === []) {
        return null;
    }
    return json_encode(['days' => array_values($days), 'slots' => $slots, 'place' => trim($place)], JSON_UNESCAPED_UNICODE);
}

/** The dates on offer: allowed weekdays among the next 7 Istanbul days, starting tomorrow. */
function visit_days(array $meeting, DateTimeImmutable $now): array
{
    $today = $now->setTimezone(istanbul_zone())->setTime(12, 0);
    $days = [];
    for ($offset = 1; $offset <= VISIT_WINDOW_DAYS; $offset++) {
        $date = $today->modify("+$offset day");
        if (in_array((int) $date->format('N'), $meeting['days'], true)) {
            $days[] = $date->format('Y-m-d');
        }
    }
    return $days;
}

/** The visitor's picks from the interest form: at most 3, no repeats, each an offered day and slot. */
function clean_visit_options(mixed $options, ?array $meeting, DateTimeImmutable $now): array
{
    if ($options === null || $options === []) {
        return [];
    }
    if ($meeting === null) {
        throw new HttpError(422, 'Görme zamanı seçimi şu an kapalı.');
    }
    $error = 'Seçtiğin görme zamanı artık uygun değil; listeden yeniden seç.';
    if (!is_array($options) || !array_is_list($options) || count($options) > MAX_VISIT_OPTIONS) {
        throw new HttpError(422, $error);
    }
    $days = visit_days($meeting, $now);
    $clean = [];
    foreach ($options as $option) {
        $date = is_array($option) ? ($option['date'] ?? null) : null;
        $slot = is_array($option) ? ($option['slot'] ?? null) : null;
        if (!is_string($date) || !in_array($date, $days, true) || !is_string($slot) || !in_array($slot, $meeting['slots'], true)) {
            throw new HttpError(422, $error);
        }
        $clean["$date $slot"] = ['date' => $date, 'slot' => $slot];
    }
    return array_values($clean);
}

/** "19 Aralık Cumartesi · Akşam" — the same text as formatVisit in src/lib/visits.ts. */
function format_visit(array $time): string
{
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', (string) ($time['date'] ?? ''), istanbul_zone());
    if ($date === false) {
        return '';
    }
    return (int) $date->format('j') . ' ' . VISIT_MONTHS[(int) $date->format('n') - 1] . ' ' . VISIT_WEEKDAYS[(int) $date->format('N')]
        . ' · ' . (VISIT_SLOTS[$time['slot'] ?? ''] ?? '');
}

/** What a customer sees of their interest: no admin fields, no phone. */
function customer_interest_view(array $interest): array
{
    $view = array_intersect_key($interest, array_flip(['id', 'listingId', 'listingTitle', 'createdAt', 'visit', 'queued']));
    return $view;
}

/** A visit time an admin chose: a real date and a known slot. Not limited to the meeting setting. */
function valid_visit_time(mixed $time): bool
{
    if (!is_array($time) || !is_string($time['date'] ?? null) || !is_string($time['slot'] ?? null) || !isset(VISIT_SLOTS[$time['slot']])) {
        return false;
    }
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $time['date'], istanbul_zone());
    return $date !== false && $date->format('Y-m-d') === $time['date'];
}

/**
 * An interest as the admin panel saves it. The number and whether it was confirmed with a code stay as the server
 * stored them, and a proposed or confirmed visit must name a real time.
 */
function clean_admin_interest(array $before, array $after): array
{
    $after['phone'] = $before['phone'] ?? null;
    $after['phoneVerified'] = ($before['phoneVerified'] ?? false) === true;
    $visit = $after['visit'] ?? null;
    if ($visit !== null && (!is_array($visit) || !in_array($visit['status'] ?? null, ['bekliyor', 'onerildi', 'onaylandi'], true)
        || (($visit['status'] ?? '') !== 'bekliyor' && !valid_visit_time($visit['time'] ?? null)))) {
        throw new HttpError(422, 'Görme zamanı geçersiz. Sayfayı yenileyip tekrar seç.');
    }
    return $after;
}

/** Tells the visitor when the admin proposes or confirms a time, once per change of status or time. */
function interest_visit_event(array $before, array $after): void
{
    $visit = is_array($after['visit'] ?? null) ? $after['visit'] : [];
    $event = ['onerildi' => 'visit-proposed', 'onaylandi' => 'visit-confirmed'][$visit['status'] ?? ''] ?? null;
    $time = $visit['time'] ?? null;
    if ($event === null || !valid_visit_time($time)) {
        return;
    }
    $old = is_array($before['visit'] ?? null) ? $before['visit'] : [];
    $oldTime = is_array($old['time'] ?? null) ? $old['time'] : [];
    if (($old['status'] ?? '') === $visit['status'] && ($oldTime['date'] ?? null) === $time['date'] && ($oldTime['slot'] ?? null) === $time['slot']) {
        return;
    }
    $id = (string) $after['id'];
    notify_event($event, "interest:$id", [
        'phone' => $before['phone'] ?? null,
        'phoneVerified' => ($before['phoneVerified'] ?? false) === true,
        'kind' => 'interest',
        'id' => $id,
    ], [
        'listingTitle' => (string) ($after['listingTitle'] ?? ''),
        'listing' => mail_listing_card_by_id((string) ($after['listingId'] ?? '')),
        'visitTime' => format_visit($time),
        'place' => (string) (meeting_settings()['place'] ?? ''),
        'link' => panel_url('/hesabim/#ilgilerim'),
    ]);
}
