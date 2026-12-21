<?php
declare(strict_types=1);

/*
 * Notification centre. Every SMS and e-mail the site sends on its own is an event here, and each event has its
 * own SMS and e-mail switch (settings "notify.<event>.sms" / "notify.<event>.mail"; the defaults below apply until
 * the panel changes them). SMS goes only to numbers confirmed with a code, e-mail only to confirmed addresses.
 */

/** event => [label, audience, SMS on by default, e-mail on by default] */
const NOTIFY_EVENTS = [
    'offer-received' => ['Teklif alındı', 'customer', false, true],
    'offer-info' => ['Teklif: bilgi istendi', 'customer', true, true],
    'offer-price' => ['Teklif: fiyat teklifi hazır', 'customer', true, true],
    'offer-accepted' => ['Teklif: kabul edildi', 'customer', true, true],
    'offer-rejected' => ['Teklif: olumlu sonuçlanmadı', 'customer', true, true],
    'interest-received' => ['İlgi bildirimi alındı', 'customer', false, true],
    'request-received' => ['Parça talebi alındı', 'customer', false, true],
    'part-found' => ['Aranan parça bulundu', 'customer', true, true],
    'price-drop' => ['Fiyat alarmı: fiyat düştü', 'customer', true, true],
    'visit-proposed' => ['Görme zamanı önerildi', 'customer', true, true],
    'visit-confirmed' => ['Görme zamanı onaylandı', 'customer', true, true],
    'bundle-quote' => ['Birlikte alım: paket fiyatı verildi', 'customer', true, true],
    'listing-available' => ['Rezerve ilan yeniden satışta', 'customer', true, true],
    'alert-sold' => ['Fiyat alarmı: ilan satıldı', 'customer', false, true],
    'build-received' => ['Sistem topla: talep alındı', 'customer', false, true],
    'build-ready' => ['Sistem topla: öneri hazır', 'customer', true, true],
    'issue-received' => ['Garanti talebi alındı', 'customer', false, true],
    'issue-update' => ['Garanti talebi güncellendi', 'customer', false, true],
    'sale-thanks' => ['Satış: teşekkür ve yorum daveti', 'customer', false, true],
    'sale-followup' => ['Satıştan 7 gün sonra: nasıl gidiyor', 'customer', false, true],
    'admin-new-offer' => ['Yeni teklif', 'admin', false, true],
    'admin-new-issue' => ['Yeni garanti talebi', 'admin', false, true],
    'admin-blog-comment' => ['Blog: onay bekleyen yorum', 'admin', false, true],
    'admin-new-question' => ['İlana yeni soru', 'admin', false, true],
    'admin-offer-reply' => ['Satıcı bilgi isteğini yanıtladı', 'admin', false, true],
    'admin-offer-decision' => ['Satıcı fiyat teklifine karar verdi', 'admin', false, true],
    'admin-new-interest' => ['Yeni ilgi bildirimi', 'admin', false, true],
    'admin-new-request' => ['Yeni parça talebi', 'admin', false, true],
    'admin-new-build' => ['Yeni sistem talebi', 'admin', false, true],
    'admin-new-customer' => ['Yeni üye kaydı', 'admin', false, true],
    'admin-new-alert' => ['Fiyat alarmı kuruldu', 'admin', false, true],
    'admin-request-withdrawn' => ['Parça talebi geri çekildi', 'admin', false, true],
    'admin-sale-confirmed' => ['Alıcı satışı onayladı', 'admin', false, true],
    'admin-new-review' => ['Yeni ürün yorumu', 'admin', false, true],
    'admin-customer-deleted' => ['Müşteri hesabını sildi', 'admin', false, true],
];

/** Offer statuses an admin can move an offer to that the seller hears about. */
const OFFER_STATUS_EVENTS = [
    'bilgi-bekleniyor' => 'offer-info',
    'teklif-verildi' => 'offer-price',
    'kabul-edildi' => 'offer-accepted',
    'reddedildi' => 'offer-rejected',
];

const ADMIN_MAIL_FOOTER = 'Bu e-posta Kurozen Gear yönetim panelinden otomatik gönderildi. Bildirimleri panelde Kullanıcılar sayfasından kapatabilirsin.';
const CUSTOMER_MAIL_FOOTER = "Bu e-postayı Kurozen Gear'a bıraktığın bir kayıt için aldın.";

function event_channel_on(string $event, string $channel): bool
{
    $stored = setting("notify.$event.$channel");
    if ($stored !== null) {
        return $stored === '1';
    }
    return (bool) (NOTIFY_EVENTS[$event][$channel === 'sms' ? 2 : 3] ?? false);
}

/**
 * Sends one event on every channel that is on and can reach its audience. $target describes the customer
 * ['phone', 'phoneVerified', 'kind', 'id', optional 'contacts']; admin events go to active team members with notifications on.
 */
function deliver_event(string $event, string $recordRef, array $target, array $vars): array
{
    $meta = NOTIFY_EVENTS[$event] ?? throw new LogicException("Bilinmeyen olay: $event");
    $message = event_message($event, $vars);
    $sent = ['sms' => false, 'mail' => 0];
    $smsOn = event_channel_on($event, 'sms') && sms_enabled();
    $mailOn = event_channel_on($event, 'mail');
    if ($meta[1] === 'admin') {
        $users = db()->query("SELECT email, phone FROM users WHERE active = 1 AND notify = 1")->fetchAll();
        foreach ($users as $user) {
            if ($smsOn && sms_reachable($user['phone'] ?? null) && send_sms((string) $user['phone'], $message['sms'], $event, $recordRef)) {
                $sent['sms'] = true;
            }
            $email = (string) ($user['email'] ?? '');
            if ($mailOn && filter_var($email, FILTER_VALIDATE_EMAIL)
                && send_email($event, $recordRef, $email, $message['subject'], $message['text'] . "\n\n—\n" . ADMIN_MAIL_FOOTER . "\n", mail_html($message['mail'], ADMIN_MAIL_FOOTER))) {
                $sent['mail']++;
            }
        }
        return $sent;
    }
    $phone = $target['phone'] ?? null;
    if ($smsOn && ($target['phoneVerified'] ?? false) === true && sms_reachable(is_string($phone) ? $phone : null)) {
        $sent['sms'] = send_sms((string) $phone, $message['sms'], $event, $recordRef);
    }
    if ($mailOn && customer_mail_enabled()) {
        // A record about to be deleted passes its addresses along ('contacts'), read before the deletion.
        $contacts = $target['contacts'] ?? record_emails((string) $target['kind'], (string) $target['id']);
        foreach ($contacts as $contact) {
            $unsubscribe = unsubscribe_url($contact['id']);
            $text = $message['text'] . "\n\n—\n" . CUSTOMER_MAIL_FOOTER . "\nBu bildirimleri almak istemiyorsan: $unsubscribe\n";
            $html = mail_html($message['mail'], CUSTOMER_MAIL_FOOTER, $unsubscribe);
            if (send_email($event, $recordRef, $contact['email'], $message['subject'], $text, $html, ['List-Unsubscribe' => "<$unsubscribe>"])) {
                $sent['mail']++;
            }
        }
    }
    return $sent;
}

/** Sends the event after the change is saved and the visitor has their answer. */
function notify_event(string $event, string $recordRef, array $target, array $vars): void
{
    queue_notification(static fn () => deliver_event($event, $recordRef, $target, $vars));
}

/** What the seller hears when an admin moves their offer to a status that needs their attention. */
function offer_status_event(array $before, array $after): void
{
    $status = (string) ($after['status'] ?? '');
    $event = OFFER_STATUS_EVENTS[$status] ?? null;
    if ($event === null || ($before['status'] ?? '') === $status) {
        return;
    }
    $id = (string) $after['id'];
    notify_event($event, "offer:$id", offer_target($after), offer_vars($after));
}

/** Who a customer event about an offer goes to: the seller's confirmed number and confirmed addresses. */
function offer_target(array $offer): array
{
    return [
        'phone' => $offer['ownerPhone'] ?? null,
        'phoneVerified' => ($offer['phoneVerified'] ?? false) === true,
        'kind' => 'offer',
        'id' => (string) $offer['id'],
    ];
}

/** Message values for an offer. The link has no access key: the seller opens it signed in or on their device. */
function offer_vars(array $offer): array
{
    return [
        'number' => (string) ($offer['number'] ?? ''),
        'title' => (string) ($offer['fields']['title'] ?? ''),
        'link' => panel_url('/hesabim/teklif/?id=' . rawurlencode((string) $offer['id'])),
    ];
}

/** Records the admin panel may offer to e-mail: those with a confirmed, subscribed address. Addresses stay hidden. */
function email_record_refs(): array
{
    $rows = db()->query('SELECT DISTINCT rc.kind, rc.record_id FROM record_contacts rc JOIN contacts c ON c.id = rc.contact_id
        WHERE rc.confirmed_at IS NOT NULL AND c.verified_at IS NOT NULL AND c.unsubscribed_at IS NULL')->fetchAll();
    return array_map(static fn (array $row): string => $row['kind'] . ':' . $row['record_id'], $rows);
}
