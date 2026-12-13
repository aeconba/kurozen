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
