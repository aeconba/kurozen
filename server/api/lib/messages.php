<?php
declare(strict_types=1);

/* Texts of every SMS and e-mail the site sends, and the HTML frame for e-mails. */

/**
 * HTML version of a plain-text e-mail: paragraphs, the link as a button, the logo (the supplied mark, scaled
 * proportionally) and a footer. Every value is escaped.
 */
function mail_html(string $text, ?string $link, ?string $unsubscribeUrl, string $footer = '', string $button = 'Ayrıntıları gör'): string
{
    $e = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $paragraphs = '';
    foreach (preg_split('/\n{2,}/', trim($text)) ?: [] as $block) {
        $block = trim($block);
        if ($block === '' || ($link !== null && $block === $link)) {
            continue;
        }
        $html = nl2br($e($block), false);
        $html = preg_replace('~(https://[^\s<]+)~', '<a href="$1" style="color:#18181b">$1</a>', $html) ?? $html;
        $paragraphs .= '<p style="margin:0 0 14px">' . $html . '</p>';
    }
    $button = $link === null ? '' : '<p style="margin:22px 0 4px"><a href="' . $e($link) . '" style="display:inline-block;background:#0a0a0b;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">' . $e($button) . '</a></p>';
    $foot = $e($footer);
    if ($unsubscribeUrl !== null) {
        $foot .= ($foot === '' ? '' : '<br>') . 'Bu bildirimleri almak istemiyorsan: <a href="' . $e($unsubscribeUrl) . '" style="color:#71717a">bildirimleri durdur</a>.';
    }
    $logo = $e(panel_url('/brand/mail-mark.png'));
    return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>'
        . '<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px"><tr><td align="center">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px">'
        . '<tr><td style="background:#0a0a0b;padding:18px 24px;border-radius:12px 12px 0 0">'
        . '<img src="' . $logo . '" alt="" width="30" height="24" style="vertical-align:middle;border:0">'
        . '<span style="vertical-align:middle;margin-left:10px;color:#f5f5f5;font-size:14px;letter-spacing:3px"><b>KUROZEN</b> GEAR</span></td></tr>'
        . '<tr><td style="padding:24px;font-size:15px;line-height:1.6">' . $paragraphs . $button . '</td></tr>'
        . ($foot === '' ? '' : '<tr><td style="padding:14px 24px 20px;border-top:1px solid #e4e4e7;font-size:12px;line-height:1.5;color:#71717a">' . $foot . '</td></tr>')
        . '</table></td></tr></table></body></html>';
}

/** The mail that confirms a customer address. It names no record, so a stranger's address learns nothing. */
function verification_message(string $url): array
{
    return [
        'subject' => 'E-posta adresini doğrula',
        'text' => "Merhaba,\n\nKurozen Gear'dan bu adrese bildirim gönderilmesi istendi. Adresini doğrulamak için bağlantıyı aç:\n\n"
            . $url . "\n\nBağlantı 24 saat geçerli ve yalnızca bir kez kullanılabilir.\n\nİstemediysen bu e-postayı yok say.",
    ];
}

/**
 * SMS, subject and text of one event. $vars: number, title, listingTitle, part, decision, link (an absolute URL
 * without an access key). The text ends with the link on its own line; mail_html turns it into a button.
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
    $placeLine = $place === '' ? '' : "\nBuluşma yeri: $place";
    [$sms, $subject, $text] = match ($event) {
        'offer-received' => [
            "Kurozen Gear: $number numaralı teklifini aldık. İnceleyip dönüş yapacağız. Ayrıntılar: $link",
            "$number: teklifini aldık",
            "Merhaba,\n\n\"$title\" teklifini aldık. Kayıt numarası: $number.\n\nİnceleyip en kısa sürede dönüş yapacağız. Durumunu buradan takip edebilirsin:",
        ],
        'offer-info' => [
            "Kurozen Gear: $number numaralı teklifin için senden ek bilgi bekliyoruz. Ayrıntılar: $link",
            "$number: senden ek bilgi bekliyoruz",
            "Merhaba,\n\n$number numaralı \"$title\" teklifin için senden ek bilgi bekliyoruz. Ne istediğimizi ve yanıt formunu teklif sayfasında bulabilirsin:",
        ],
        'offer-price' => [
            "Kurozen Gear: $number numaralı teklifin için fiyat teklifimiz hazır. Ayrıntılar: $link",
            "$number: fiyat teklifimiz hazır",
            "Merhaba,\n\n$number numaralı \"$title\" teklifin için fiyat teklifimiz hazır. Teklifimizi görüp kabul edebilir ya da reddedebilirsin:",
        ],
        'offer-accepted' => [
            "Kurozen Gear: $number numaralı teklifin kabul edildi. Ayrıntılar: $link",
            "$number: teklifin kabul edildi",
            "Merhaba,\n\n$number numaralı \"$title\" teklifin kabul edildi. Sonraki adımlar için seninle iletişime geçeceğiz. Ayrıntılar:",
        ],
        'offer-rejected' => [
            "Kurozen Gear: $number numaralı teklifin olumlu sonuçlanmadı. Ayrıntılar: $link",
            "$number: teklifin olumlu sonuçlanmadı",
            "Merhaba,\n\n$number numaralı \"$title\" teklifin bu sefer olumlu sonuçlanmadı. İlgin için teşekkür ederiz. Ayrıntılar:",
        ],
        'interest-received' => [
            "Kurozen Gear: \"$listing\" ilanıyla ilgilendiğini aldık. Seninle iletişime geçeceğiz.",
            "İlgini aldık: $listing",
            "Merhaba,\n\n\"$listing\" ilanıyla ilgilendiğini aldık. Seninle en kısa sürede iletişime geçeceğiz. İlan:",
        ],
        'request-received' => [
            "Kurozen Gear: \"$part\" talebini aldık. Uygun bir ilan çıkınca haber vereceğiz.",
            "Parça talebini aldık: $part",
            "Merhaba,\n\n\"$part\" için bıraktığın talebi aldık. Uygun bir ilan yayına girince haber vereceğiz. Taleplerin:",
        ],
        'part-found' => [
            "Kurozen Gear: Aradığın \"$part\" için uygun bir ilan yayında: $link",
            "Aradığın parça için ilan yayında: $part",
            "Merhaba,\n\nAradığın \"$part\" için uygun bir ilan yayında. İlanı buradan görebilirsin:",
        ],
        'price-drop' => [
            "Kurozen Gear: takip ettiğin ilanın fiyatı düştü. $listing: $price. $link",
            "Fiyatı düştü: $listing",
            "Merhaba,\n\nTakip ettiğin \"$listing\" ilanının fiyatı $price oldu. İlan:",
        ],
        'visit-proposed' => [
            "Kurozen Gear: \"$listing\" için görme zamanı önerdik: $visitTime. Uymuyorsa bize yaz. $link",
            "Görme zamanı önerimiz: $listing",
            "Merhaba,\n\n\"$listing\" ilanını görmen için şu zamanı önerdik: $visitTime.$placeLine\n\nBu zaman uymuyorsa bize yaz. İlgilendiğin ilanlar:",
        ],
        'visit-confirmed' => [
            "Kurozen Gear: \"$listing\" için görme zamanın onaylandı: $visitTime. $link",
            "Görme zamanın onaylandı: $listing",
            "Merhaba,\n\n\"$listing\" ilanını görme zamanın onaylandı: $visitTime.$placeLine\n\nİlgilendiğin ilanlar:",
        ],
        'listing-available' => [
            "Kurozen Gear: sırada beklediğin \"$listing\" yeniden satışta. $link",
            "Yeniden satışta: $listing",
            "Merhaba,\n\nRezerveyken ilgilendiğin \"$listing\" ilanı yeniden satışta. İlan:",
        ],
        'alert-sold' => [
            "Kurozen Gear: takip ettiğin \"$listing\" satıldı; fiyat alarmın kapatıldı.",
            "Satıldı: $listing",
            "Merhaba,\n\nFiyatını takip ettiğin \"$listing\" ilanı satıldı, bu yüzden fiyat alarmını kapattık. İlan:",
        ],
        'build-received' => [
            "Kurozen Gear: sistem toplama talebini aldık. Önerimizi hazırlayınca haber vereceğiz.",
            "Sistem talebini aldık",
            "Merhaba,\n\nSistem toplama talebini aldık. Önerimizi hazırlayınca haber vereceğiz. Talebin:",
        ],
        'build-ready' => [
            "Kurozen Gear: sistem önerimiz hazır. $link",
            "Sistem önerimiz hazır",
            "Merhaba,\n\nSistem toplama talebin için önerimiz hazır. Görmek için:",
        ],
        'admin-new-offer' => ["Kurozen Gear: Yeni teklif $number. $link", "Yeni teklif: $number", "Yeni bir sistem teklifi geldi.\n\n$number · $title\n\nİncelemek için:"],
        'admin-offer-reply' => [
            "Kurozen Gear: $number teklifinde satıcı yanıt verdi. $link",
            "Satıcı yanıt verdi: $number",
            "$number numaralı teklifte satıcı istediğin bilgiyi gönderdi.\n\nGörmek için:",
        ],
        'admin-offer-decision' => [
            "Kurozen Gear: Satıcı $number fiyat teklifini $decision. $link",
            "Satıcı fiyat teklifini $decision: $number",
            "$number numaralı teklifte satıcı fiyat teklifimizi $decision.\n\nGörmek için:",
        ],
        'admin-new-interest' => ["Kurozen Gear: \"$listing\" ilanına ilgi var. $link", "İlana ilgi: $listing", "\"$listing\" ilanıyla ilgilenen biri var.\n\nİletişim bilgileri panelde:"],
        'admin-new-build' => ["Kurozen Gear: Yeni sistem talebi: $budget. $link", "Yeni sistem talebi: $budget", "Yeni bir sistem toplama talebi geldi. Bütçe: $budget\n\nAyrıntılar panelde:"],
        'admin-new-request' => ["Kurozen Gear: Yeni parça talebi: $part. $link", "Parça talebi: $part", "Yeni bir parça talebi geldi: $part\n\nAyrıntılar panelde:"],
    };
    return ['sms' => $sms, 'subject' => $subject, 'text' => $text . "\n\n" . $link, 'link' => $link];
}
