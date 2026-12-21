<?php
declare(strict_types=1);

/*
 * Texts of every SMS and e-mail the site sends, and the frame every e-mail is drawn in.
 *
 * An e-mail is described as a small structure and drawn twice, as HTML and as plain text:
 *   preheader  the line inbox lists show under the subject
 *   eyebrow    small label above the title ("Teklif · KZ-2026-0042")
 *   title      the heading
 *   paragraphs plain-text paragraphs (links in them become clickable)
 *   rows       [label, value] pairs, e.g. the visit time or the record number
 *   cards      listings: title, price, oldPrice, image, badge, url (see mail_listing_card)
 *   button     [label, url], drawn as a button with the address under it for mail apps that hide buttons
 *   code       a sign-up / sign-in code, drawn large in a box
 *   notes      small paragraphs after everything else (how long a code lasts, what to do if it was not you)
 * Every value is escaped; nothing here is personal data.
 */

const MAIL_FONT = "'Inter','Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif";
const MAIL_DISPLAY_FONT = "'Montserrat','Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif";

function mail_escape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** A status label next to a price: dark for sold, amber for reserved, grey otherwise. */
function mail_badge(string $badge): string
{
    if ($badge === '') {
        return '';
    }
    [$bg, $fg] = match ($badge) {
        'Satıldı' => ['#18181b', '#ffffff'],
        'Rezerve' => ['#fef3c7', '#92400e'],
        default => ['#f4f4f5', '#52525b'],
    };
    return '<span style="display:inline-block;background:' . $bg . ';color:' . $fg . ';font-size:12px;font-weight:700;line-height:1;padding:6px 10px;border-radius:999px;font-family:' . MAIL_FONT . '">' . mail_escape($badge) . '</span>';
}

/** Price line: the price in the display face, the previous one struck through. */
function mail_price(array $card, int $size): string
{
    if (($card['price'] ?? '') === '') {
        return '';
    }
    $muted = ($card['badge'] ?? '') === 'Satıldı';
    $html = '<span style="font-family:' . MAIL_DISPLAY_FONT . ';font-size:' . $size . 'px;font-weight:800;color:' . ($muted ? '#a1a1aa' : '#0a0a0b') . ';letter-spacing:-0.3px">' . mail_escape($card['price']) . '</span>';
    if (($card['oldPrice'] ?? '') !== '') {
        $html .= ' <span style="font-size:14px;color:#a1a1aa;text-decoration:line-through">' . mail_escape($card['oldPrice']) . '</span>';
    }
    return $html;
}

/** One listing, large: the photo across the card, then title, price and label. */
function mail_card_large(array $card): string
{
    $e = 'mail_escape';
    $url = $e((string) $card['url']);
    $image = $card['image'] === null ? '' :
        '<tr><td style="padding:0"><a href="' . $url . '" style="text-decoration:none"><img src="' . $e($card['image']) . '" width="502" alt="' . $e($card['title']) . '" style="display:block;width:100%;max-width:502px;height:auto;border:0;border-radius:13px 13px 0 0;background:#f4f4f5"></a></td></tr>';
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border:1px solid #e4e4e7;border-radius:14px;border-collapse:separate">'
        . $image
        . '<tr><td style="padding:16px 18px 18px">'
        . '<a href="' . $url . '" style="display:block;color:#0a0a0b;text-decoration:none;font-family:' . MAIL_DISPLAY_FONT . ';font-size:16px;font-weight:700;line-height:1.35">' . $e($card['title']) . '</a>'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px"><tr>'
        . '<td style="vertical-align:middle">' . mail_price($card, 20) . '</td>'
        . '<td align="right" style="vertical-align:middle">' . mail_badge((string) ($card['badge'] ?? '')) . '</td>'
        . '</tr></table></td></tr></table>';
}

/** Several listings (a build proposal): a 4:3 thumbnail beside each title and price. */
function mail_card_rows(array $cards): string
{
    $e = 'mail_escape';
    $rows = '';
    foreach ($cards as $i => $card) {
        $url = $e((string) $card['url']);
        $thumb = $card['image'] === null
            ? '<div style="width:96px;height:72px;border-radius:10px;background:#f4f4f5"></div>'
            : '<a href="' . $url . '"><img src="' . $e($card['image']) . '" width="96" height="72" alt="' . $e($card['title']) . '" style="display:block;width:96px;height:72px;border:0;border-radius:10px;background:#f4f4f5"></a>';
        $rows .= '<tr><td style="padding:14px 0;' . ($i > 0 ? 'border-top:1px solid #e4e4e7;' : '') . 'width:96px;vertical-align:top">' . $thumb . '</td>'
            . '<td style="padding:14px 0 14px 16px;' . ($i > 0 ? 'border-top:1px solid #e4e4e7;' : '') . 'vertical-align:top">'
            . '<a href="' . $url . '" style="display:block;color:#0a0a0b;text-decoration:none;font-family:' . MAIL_DISPLAY_FONT . ';font-size:15px;font-weight:700;line-height:1.35">' . $e($card['title']) . '</a>'
            . '<div style="margin-top:6px">' . mail_price($card, 16) . (($card['badge'] ?? '') !== '' ? ' &nbsp;' . mail_badge((string) $card['badge']) : '') . '</div>'
            . '</td></tr>';
    }
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px">' . $rows . '</table>';
}

/** The HTML e-mail. $footer says why the mail came; $unsubscribe adds the stop link (customer mails). */
function mail_html(array $mail, string $footer = '', ?string $unsubscribe = null): string
{
    $e = 'mail_escape';
    $body = '';
    if (($mail['eyebrow'] ?? '') !== '') {
        $body .= '<p style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#a1a1aa">' . $e($mail['eyebrow']) . '</p>';
    }
    $body .= '<h1 style="margin:0 0 16px;font-family:' . MAIL_DISPLAY_FONT . ';font-size:26px;line-height:1.25;font-weight:800;color:#0a0a0b;letter-spacing:-0.4px">' . $e((string) $mail['title']) . '</h1>';
    foreach ($mail['paragraphs'] ?? [] as $paragraph) {
        $html = nl2br($e((string) $paragraph), false);
        $html = preg_replace('~(https://[^\s<]+)~', '<a href="$1" style="color:#0a0a0b;text-decoration:underline">$1</a>', $html) ?? $html;
        $body .= '<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#3f3f46">' . $html . '</p>';
    }
    $cards = $mail['cards'] ?? [];
    if (count($cards) === 1) {
        $body .= mail_card_large($cards[0]);
    } elseif (count($cards) > 1) {
        $body .= mail_card_rows($cards);
    }
    if (($mail['rows'] ?? []) !== []) {
        $rows = '';
        foreach ($mail['rows'] as $i => [$label, $value]) {
            $border = $i > 0 ? 'border-top:1px solid #e4e4e7;' : '';
            $rows .= '<tr><td style="' . $border . 'padding:12px 0;font-size:13px;color:#71717a;width:42%;vertical-align:top">' . $e((string) $label) . '</td>'
                . '<td style="' . $border . 'padding:12px 0;font-size:14px;font-weight:600;color:#0a0a0b;vertical-align:top">' . $e((string) $value) . '</td></tr>';
        }
        $body .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:2px 0 22px;border-top:1px solid #e4e4e7;border-bottom:1px solid #e4e4e7">' . $rows . '</table>';
    }
    if (isset($mail['button'])) {
        [$label, $url] = $mail['button'];
        $body .= '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 0"><tr><td style="background:#0a0a0b;border-radius:10px">'
            . '<a href="' . $e($url) . '" style="display:inline-block;padding:14px 26px;font-family:' . MAIL_DISPLAY_FONT . ';font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px">' . $e($label) . '</a>'
            . '</td></tr></table>'
            . '<p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#a1a1aa">Düğme açılmazsa: <a href="' . $e($url) . '" style="color:#71717a;word-break:break-all">' . $e($url) . '</a></p>';
    }
    if (($mail['code'] ?? '') !== '') {
        $body .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px"><tr>'
            . '<td align="center" style="background:#f4f4f5;border:1px solid #e4e4e7;border-radius:14px;padding:22px 12px">'
            . '<span style="font-family:' . MAIL_DISPLAY_FONT . ';font-size:34px;font-weight:800;letter-spacing:10px;color:#0a0a0b">' . $e((string) $mail['code']) . '</span>'
            . '</td></tr></table>';
    }
    foreach ($mail['notes'] ?? [] as $note) {
        $body .= '<p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#71717a">' . $e((string) $note) . '</p>';
    }
    $foot = $e($footer);
    if ($unsubscribe !== null) {
        $foot .= ($foot === '' ? '' : '<br>') . 'Bu bildirimleri almak istemiyorsan <a href="' . $e($unsubscribe) . '" style="color:#71717a;text-decoration:underline">bildirimleri durdur</a>.';
    }
    // The mark sits on its own dark tile: Gmail's dark mode flips the mail's colours but never an image's, so a
    // white mark on a dark band vanished when the band turned light. The tile reads on light and dark alike.
    $logo = $e(panel_url('/brand/mail-logo.png'));
    $site = $e(panel_url('/'));
    return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' . $e((string) $mail['title']) . '</title></head>'
        . '<body style="margin:0;padding:0;background:#f4f4f5;font-family:' . MAIL_FONT . ';color:#18181b;-webkit-text-size-adjust:100%">'
        . mail_preheader($mail)
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5"><tr><td align="center" style="padding:28px 12px 36px">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">'
        . '<tr><td style="padding:0 6px 18px">'
        . '<a href="' . $site . '" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0"><tr>'
        . '<td style="vertical-align:middle"><img src="' . $logo . '" alt="Kurozen Gear" width="40" height="40" style="display:block;width:40px;height:40px;border:0;border-radius:10px"></td>'
        . '<td style="vertical-align:middle;padding-left:12px;font-family:' . MAIL_DISPLAY_FONT . ';font-size:14px;letter-spacing:4px;color:#0a0a0b;white-space:nowrap"><b>KUROZEN</b> <span style="color:#52525b">GEAR</span></td>'
        . '</tr></table></a></td></tr>'
        . '<tr><td style="background:#ffffff;border:1px solid #e4e4e7;border-radius:18px;padding:34px 30px 32px">' . $body . '</td></tr>'
        . '<tr><td style="padding:20px 10px 0;font-size:12px;line-height:1.6;color:#71717a;text-align:center">'
        . ($foot === '' ? '' : $foot . '<br>') . '<span style="color:#a1a1aa">Kurozen Gear · Antalya · <a href="' . $site . '" style="color:#a1a1aa;text-decoration:none">kurozen.tr</a></span>'
        . '</td></tr></table></td></tr></table></body></html>';
}

/**
 * The line inbox lists and phone notifications show under the subject. Mail apps keep reading the body after it,
 * so it is followed by invisible spacing: otherwise the logo text, the label and the title repeat in the preview.
 */
function mail_preheader(array $mail): string
{
    $text = trim((string) ($mail['preheader'] ?? ''));
    if ($text === '') {
        $text = trim((string) ($mail['paragraphs'][0] ?? $mail['title'] ?? ''));
    }
    $text = mb_strimwidth(preg_replace('/\s+/u', ' ', $text) ?? $text, 0, 140, '…');
    return '<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">'
        . mail_escape($text) . str_repeat('&#847;&zwnj;&nbsp;', 90) . '</div>';
}

/** The same mail as plain text, for mail apps that show no HTML. */
function mail_text(array $mail): string
{
    $parts = [(string) $mail['title']];
    foreach ($mail['paragraphs'] ?? [] as $paragraph) {
        $parts[] = (string) $paragraph;
    }
    foreach ($mail['cards'] ?? [] as $card) {
        $line = $card['title'];
        if (($card['price'] ?? '') !== '') {
            $line .= ' · ' . $card['price'] . (($card['oldPrice'] ?? '') !== '' ? ' (önce ' . $card['oldPrice'] . ')' : '');
        }
        if (($card['badge'] ?? '') !== '') {
            $line .= ' · ' . $card['badge'];
        }
        $parts[] = $line . "\n" . $card['url'];
    }
    if (($mail['rows'] ?? []) !== []) {
        $parts[] = implode("\n", array_map(static fn (array $row): string => $row[0] . ': ' . $row[1], $mail['rows']));
    }
    if (isset($mail['button'])) {
        $parts[] = $mail['button'][0] . ":\n" . $mail['button'][1];
    }
    if (($mail['code'] ?? '') !== '') {
        $parts[] = 'Kodun: ' . $mail['code'];
    }
    foreach ($mail['notes'] ?? [] as $note) {
        $parts[] = (string) $note;
    }
    return implode("\n\n", $parts);
}

/** The mail that confirms a customer address. It names no record, so a stranger's address learns nothing. */
function verification_message(string $url): array
{
    $mail = [
        'preheader' => 'Adresini doğrulamak için bağlantıyı aç. Bağlantı 24 saat geçerli.',
        'eyebrow' => 'E-posta doğrulama',
        'title' => 'E-posta adresini doğrula',
        'paragraphs' => [
            "Kurozen Gear'dan bu adrese bildirim gönderilmesi istendi. Adresini doğrulamak için aşağıdaki düğmeye bas.",
            'Bağlantı 24 saat geçerli ve yalnızca bir kez kullanılabilir. İstemediysen bu e-postayı yok say.',
        ],
        'button' => ['Adresimi doğrula', $url],
    ];
    return ['subject' => 'E-posta adresini doğrula', 'text' => mail_text($mail), 'mail' => $mail];
}

/** A sign-up or sign-in code. It names nothing but the code, so a mistyped address learns nothing about anyone. */
/** @param 'register'|'login'|'delete' $purpose */
function account_code_message(string $code, string $purpose, int $minutes): array
{
    [$title, $paragraph, $last] = match ($purpose) {
        'register' => ['Kayıt kodun', 'Kurozen Gear hesabını açmak için bu kodu kayıt sayfasına yaz.', 'İstemediysen bu e-postayı yok say.'],
        'delete' => ['Hesap silme kodun', 'Kurozen Gear hesabını kalıcı olarak silmek için bu kodu Hesabım sayfasındaki silme penceresine yaz. Silinen hesap geri getirilemez.', 'Bu kodu sen istemediysen hesabın güvende; kimseyle paylaşma.'],
        default => ['Giriş kodun', 'Kurozen Gear hesabına giriş yapmak için bu kodu giriş sayfasına yaz.', 'İstemediysen bu e-postayı yok say.'],
    };
    // The notification reads "Kurozen Gear · Giriş kodun: 123456 · 10 dakika geçerli…", nothing repeated.
    $subject = "$title: $code";
    $mail = [
        'preheader' => "$minutes dakika geçerli. Kodu kimseyle paylaşma.",
        'title' => $title,
        'paragraphs' => [$paragraph],
        'code' => $code,
        'notes' => [
            "Kod $minutes dakika geçerli ve yalnızca bir kez kullanılabilir. Kodu kimseyle paylaşma; ekibimiz kodunu asla sormaz.",
            $last,
        ],
    ];
    return ['subject' => $subject, 'text' => mail_text($mail), 'mail' => $mail];
}

/** Sign-in was asked for an address without an account: point to sign-up instead of saying so on the site. */
function account_missing_message(string $registerUrl): array
{
    $mail = [
        'preheader' => 'Bu adresle bir Kurozen Gear hesabı yok.',
        'eyebrow' => 'Giriş',
        'title' => 'Bu adresle bir hesap yok',
        'paragraphs' => ['Bu e-posta adresiyle giriş yapılmak istendi, ama bu adresle açılmış bir Kurozen Gear hesabı yok. Hesap açmak istersen kayıt sayfasından birkaç saniyede açabilirsin.'],
        'button' => ['Kayıt ol', $registerUrl],
        'notes' => ['İstemediysen bu e-postayı yok say.'],
    ];
    return ['subject' => 'Kurozen Gear hesabı bulunamadı', 'text' => mail_text($mail), 'mail' => $mail];
}

/** The admin's test mail. */
function test_message(string $name): array
{
    $mail = [
        'preheader' => 'Bunu görüyorsan e-posta ayarların çalışıyor.',
        'eyebrow' => 'Yönetim',
        'title' => 'Test e-postası',
        'paragraphs' => ['Bu, Kurozen Gear yönetim panelinden gönderilen bir test e-postası. Bunu görüyorsan e-posta ayarların çalışıyor.'],
        'rows' => [['İsteyen', $name]],
    ];
    return ['subject' => 'Test e-postası: Kurozen Gear', 'text' => mail_text($mail), 'mail' => $mail];
}

/**
 * SMS, subject and mail of one event. $vars: number, title, listingTitle, part, decision, price, visitTime, place,
 * budget, link (an absolute URL without an access key), listing (one card) and listings (cards of a proposal).
 */
function event_message(string $event, array $vars): array
{
    $number = (string) ($vars['number'] ?? '');
    $title = (string) ($vars['title'] ?? '');
    $listing = (string) ($vars['listingTitle'] ?? '');
    $part = mb_strimwidth((string) ($vars['part'] ?? ''), 0, 40, '…');
    $decision = (string) ($vars['decision'] ?? '');
    $price = (string) ($vars['price'] ?? '');
    $link = (string) ($vars['link'] ?? panel_url('/'));
    $visitTime = (string) ($vars['visitTime'] ?? '');
    $budget = (string) ($vars['budget'] ?? '');
    $place = trim((string) ($vars['place'] ?? ''));
    $reply = trim((string) ($vars['reply'] ?? ''));
    $warranty = ($vars['warranty'] ?? true) !== false;
    $warrantyUntil = (string) ($vars['warrantyUntil'] ?? '');
    $account = ($vars['account'] ?? true) !== false;
    $buyerEmail = (string) ($vars['email'] ?? '');
    $card = is_array($vars['listing'] ?? null) ? [$vars['listing']] : [];
    $cards = is_array($vars['listings'] ?? null) ? array_values($vars['listings']) : $card;
    $offerRows = array_values(array_filter([['Kayıt numarası', $number], $title === '' ? null : ['Teklif', $title]]));
    $visitRows = array_values(array_filter([['Zaman', $visitTime], $place === '' ? null : ['Buluşma yeri', $place]]));
    $offerEyebrow = 'Teklif · ' . $number;
    $bundleCount = (int) ($vars['bundleCount'] ?? 0);
    $total = (string) ($vars['total'] ?? '');

    // [sms, subject, eyebrow, title, paragraphs, rows, button label]
    [$sms, $subject, $eyebrow, $heading, $paragraphs, $rows, $button] = match ($event) {
        'offer-received' => [
            "Kurozen Gear: $number numaralı teklifini aldık. İnceleyip dönüş yapacağız. Ayrıntılar: $link",
            "$number: teklifini aldık", $offerEyebrow, 'Teklifini aldık',
            ['Sistemini bize sunduğun için teşekkürler. Bilgileri ve fotoğrafları inceleyip en kısa sürede dönüş yapacağız.', 'Teklifinin durumunu her zaman buradan takip edebilirsin.'],
            $offerRows, 'Teklifimi gör',
        ],
        'offer-info' => [
            "Kurozen Gear: $number numaralı teklifin için senden ek bilgi bekliyoruz. Ayrıntılar: $link",
            "$number: senden ek bilgi bekliyoruz", $offerEyebrow, 'Senden ek bilgi bekliyoruz',
            ['Teklifini değerlendirmek için birkaç bilgiye daha ihtiyacımız var. Ne istediğimizi ve yanıt formunu teklif sayfasında bulabilirsin.'],
            $offerRows, 'Yanıtla',
        ],
        'offer-price' => [
            "Kurozen Gear: $number numaralı teklifin için fiyat teklifimiz hazır. Ayrıntılar: $link",
            "$number: fiyat teklifimiz hazır", $offerEyebrow, 'Fiyat teklifimiz hazır',
            ['Teklifini inceledik ve fiyat teklifimizi hazırladık. Teklif sayfasından görüp kabul edebilir ya da reddedebilirsin.'],
            $offerRows, 'Fiyat teklifimizi gör',
        ],
        'offer-accepted' => [
            "Kurozen Gear: $number numaralı teklifin kabul edildi. Ayrıntılar: $link",
            "$number: teklifin kabul edildi", $offerEyebrow, 'Teklifin kabul edildi',
            ['Sonraki adımlar için seninle iletişime geçeceğiz.'],
            $offerRows, 'Teklifimi gör',
        ],
        'offer-rejected' => [
            "Kurozen Gear: $number numaralı teklifin olumlu sonuçlanmadı. Ayrıntılar: $link",
            "$number: teklifin olumlu sonuçlanmadı", $offerEyebrow, 'Teklifin olumlu sonuçlanmadı',
            ['Teklifin bu sefer olumlu sonuçlanmadı. İlgin için teşekkür ederiz; başka bir sistemin olursa yine bekleriz.'],
            $offerRows, 'Teklifimi gör',
        ],
        'interest-received' => $bundleCount > 0 ? [
            "Kurozen Gear: $bundleCount ilanı birlikte alma isteğini aldık. Paket fiyatımızı hazırlayınca haber vereceğiz.",
            "Birlikte alma isteğini aldık: $bundleCount ilan", 'Birlikte alım', 'İsteğini aldık',
            ["Birlikte almak istediğin $bundleCount ilanı aldık. Ayrı ayrı toplamı $price; paket fiyatımızı hazırlayınca haber vereceğiz.", 'Bu bir sipariş değil; sitede ödeme alınmaz.'],
            [['İlan sayısı', (string) $bundleCount], ['Ayrı ayrı toplam', $price]], 'İlgilendiğim ilanlar',
        ] : [
            "Kurozen Gear: \"$listing\" ilanıyla ilgilendiğini aldık. Seninle iletişime geçeceğiz.",
            "İlgini aldık: $listing", '', 'İlgini aldık',
            ["\"$listing\" ilanıyla ilgilendiğini aldık. Seninle en kısa sürede iletişime geçeceğiz."],
            [], 'İlanı gör',
        ],
        'request-received' => [
            "Kurozen Gear: \"$part\" talebini aldık. Uygun bir ilan çıkınca haber vereceğiz.",
            "Parça talebini aldık: $part", 'Parça talebi', 'Parça talebini aldık',
            ['Uygun bir ilan yayına girdiğinde sana haber vereceğiz.'],
            [['Aranan parça', $part]], 'Taleplerimi gör',
        ],
        'part-found' => [
            "Kurozen Gear: Aradığın \"$part\" için uygun bir ilan yayında: $link",
            "Aradığın parça için ilan yayında: $part", 'Parça talebi', 'Aradığın parça için ilan yayında',
            ["\"$part\" için bıraktığın talebe uygun bir ilan yayına girdi."],
            [], 'İlanı gör',
        ],
        'price-drop' => [
            "Kurozen Gear: takip ettiğin ilanın fiyatı düştü. $listing: $price. $link",
            "Fiyatı düştü: $listing", 'Fiyat alarmı', 'Takip ettiğin ilanın fiyatı düştü',
            ["\"$listing\" ilanının fiyatı $price oldu."],
            [], 'İlanı gör',
        ],
        'visit-proposed' => [
            "Kurozen Gear: \"$listing\" için görme zamanı önerdik: $visitTime. Uymuyorsa bize yaz. $link",
            "Görme zamanı önerimiz: $listing", 'Görme zamanı', 'Görme zamanı önerimiz',
            ["\"$listing\" ilanını görmen için bir zaman önerdik. Bu zaman uymuyorsa bize yaz."],
            $visitRows, 'İlgilendiğim ilanlar',
        ],
        'visit-confirmed' => [
            "Kurozen Gear: \"$listing\" için görme zamanın onaylandı: $visitTime. $link",
            "Görme zamanın onaylandı: $listing", 'Görme zamanı', 'Görme zamanın onaylandı',
            ["\"$listing\" ilanını görme zamanın onaylandı. Görüşmek üzere."],
            $visitRows, 'İlgilendiğim ilanlar',
        ],
        'bundle-quote' => [
            "Kurozen Gear: birlikte almak istediğin $bundleCount ilan için paket fiyatımız $price. $link",
            "Paket fiyatımız: $price", 'Birlikte alım', 'Paket fiyatımız hazır',
            array_values(array_filter(["Birlikte almak istediğin $bundleCount ilan için paket fiyatımız $price.", $reply, 'Uygunsa bize yaz ya da ara; ödeme ve teslim Antalya içinde, birlikte yapılır.'])),
            array_values(array_filter([$total === '' ? null : ['Ayrı ayrı toplam', $total], ['Paket fiyatı', $price]])), 'İlgilendiğim ilanlar',
        ],
        'listing-available' => [
            "Kurozen Gear: sırada beklediğin \"$listing\" yeniden satışta. $link",
            "Yeniden satışta: $listing", '', 'Beklediğin ilan yeniden satışta',
            ["Rezerveyken ilgilendiğin \"$listing\" ilanı yeniden satışa çıktı."],
            [], 'İlanı gör',
        ],
        'alert-sold' => [
            "Kurozen Gear: takip ettiğin \"$listing\" satıldı; fiyat alarmın kapatıldı.",
            "Satıldı: $listing", 'Fiyat alarmı', 'Takip ettiğin ilan satıldı',
            ["Fiyatını takip ettiğin \"$listing\" ilanı satıldı, bu yüzden fiyat alarmını kapattık. Benzer ilanlar için sitemize göz atabilirsin."],
            [], 'İlanı gör',
        ],
        'build-received' => [
            "Kurozen Gear: sistem toplama talebini aldık. Önerimizi hazırlayınca haber vereceğiz.",
            'Sistem talebini aldık', 'Bana sistem topla', 'Sistem talebini aldık',
            ['Bütçene ve ihtiyacına uygun bir sistem önerisi hazırlayacağız. Hazır olunca haber vereceğiz.'],
            $budget === '' ? [] : [['Bütçe', $budget]], 'Talebimi gör',
        ],
        'build-ready' => [
            "Kurozen Gear: sistem önerimiz hazır. $link",
            'Sistem önerimiz hazır', 'Bana sistem topla', 'Sistem önerimiz hazır',
            [$cards === [] ? 'Sistem toplama talebin için önerimizi hazırladık.' : 'Sistem toplama talebin için önerimizi hazırladık. Önerdiğimiz ilanlar:'],
            [], 'Önerimizi gör',
        ],
        'admin-new-offer' => [
            "Kurozen Gear: Yeni teklif $number. $link", "Yeni teklif: $number", 'Yönetim', 'Yeni teklif geldi',
            ['Yeni bir sistem teklifi geldi.'], $offerRows, 'Panelde aç',
        ],
        'admin-offer-reply' => [
            "Kurozen Gear: $number teklifinde satıcı yanıt verdi. $link", "Satıcı yanıt verdi: $number", 'Yönetim', 'Satıcı yanıt verdi',
            ['Satıcı istediğin bilgiyi gönderdi.'], $offerRows, 'Panelde aç',
        ],
        'admin-offer-decision' => [
            "Kurozen Gear: Satıcı $number fiyat teklifini $decision. $link", "Satıcı fiyat teklifini $decision: $number", 'Yönetim', "Satıcı fiyat teklifini $decision",
            ["Satıcı fiyat teklifimizi $decision."], $offerRows, 'Panelde aç',
        ],
        'admin-new-interest' => $bundleCount > 0 ? [
            "Kurozen Gear: $bundleCount ilan için birlikte alım isteği var. $link", "Birlikte alım isteği: $bundleCount ilan", 'Yönetim', 'Birlikte alım isteği',
            ["Biri $bundleCount ilanı birlikte almak istiyor. Ayrı ayrı toplamı $price; paket fiyatını panelden yazabilirsin."], [['Ayrı ayrı toplam', $price]], 'Panelde aç',
        ] : [
            "Kurozen Gear: \"$listing\" ilanına ilgi var. $link", "İlana ilgi: $listing", 'Yönetim', 'İlana ilgi var',
            ["\"$listing\" ilanıyla ilgilenen biri var. İletişim bilgileri panelde."], [], 'Panelde aç',
        ],
        // Admin mails name no customer: who it was is in the panel, behind the sign-in.
        'admin-new-customer' => [
            "Kurozen Gear: Sitede yeni bir üye kaydı var. $link", 'Yeni üye kaydı', 'Yönetim', 'Yeni üye kaydı',
            ['Sitede yeni bir müşteri hesabı açıldı. Ayrıntılar panelin Müşteriler sayfasında.'], [], 'Panelde aç',
        ],
        'admin-new-alert' => [
            "Kurozen Gear: \"$listing\" ilanına fiyat alarmı kuruldu. $link", "Fiyat alarmı: $listing", 'Yönetim', 'Fiyat alarmı kuruldu',
            ["Biri \"$listing\" ilanının fiyatını takip etmeye başladı. Fiyat düşerse ona haber gidecek."], [], 'Panelde aç',
        ],
        'admin-request-withdrawn' => [
            "Kurozen Gear: \"$part\" parça talebi geri çekildi. $link", "Talep geri çekildi: $part", 'Yönetim', 'Parça talebi geri çekildi',
            ["\"$part\" talebi müşteri tarafından geri çekildi ve listeden kalktı."], [], 'Panelde aç',
        ],
        'admin-sale-confirmed' => [
            "Kurozen Gear: $number satışını alıcı onayladı. $link", "Alıcı satışı onayladı: $number", 'Yönetim', 'Alıcı satışı onayladı',
            ['Alıcı satış kaydını hesabından onayladı.'], array_values(array_filter([['Satış numarası', $number], $listing === '' ? null : ['Ürün', $listing]])), 'Panelde aç',
        ],
        'admin-new-review' => [
            "Kurozen Gear: Yeni ürün yorumu onay bekliyor. $link", "Yeni yorum: $listing", 'Yönetim', 'Yeni yorum onay bekliyor',
            ["\"$listing\" için yeni bir yorum geldi. Onaylayınca sitede görünür."], [], 'Panelde aç',
        ],
        'admin-customer-deleted' => [
            "Kurozen Gear: Bir müşteri hesabını sildi. $link", 'Bir müşteri hesabını sildi', 'Yönetim', 'Bir müşteri hesabını sildi',
            ['Bir müşteri hesabını kalıcı olarak sildi. Teklif, ilgi ve talep kayıtları panelde "Silinmiş müşteri" adıyla kalır.'], [], 'Panelde aç',
        ],
        'admin-new-build' => [
            "Kurozen Gear: Yeni sistem talebi: $budget. $link", "Yeni sistem talebi: $budget", 'Yönetim', 'Yeni sistem talebi',
            ['Yeni bir "Bana sistem topla" talebi geldi. Ayrıntılar panelde.'], [['Bütçe', $budget]], 'Panelde aç',
        ],
        'issue-received' => [
            "Kurozen Gear: $number satışın için garanti talebini aldık. En kısa sürede dönüş yapacağız. $link",
            "$number: garanti talebini aldık", 'Garanti · ' . $number, 'Garanti talebini aldık',
            ['Bildirdiğin sorunu aldık. Ürünü birlikte inceleyip seninle iletişime geçeceğiz.', 'Talebinin durumunu Hesabım sayfasındaki "Satın aldıklarım" bölümünden takip edebilirsin.'],
            [['Satış numarası', $number], ['Ürün', $listing]], 'Talebimi gör',
        ],
        'issue-update' => [
            "Kurozen Gear: $number garanti talebin: $decision. $link",
            "$number: garanti talebin $decision", 'Garanti · ' . $number, "Garanti talebin: $decision",
            array_values(array_filter(['Garanti talebinin durumu güncellendi.', $reply === '' ? null : "Notumuz: $reply"])),
            [['Satış numarası', $number], ['Ürün', $listing], ['Durum', $decision]], 'Talebimi gör',
        ],
        'sale-thanks' => [
            "Kurozen Gear: $listing için teşekkürler. Yorum bırakmak istersen: $link",
            'Teşekkürler, ürünün hayırlı olsun', 'Satış · ' . $number, 'Bizi tercih ettiğin için teşekkürler',
            array_values(array_filter([
                "\"$listing\" artık senin. Kurozen Gear'dan aldığın için teşekkür ederiz.",
                $warrantyUntil === '' ? null : "Kurozen garantin $warrantyUntil tarihine kadar sürer. Bir sorun olursa Hesabım sayfasından bize bildirebilirsin.",
                'Memnun kaldıysan ürünü yorumlaman diğer alıcılara çok yardımcı olur. Yorumun onaydan sonra sitede görünür.',
                $account ? null : "Yorum bırakmak ve garantini takip etmek için bu adresle ($buyerEmail) ücretsiz hesap aç; satın aldığın ürün hesabına kendiliğinden eklenir.",
            ])),
            array_values(array_filter([['Satış numarası', $number], ['Ürün', $listing], $warrantyUntil === '' ? null : ['Garanti son gün', $warrantyUntil]])),
            $account ? 'Ürünü yorumla' : 'Hesap aç ve yorumla',
        ],
        'sale-followup' => [
            "Kurozen Gear: $listing nasıl gidiyor? Bir sorun varsa ya da yorum bırakmak istersen: $link",
            "Ürünün nasıl gidiyor?", 'Satış · ' . $number, 'Ürünün nasıl gidiyor?',
            ["\"$listing\" teslim alalı bir hafta oldu. Her şey yolunda mı?", ($warranty ? 'Bir sorun varsa garanti süresi içinde Hesabım sayfasından bize bildirebilirsin. ' : 'Bir sorun olursa bize yazabilirsin. ') . 'Memnun kaldıysan kısa bir yorum bırakman diğer alıcılara çok yardımcı olur.'],
            [['Satış numarası', $number]], 'Yorum bırak',
        ],
        'admin-new-issue' => [
            "Kurozen Gear: $number satışı için garanti talebi var. $link", "Garanti talebi: $number", 'Yönetim', 'Yeni garanti talebi',
            ["\"$listing\" için alıcı bir sorun bildirdi. Ayrıntılar panelde."], [['Satış numarası', $number]], 'Panelde aç',
        ],
        'admin-blog-comment' => [
            "Kurozen Gear: Blogda onay bekleyen yeni yorum var. $link", 'Blog: onay bekleyen yorum', 'Yönetim', 'Yeni blog yorumu',
            ["\"$title\" yazısına yeni bir yorum yazıldı. Onaylayınca sitede görünür."], [['Yazı', $title]], 'Panelde aç',
        ],
        'admin-new-question' => [
            "Kurozen Gear: \"$listing\" ilanına yeni soru var. $link", "İlana yeni soru: $listing", 'Yönetim', 'İlana yeni soru',
            ["\"$listing\" ilanına bir üye soru sordu. Yanıtladığında ilan sayfasında görünür ve üyeye e-posta gider."], [], 'Panelde yanıtla',
        ],
        'admin-new-request' => [
            "Kurozen Gear: Yeni parça talebi: $part. $link", "Parça talebi: $part", 'Yönetim', 'Yeni parça talebi',
            ['Yeni bir parça talebi geldi. Ayrıntılar panelde.'], [['Aranan parça', $part]], 'Panelde aç',
        ],
    };
    $mail = [
        'preheader' => (string) ($paragraphs[0] ?? ''),
        'eyebrow' => $eyebrow,
        'title' => $heading,
        'paragraphs' => $paragraphs,
        'rows' => $rows,
        'cards' => $cards,
        'button' => [$button, $link],
    ];
    return ['sms' => $sms, 'subject' => $subject, 'text' => mail_text($mail), 'mail' => $mail, 'link' => $link];
}
