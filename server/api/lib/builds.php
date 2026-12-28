<?php
declare(strict_types=1);

/*
 * "Bana sistem topla": a visitor gives a budget and what the computer is for; the admin answers with a short
 * proposal and, optionally, listings from the shop. It follows the part request flow: a key for this browser,
 * Hesabım, and SMS / e-mail through the notification centre.
 */

const BUILD_USAGES = ['oyun', 'yayin', 'ofis', 'tasarim', 'yazilim', 'diger'];
const BUILD_MIN_BUDGET = 1000;
const BUILD_MAX_BUDGET = 10000000;
const BUILD_PROPOSAL_MAX = 2000;
const BUILD_PROPOSAL_LISTINGS = 6;
/** Listings a proposal may still show: sold ones carry a "Satıldı" label, removed and draft ones disappear. */
const BUILD_VISIBLE_STATUSES = ['yayinda', 'rezerve', 'satildi'];

/** POST builds/create {budget, usage, apps, includeMonitor, includePeripherals, note, name, phone?, email?, emailProof?, turnstile?} */
function builds_create(): array
{
    rate_limit('build', 10, 86400);
    require_member('Sistem talebi göndermek için giriş yap.');
    $in = input();
    $phone = customer_phone($in, '');
    $email = normalize_email($in['email'] ?? null);
    turnstile_check();
    $budget = $in['budget'] ?? null;
    if (!is_int($budget) || $budget < BUILD_MIN_BUDGET || $budget > BUILD_MAX_BUDGET) {
        throw new HttpError(422, 'Bütçeyi rakamla yaz, en az ₺1.000.');
    }
    $usage = $in['usage'] ?? null;
    if (!in_array($usage, BUILD_USAGES, true)) {
        throw new HttpError(422, 'Kullanım amacını seç.');
    }
    $name = text_field($in, 'name', 80, true, 'Ad');
    if (mb_strlen($name) < 2) {
        throw new HttpError(422, 'Adını yaz.');
    }
    $build = [
        'id' => random_id('sistem'),
        'budget' => $budget,
        'usage' => $usage,
        'apps' => text_field($in, 'apps', 300),
        'includeMonitor' => ($in['includeMonitor'] ?? false) === true,
        'includePeripherals' => ($in['includePeripherals'] ?? false) === true,
        'note' => text_field($in, 'note', 1000),
        'name' => $name,
        'phone' => $phone,
        'createdAt' => iso_now(),
        'handled' => false,
        'phoneVerified' => false,
    ] + wizard_request_parts($in);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        write_record('build-request', $build['id'], $build, null, current_owner());
        $key = store_key('build-request', $build['id']);
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
    $ref = 'build-request:' . $build['id'];
    notify_event('admin-new-build', $ref, [], ['budget' => format_try((float) $budget), 'link' => panel_url('/yonetim/sistem/')]);
    notify_event('build-received', $ref, build_target($build), ['budget' => format_try((float) $budget), 'link' => panel_url('/hesabim/sistem/?id=' . rawurlencode($build['id']))]);
    return ['build' => customer_build_view($build), 'key' => $key, 'email' => record_email('build-request', $build['id'], $in)];
}

function build_target(array $build): array
{
    return [
        'phone' => $build['phone'] ?? null,
        'phoneVerified' => ($build['phoneVerified'] ?? false) === true,
        'kind' => 'build-request',
        'id' => (string) $build['id'],
    ];
}

/** The listing details src/lib/compatibility.ts reads; the customer's build page checks the proposal with them. */
const BUILD_COMPAT_ATTRIBUTES = ['socket', 'memoryType', 'psuWatt', 'formFactor', 'caseForm', 'amdSupport', 'intelSupport', 'gpuModel'];

/** What the customer sees: no number, no admin fields; the proposal's listings as they are now. */
function customer_build_view(array $build): array
{
    $view = array_intersect_key($build, array_flip(['id', 'budget', 'usage', 'apps', 'includeMonitor', 'includePeripherals', 'note', 'name', 'createdAt', 'parts', 'wizard']));
    $proposal = $build['proposal'] ?? null;
    if (is_array($proposal)) {
        $listings = [];
        foreach ($proposal['listingIds'] ?? [] as $listingId) {
            $row = is_string($listingId) ? fetch_record('listing', $listingId) : null;
            $listing = $row === null ? null : decode_record($row);
            if ($listing === null || !in_array($listing['status'] ?? '', BUILD_VISIBLE_STATUSES, true)) {
                continue;
            }
            $attributes = array_intersect_key(is_array($listing['attributes'] ?? null) ? $listing['attributes'] : [], array_flip(BUILD_COMPAT_ATTRIBUTES));
            $listings[] = [
                'id' => $listingId,
                'title' => (string) ($listing['title'] ?? ''),
                'price' => (int) round(listing_price($listing) ?? 0),
                'status' => (string) $listing['status'],
                'category' => (string) ($listing['category'] ?? ''),
                'attributes' => (object) $attributes,
            ];
        }
        $view['proposal'] = ['text' => (string) ($proposal['text'] ?? ''), 'at' => (string) ($proposal['at'] ?? ''), 'listings' => $listings];
    }
    return $view;
}

/** A build request as the admin panel saves it: number and verification stay as stored; the proposal is checked. */
function clean_admin_build(?array $before, array $after): array
{
    if ($before !== null) {
        $after['phone'] = $before['phone'] ?? null;
        $after['phoneVerified'] = ($before['phoneVerified'] ?? false) === true;
    }
    $proposal = $after['proposal'] ?? null;
    if ($proposal === null) {
        return $after;
    }
    $ids = is_array($proposal) ? ($proposal['listingIds'] ?? []) : null;
    if (!is_array($proposal) || !is_string($proposal['text'] ?? null) || mb_strlen($proposal['text']) > BUILD_PROPOSAL_MAX
        || !is_string($proposal['at'] ?? null) || !is_array($ids) || !array_is_list($ids) || count($ids) > BUILD_PROPOSAL_LISTINGS) {
        throw new HttpError(422, 'Öneri en fazla 2000 karakter ve 6 ilan olabilir.');
    }
    foreach ($ids as $listingId) {
        record_id($listingId);
    }
    return $after;
}

/** Tells the customer when a proposal is written or rewritten (its time changes), not on every save. */
function build_proposal_event(?array $before, array $after): void
{
    $at = $after['proposal']['at'] ?? null;
    if (!is_string($at) || $at === '' || $at === ($before['proposal']['at'] ?? null)) {
        return;
    }
    $id = (string) $after['id'];
    // The proposal's listings as cards: sold ones with their label, removed ones left out (as on the customer's page).
    $cards = [];
    foreach ($after['proposal']['listingIds'] ?? [] as $listingId) {
        $row = is_string($listingId) ? fetch_record('listing', $listingId) : null;
        $listing = $row === null ? null : decode_record($row);
        if ($listing !== null && in_array($listing['status'] ?? '', BUILD_VISIBLE_STATUSES, true)) {
            $cards[] = mail_listing_card($listing);
        }
    }
    notify_event('build-ready', "build-request:$id", build_target($before ?? $after), ['listings' => $cards, 'link' => panel_url('/hesabim/sistem/?id=' . rawurlencode($id))]);
}
