<?php
declare(strict_types=1);

/*
 * Link previews and search: when a listing link is shared (WhatsApp, Instagram, Telegram, X, iMessage) or
 * crawled, the listing page carries its own title, description and a 1200×630 banner image, and
 * sitemap.xml lists the published listings. Only published or sold listings are ever described here.
 */

const SHARE_WIDTH = 1200;
const SHARE_HEIGHT = 630;
const SITE_URL = 'https://kurozen.tr';

const SHARE_CATEGORIES = [
    'hazir-sistem' => 'Hazır sistem', 'dizustu' => 'Dizüstü bilgisayar', 'monitor' => 'Monitör',
    'ekran-karti' => 'Ekran kartı', 'islemci' => 'İşlemci', 'anakart' => 'Anakart', 'ram' => 'RAM',
    'depolama' => 'Depolama', 'guc-kaynagi' => 'Güç kaynağı', 'kasa' => 'Kasa', 'sogutma' => 'Soğutma',
    'klavye' => 'Klavye', 'mouse' => 'Mouse', 'kulaklik' => 'Kulaklık', 'mikrofon' => 'Mikrofon',
    'hoparlor' => 'Hoparlör', 'web-kamerasi' => 'Web kamerası', 'ag-cihazi' => 'Modem ve ağ',
    'aksesuar' => 'Diğer aksesuar', 'telefon' => 'Telefon', 'tablet' => 'Tablet', 'akilli-saat' => 'Akıllı saat',
    'konsol' => 'Oyun konsolu', 'oyun-kolu' => 'Oyun kolu', 'diger' => 'Diğer',
    'mini-pc' => 'Mini PC',
    'all-in-one' => 'All-in-One bilgisayar',
    'is-istasyonu' => 'İş istasyonu ve sunucu',
    'fan' => 'Kasa fanı',
    'ses-karti' => 'Ses kartı',
    'ag-karti' => 'Ağ ve Wi-Fi kartı',
    'yakalama-karti' => 'Yayın (capture) kartı',
    'kablo' => 'Kablo ve adaptör',
    'termal' => 'Termal macun ve ped',
    'mousepad' => 'Mousepad',
    'oyuncu-koltugu' => 'Oyuncu koltuğu',
    'oyuncu-masasi' => 'Oyuncu masası',
    'monitor-kolu' => 'Monitör kolu ve stand',
    'harici-depolama' => 'Harici disk ve USB bellek',
    'usb-hub' => 'USB hub ve dock',
    'yayin-ekipmani' => 'Yayın ekipmanı',
    'ups' => 'UPS (kesintisiz güç)',
    'yazici' => 'Yazıcı ve tarayıcı',
    'grafik-tablet' => 'Grafik tablet',
    'vr-gozluk' => 'VR gözlük',
    'direksiyon' => 'Direksiyon seti',
];
const SHARE_CONDITIONS = ['cok-iyi' => 'Çok iyi', 'iyi' => 'İyi', 'orta' => 'Orta'];

/** The public listing with its record version, or null (drafts, removed and unknown ids look the same). */
function share_listing(string $id): ?array
{
    if (!preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id)) {
        return null;
    }
    $stmt = db()->prepare("SELECT data, version FROM records WHERE kind = 'listing' AND id = ? AND is_public = 1");
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $listing = json_decode((string) $row['data'], true);
    if (!is_array($listing) || !in_array($listing['status'] ?? '', ['yayinda', 'rezerve', 'satildi'], true)) {
        return null;
    }
    $listing['_version'] = (int) $row['version'];
    return $listing;
}

/** "₺11.500", as the site shows prices. */
function share_price(mixed $price): string
{
    return '₺' . number_format(max(0, (int) $price), 0, ',', '.');
}

function share_text(mixed $value, int $max): string
{
    $text = trim(preg_replace('/\s+/u', ' ', is_string($value) ? $value : '') ?? '');
    return mb_strlen($text) > $max ? rtrim(mb_substr($text, 0, $max - 1)) . '…' : $text;
}

function share_attr(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/* --------------------------------- Page ---------------------------------- */

/**
 * The static listing page with this listing's title, description and banner in its head. Anything that goes
 * wrong (no database, unknown listing) serves the page unchanged: the page itself then loads the listing.
 */
function share_listing_page(string $staticFile): never
{
    $html = is_file($staticFile) ? (string) file_get_contents($staticFile) : '';
    if ($html === '') {
        http_response_code(404);
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: public, max-age=300');
    try {
        $listing = share_listing(is_string($_GET['id'] ?? null) ? $_GET['id'] : '');
    } catch (Throwable) {
        $listing = null;
    }
    if ($listing === null) {
        echo $html;
        exit;
    }

    $id = (string) $listing['id'];
    $sold = ($listing['status'] ?? '') === 'satildi';
    $title = share_text($listing['title'] ?? '', 90);
    $price = share_price($listing['price'] ?? 0);
    $category = SHARE_CATEGORIES[$listing['category'] ?? ''] ?? '';
    $condition = SHARE_CONDITIONS[$listing['condition'] ?? ''] ?? '';
    $summary = share_text($listing['summary'] ?? '', 140);
    $reserved = ($listing['status'] ?? '') === 'rezerve';
    $headline = $title . ' · ' . ($sold ? 'Satıldı' : $price . ($reserved ? ' · Rezerve' : ''));
    $parts = array_filter([$summary, $condition !== '' ? "Kondisyon: $condition." : '', 'Antalya içi alım ve satış.']);
    $description = share_text(implode(' ', $parts), 200);
    $url = SITE_URL . '/ilan/?id=' . rawurlencode($id);
    $image = SITE_URL . '/api/?r=share/image&id=' . rawurlencode($id) . '&v=' . $listing['_version'];
    $alt = trim("$title, $category, " . ($sold ? 'satıldı' : $price), ', ');

    $meta = [
        ['name', 'description', $description],
        ['property', 'og:type', 'product'],
        ['property', 'og:title', $headline],
        ['property', 'og:description', $description],
        ['property', 'og:url', $url],
        ['property', 'og:site_name', 'Kurozen Gear'],
        ['property', 'og:locale', 'tr_TR'],
        ['property', 'og:image', $image],
        ['property', 'og:image:secure_url', $image],
        ['property', 'og:image:type', 'image/jpeg'],
        ['property', 'og:image:width', (string) SHARE_WIDTH],
        ['property', 'og:image:height', (string) SHARE_HEIGHT],
        ['property', 'og:image:alt', $alt],
        ['property', 'product:price:amount', (string) max(0, (int) ($listing['price'] ?? 0))],
        ['property', 'product:price:currency', 'TRY'],
        ['property', 'product:availability', $sold ? 'out of stock' : 'in stock'],
        ['name', 'twitter:card', 'summary_large_image'],
        ['name', 'twitter:title', $headline],
        ['name', 'twitter:description', $description],
        ['name', 'twitter:image', $image],
        ['name', 'twitter:image:alt', $alt],
    ];
    $tags = '<title>' . share_attr("$headline · Kurozen Gear") . '</title>'
        . '<link rel="canonical" href="' . share_attr($url) . '"/>';
    foreach ($meta as [$key, $name, $content]) {
        $tags .= '<meta ' . $key . '="' . $name . '" content="' . share_attr($content) . '"/>';
    }
    $schema = [
        '@context' => 'https://schema.org',
        '@type' => 'Product',
        'name' => $title,
        'description' => $summary !== '' ? $summary : $title,
        'image' => $image,
        'category' => $category,
        'itemCondition' => 'https://schema.org/UsedCondition',
        'offers' => [
            '@type' => 'Offer',
            'price' => max(0, (int) ($listing['price'] ?? 0)),
            'priceCurrency' => 'TRY',
            'availability' => $sold ? 'https://schema.org/SoldOut' : ($reserved ? 'https://schema.org/LimitedAvailability' : 'https://schema.org/InStock'),
            'url' => $url,
            'areaServed' => 'Antalya',
        ],
    ];
    // JSON_HEX_* keeps "</script>" and quotes in titles from ending the tag.
    $tags .= '<script type="application/ld+json">'
        . json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)
        . '</script>';

    // Drop the generic tags the static page carries, then add this listing's.
    $patterns = [
        '#<title>.*?</title>#s',
        '#<meta (?:name|property)="(?:description|og:[^"]*|twitter:[^"]*|product:[^"]*)"[^>]*/?>#',
        '#<link rel="canonical"[^>]*/?>#',
    ];
    $head = preg_replace($patterns, '', $html, -1) ?? $html;
    $head = preg_replace('#</head>#', $tags . '</head>', $head, 1) ?? $html;
    echo $head;
    exit;
}

/* ------------------------------- Blog posts ------------------------------- */

/** The published post with this slug, or null (drafts and unknown slugs look the same). */
function share_post(string $slug): ?array
{
    if (!preg_match('/^[a-z0-9-]{1,80}$/', $slug)) {
        return null;
    }
    $stmt = db()->prepare("SELECT data FROM records WHERE kind = 'post' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.slug')) = ? LIMIT 1");
    $stmt->execute([$slug]);
    $post = json_decode((string) ($stmt->fetchColumn() ?: ''), true);
    return is_array($post) && ($post['status'] ?? '') === 'yayinda' ? $post : null;
}

/** Replaces the static page's generic title, description, social and canonical tags with $tags. */
function share_head(string $html, string $tags): string
{
    $patterns = [
        '#<title>.*?</title>#s',
        '#<meta (?:name|property)="(?:description|robots|og:[^"]*|twitter:[^"]*|product:[^"]*|article:[^"]*)"[^>]*/?>#',
        '#<link rel="canonical"[^>]*/?>#',
    ];
    $head = preg_replace($patterns, '', $html, -1) ?? $html;
    return preg_replace('#</head>#', $tags . '</head>', $head, 1) ?? $html;
}

/**
 * /blog/<slug>/: the static post page with this post's title, description, cover and BlogPosting data in its head.
 * An unknown slug or a draft gets the page with a 404 and noindex; the page itself then says it was not found.
 */
function share_post_page(string $staticFile, string $slug): never
{
    $html = is_file($staticFile) ? (string) file_get_contents($staticFile) : '';
    if ($html === '') {
        http_response_code(404);
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    try {
        $post = share_post($slug);
    } catch (Throwable) {
        $post = null;
    }
    if ($post === null) {
        http_response_code(404);
        header('Cache-Control: no-store');
        echo share_head($html, '<title>Yazı bulunamadı · Kurozen Gear</title><meta name="robots" content="noindex"/>');
        exit;
    }
    header('Cache-Control: public, max-age=300');
    $title = share_text($post['title'] ?? '', 120);
    $plain = share_text(preg_replace(['/!\[[^\]]*\]\([^)]*\)/', '/\[([^\]]+)\]\([^)]*\)/', '/[#*>]+/'], ['', '$1', ''], (string) ($post['body'] ?? '')) ?? '', 5000);
    $description = share_text(($post['excerpt'] ?? '') !== '' ? $post['excerpt'] : $plain, 200);
    $url = SITE_URL . '/blog/' . $post['slug'] . '/';
    $coverId = is_array($post['cover'] ?? null) && is_string($post['cover']['id'] ?? null) ? $post['cover']['id'] : null;
    $image = $coverId !== null ? SITE_URL . '/api/?r=photos/get&id=' . rawurlencode($coverId) : SITE_URL . '/og-image.png';
    $published = (string) ($post['publishedAt'] ?? $post['createdAt'] ?? '');
    $modified = (string) ($post['updatedAt'] ?? $published);
    $meta = [
        ['name', 'description', $description],
        ['property', 'og:type', 'article'],
        ['property', 'og:title', $title],
        ['property', 'og:description', $description],
        ['property', 'og:url', $url],
        ['property', 'og:site_name', 'Kurozen Gear'],
        ['property', 'og:locale', 'tr_TR'],
        ['property', 'og:image', $image],
        ['property', 'article:published_time', $published],
        ['property', 'article:modified_time', $modified],
        ['name', 'twitter:card', 'summary_large_image'],
        ['name', 'twitter:title', $title],
        ['name', 'twitter:description', $description],
        ['name', 'twitter:image', $image],
    ];
    $tags = '<title>' . share_attr("$title · Kurozen Gear") . '</title><link rel="canonical" href="' . share_attr($url) . '"/>';
    foreach ($meta as [$key, $name, $content]) {
        $tags .= '<meta ' . $key . '="' . $name . '" content="' . share_attr($content) . '"/>';
    }
    $schema = [
        '@context' => 'https://schema.org',
        '@type' => 'BlogPosting',
        'headline' => $title,
        'description' => $description,
        'image' => $image,
        'datePublished' => $published,
        'dateModified' => $modified,
        'mainEntityOfPage' => $url,
        'articleBody' => $plain,
        'author' => ['@type' => 'Organization', 'name' => 'Kurozen Gear', 'url' => SITE_URL . '/'],
        'publisher' => ['@type' => 'Organization', 'name' => 'Kurozen Gear', 'logo' => ['@type' => 'ImageObject', 'url' => SITE_URL . '/icon-512.png']],
    ];
    $tags .= '<script type="application/ld+json">'
        . json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)
        . '</script>';
    echo share_head($html, $tags);
    exit;
}

/* ------------------------------ KurozenNews ------------------------------ */

function share_news(string $slug): ?array
{
    if (!preg_match('/^[a-z0-9-]{1,80}$/', $slug)) {
        return null;
    }
    $stmt = db()->prepare("SELECT data FROM records WHERE kind = 'news' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.slug')) = ? LIMIT 1");
    $stmt->execute([$slug]);
    $news = json_decode((string) ($stmt->fetchColumn() ?: ''), true);
    return is_array($news) && ($news['status'] ?? '') === 'yayinda' ? $news : null;
}

/** /haberler/<slug>/: the static news page with the item's own title, description and NewsArticle data. */
function share_news_page(string $staticFile, string $slug): never
{
    $html = is_file($staticFile) ? (string) file_get_contents($staticFile) : '';
    if ($html === '') {
        http_response_code(404);
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    try {
        $news = share_news($slug);
    } catch (Throwable) {
        $news = null;
    }
    if ($news === null) {
        http_response_code(404);
        header('Cache-Control: no-store');
        echo share_head($html, '<title>Haber bulunamadı · Kurozen Gear</title><meta name="robots" content="noindex"/>');
        exit;
    }
    header('Cache-Control: public, max-age=300');
    $title = share_text($news['title'] ?? '', 140);
    $description = share_text($news['summary'] ?? '', 200);
    $url = SITE_URL . '/haberler/' . $news['slug'] . '/';
    $imageId = is_array($news['image'] ?? null) && is_string($news['image']['id'] ?? null) ? $news['image']['id'] : null;
    $image = $imageId !== null ? SITE_URL . '/api/?r=photos/get&id=' . rawurlencode($imageId) : SITE_URL . '/og-image.png';
    $published = (string) ($news['publishedAt'] ?? '');
    $modified = (string) ($news['updatedAt'] ?? $published);
    $meta = [
        ['name', 'description', $description],
        ['property', 'og:type', 'article'],
        ['property', 'og:title', $title],
        ['property', 'og:description', $description],
        ['property', 'og:url', $url],
        ['property', 'og:site_name', 'Kurozen Gear'],
        ['property', 'og:locale', 'tr_TR'],
        ['property', 'og:image', $image],
        ['property', 'article:published_time', $published],
        ['property', 'article:modified_time', $modified],
        ['name', 'twitter:card', 'summary_large_image'],
        ['name', 'twitter:title', $title],
        ['name', 'twitter:description', $description],
        ['name', 'twitter:image', $image],
    ];
    $tags = '<title>' . share_attr("$title · Kurozen Gear") . '</title><link rel="canonical" href="' . share_attr($url) . '"/>';
    foreach ($meta as [$key, $name, $content]) {
        $tags .= '<meta ' . $key . '="' . $name . '" content="' . share_attr($content) . '"/>';
    }
    $schema = [
        '@context' => 'https://schema.org',
        '@type' => 'NewsArticle',
        'headline' => $title,
        'description' => $description,
        'image' => $image,
        'datePublished' => $published,
        'dateModified' => $modified,
        'mainEntityOfPage' => $url,
        'author' => ['@type' => 'Organization', 'name' => 'Kurozen Gear', 'url' => SITE_URL . '/'],
        'publisher' => ['@type' => 'Organization', 'name' => 'Kurozen Gear', 'logo' => ['@type' => 'ImageObject', 'url' => SITE_URL . '/icon-512.png']],
    ];
    $tags .= '<script type="application/ld+json">'
        . json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)
        . '</script>';
    echo share_head($html, $tags);
    exit;
}

/* -------------------------------- Sitemap -------------------------------- */

/** sitemap.xml: the static pages from the built file plus every published listing, blog post and news item. */
function share_sitemap(string $staticFile): never
{
    $static = is_file($staticFile) ? (string) file_get_contents($staticFile) : '';
    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    try {
        $rows = db()->query("SELECT id, data FROM records WHERE kind = 'listing' AND is_public = 1")->fetchAll();
    } catch (Throwable) {
        $rows = [];
    }
    $entries = '';
    foreach ($rows as $row) {
        $listing = json_decode((string) $row['data'], true);
        if (!is_array($listing) || !in_array($listing['status'] ?? '', ['yayinda', 'rezerve'], true)) {
            continue;
        }
        $modified = substr((string) ($listing['updatedAt'] ?? ''), 0, 10);
        $entries .= '<url><loc>' . share_attr(SITE_URL . '/ilan/?id=' . rawurlencode((string) $row['id'])) . '</loc>'
            . (preg_match('/^\d{4}-\d{2}-\d{2}$/', $modified) ? "<lastmod>$modified</lastmod>" : '')
            . '<changefreq>weekly</changefreq><priority>0.8</priority></url>';
    }
    try {
        $posts = db()->query("SELECT data FROM records WHERE kind = 'post' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'yayinda'")->fetchAll();
    } catch (Throwable) {
        $posts = [];
    }
    foreach ($posts as $row) {
        $post = json_decode((string) $row['data'], true);
        if (!is_array($post) || !preg_match('/^[a-z0-9-]{1,80}$/', (string) ($post['slug'] ?? ''))) {
            continue;
        }
        $modified = substr((string) ($post['updatedAt'] ?? ''), 0, 10);
        $entries .= '<url><loc>' . share_attr(SITE_URL . '/blog/' . $post['slug'] . '/') . '</loc>'
            . (preg_match('/^\d{4}-\d{2}-\d{2}$/', $modified) ? "<lastmod>$modified</lastmod>" : '')
            . '<changefreq>monthly</changefreq><priority>0.7</priority></url>';
    }
    try {
        $newsRows = db()->query("SELECT data FROM records WHERE kind = 'news' AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.status')) = 'yayinda'")->fetchAll();
    } catch (Throwable) {
        $newsRows = [];
    }
    foreach ($newsRows as $row) {
        $news = json_decode((string) $row['data'], true);
        if (!is_array($news) || !preg_match('/^[a-z0-9-]{1,80}$/', (string) ($news['slug'] ?? ''))) {
            continue;
        }
        $modified = substr((string) ($news['updatedAt'] ?? ''), 0, 10);
        $entries .= '<url><loc>' . share_attr(SITE_URL . '/haberler/' . $news['slug'] . '/') . '</loc>'
            . (preg_match('/^\d{4}-\d{2}-\d{2}$/', $modified) ? "<lastmod>$modified</lastmod>" : '')
            . '<changefreq>monthly</changefreq><priority>0.6</priority></url>';
    }
    if ($static !== '' && str_contains($static, '</urlset>')) {
        echo str_replace('</urlset>', $entries . '</urlset>', $static);
    } else {
        echo '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
            . $entries . '</urlset>';
    }
    exit;
}

/* --------------------------------- Banner -------------------------------- */

function share_font(string $name): string
{
    return __DIR__ . '/assets/' . $name . '.ttf';
}

/** Width of a text run with extra letter spacing (GD has no tracking, so letters are placed one by one). */
function share_text_width(string $text, float $size, string $font, float $tracking = 0): float
{
    $width = 0.0;
    $chars = mb_str_split($text);
    foreach ($chars as $char) {
        $box = imagettfbbox($size, 0, $font, $char);
        $width += ($box[2] - $box[0]) + $tracking;
    }
    return $width - ($chars ? $tracking : 0);
}

function share_draw_text(\GdImage $image, string $text, float $size, string $font, int $color, float $x, float $y, float $tracking = 0): float
{
    if ($tracking == 0) {
        $box = imagettftext($image, $size, 0, (int) round($x), (int) round($y), $color, $font, $text);
        return $box[2] - $x;
    }
    $start = $x;
    foreach (mb_str_split($text) as $char) {
        imagettftext($image, $size, 0, (int) round($x), (int) round($y), $color, $font, $char);
        $box = imagettfbbox($size, 0, $font, $char);
        $x += ($box[2] - $box[0]) + $tracking;
    }
    return $x - $start - $tracking;
}

/** Splits text into at most $maxLines lines that fit $width; the last line ends with "…" when cut. */
function share_wrap(string $text, float $size, string $font, float $width, int $maxLines): array
{
    $words = preg_split('/\s+/u', trim($text)) ?: [];
    $lines = [];
    $line = '';
    foreach ($words as $index => $word) {
        $candidate = $line === '' ? $word : "$line $word";
        if (share_text_width($candidate, $size, $font) <= $width) {
            $line = $candidate;
            continue;
        }
        if ($line !== '') {
            $lines[] = $line;
        }
        $line = $word;
        if (count($lines) === $maxLines) {
            $line = '';
            $lines[$maxLines - 1] .= ' ' . implode(' ', array_slice($words, $index));
            break;
        }
    }
    if ($line !== '') {
        $lines[] = $line;
    }
    if (count($lines) > $maxLines) {
        $lines[$maxLines - 1] .= ' ' . implode(' ', array_slice($lines, $maxLines));
        $lines = array_slice($lines, 0, $maxLines);
    }
    // Trim every line that is still too wide (a long last line or a single very long word).
    foreach ($lines as $i => $value) {
        $cut = $i === count($lines) - 1 && count($words) > 0 && implode(' ', $lines) !== trim($text);
        while (share_text_width($value . ($cut ? '…' : ''), $size, $font) > $width && mb_strlen($value) > 1) {
            // Drop whole words while there are several, so a cut never ends mid-word ("2 T…").
            $space = mb_strrpos($value, ' ');
            $value = $space !== false ? mb_substr($value, 0, $space) : mb_substr($value, 0, -1);
            $value = rtrim($value, " ,;:-");
            $cut = true;
        }
        $lines[$i] = $value . ($cut ? '…' : '');
    }
    return $lines;
}

/** Scales and crops $source to cover the box, like CSS object-fit: cover. */
function share_cover(\GdImage $canvas, \GdImage $source, int $x, int $y, int $w, int $h): void
{
    $sw = imagesx($source);
    $sh = imagesy($source);
    $scale = max($w / $sw, $h / $sh);
    $cw = (int) round($w / $scale);
    $ch = (int) round($h / $scale);
    imagecopyresampled($canvas, $source, $x, $y, (int) (($sw - $cw) / 2), (int) (($sh - $ch) / 2), $w, $h, $cw, $ch);
}

function share_rounded_rect(\GdImage $image, int $x1, int $y1, int $x2, int $y2, int $r, int $color): void
{
    imagefilledrectangle($image, $x1 + $r, $y1, $x2 - $r, $y2, $color);
    imagefilledrectangle($image, $x1, $y1 + $r, $x2, $y2 - $r, $color);
    foreach ([[$x1 + $r, $y1 + $r], [$x2 - $r, $y1 + $r], [$x1 + $r, $y2 - $r], [$x2 - $r, $y2 - $r]] as [$cx, $cy]) {
        imagefilledellipse($image, $cx, $cy, $r * 2, $r * 2, $color);
    }
}

/**
 * Rounds the corners of an image area by blending them into the background, with a soft edge and a hairline
 * border (GD draws no anti-aliased arcs, so coverage is worked out per pixel).
 */
function share_round_corners(\GdImage $img, array $box, int $r, array $bg, array $border): void
{
    [$x1, $y1, $x2, $y2] = $box;
    $corners = [[$x1, $y1, 1, 1], [$x2 - 1, $y1, -1, 1], [$x1, $y2 - 1, 1, -1], [$x2 - 1, $y2 - 1, -1, -1]];
    foreach ($corners as [$cx, $cy, $dx, $dy]) {
        for ($i = 0; $i < $r; $i++) {
            for ($j = 0; $j < $r; $j++) {
                // Distance of this pixel's centre from the arc's centre.
                $d = sqrt(($r - $i - 0.5) ** 2 + ($r - $j - 0.5) ** 2);
                $outside = max(0.0, min(1.0, $d - $r + 0.5));
                $edge = max(0.0, 1 - abs($d - $r + 0.5));
                if ($outside <= 0 && $edge <= 0) {
                    continue;
                }
                $px = $cx + $dx * $i;
                $py = $cy + $dy * $j;
                $rgb = imagecolorat($img, $px, $py);
                $c = [($rgb >> 16) & 255, ($rgb >> 8) & 255, $rgb & 255];
                foreach ($c as $k => $v) {
                    $v = $v * (1 - $edge * 0.9) + $border[$k] * $edge * 0.9;
                    $c[$k] = (int) round($v * (1 - $outside) + $bg[$k] * $outside);
                }
                imagesetpixel($img, $px, $py, imagecolorallocate($img, $c[0], $c[1], $c[2]));
            }
        }
    }
    $line = imagecolorallocate($img, ...$border);
    imageline($img, $x1 + $r, $y1, $x2 - $r - 1, $y1, $line);
    imageline($img, $x1 + $r, $y2 - 1, $x2 - $r - 1, $y2 - 1, $line);
    imageline($img, $x1, $y1 + $r, $x1, $y2 - $r - 1, $line);
    imageline($img, $x2 - 1, $y1 + $r, $x2 - 1, $y2 - $r - 1, $line);
}

/** The listing's first public photo (published listings always have one); null when none can be read. */
function share_photo(array $listing): ?\GdImage
{
    foreach ($listing['photos'] ?? [] as $photo) {
        if (!is_array($photo) || ($photo['kind'] ?? '') !== 'server' || !is_string($photo['id'] ?? null)) {
            continue;
        }
        $stmt = db()->prepare('SELECT bytes FROM photos WHERE id = ? AND is_public = 1');
        $stmt->execute([$photo['id']]);
        $bytes = $stmt->fetchColumn();
        if (is_string($bytes) && $bytes !== '') {
            $image = @imagecreatefromstring($bytes);
            if ($image !== false) {
                return $image;
            }
        }
    }
    return null;
}

/** Draws the 1200×630 banner: photo on the right, logo, title, price and details on the left. */
function share_render(array $listing): \GdImage
{
    $W = SHARE_WIDTH;
    $H = SHARE_HEIGHT;
    $img = imagecreatetruecolor($W, $H);
    imagealphablending($img, true);
    $bg = imagecolorallocate($img, 10, 10, 11);
    $white = imagecolorallocate($img, 245, 245, 245);
    $muted = imagecolorallocate($img, 150, 150, 156);
    $line = imagecolorallocate($img, 46, 46, 50);
    imagefilledrectangle($img, 0, 0, $W, $H, $bg);

    $bold = share_font('Montserrat_700Bold');
    $heavy = share_font('Montserrat_800ExtraBold');
    $light = share_font('Montserrat_300Light');
    $body = share_font('Inter_500Medium');

    // Photo in a rounded card on the right: reads well with dark studio shots and bright phone photos alike.
    $card = [640, 56, $W - 56, $H - 56];
    $photo = share_photo($listing);
    if ($photo !== null) {
        share_cover($img, $photo, $card[0], $card[1], $card[2] - $card[0], $card[3] - $card[1]);
        imagedestroy($photo);
    } else {
        // No readable photo: a quiet card with the supplied mark, scaled proportionally and faded.
        imagefilledrectangle($img, $card[0], $card[1], $card[2] - 1, $card[3] - 1, imagecolorallocate($img, 18, 18, 20));
        $faint = @imagecreatefrompng(__DIR__ . '/assets/mark-white.png');
        if ($faint !== false) {
            imagealphablending($faint, false);
            imagesavealpha($faint, true);
            imagefilter($faint, IMG_FILTER_COLORIZE, 0, 0, 0, 112);
            $fh = 150;
            $fw = (int) round(imagesx($faint) * $fh / imagesy($faint));
            $fx = (int) (($card[0] + $card[2] - $fw) / 2);
            $fy = (int) (($card[1] + $card[3] - $fh) / 2);
            imagecopyresampled($img, $faint, $fx, $fy, 0, 0, $fw, $fh, imagesx($faint), imagesy($faint));
            imagedestroy($faint);
        }
    }
    share_round_corners($img, $card, 22, [10, 10, 11], [46, 46, 50]);

    $left = 64;
    $textWidth = 560;

    // Logo: the supplied mark, scaled proportionally, with the name beside it as on the site.
    $mark = @imagecreatefrompng(__DIR__ . '/assets/mark-white.png');
    $markH = 44;
    $logoX = $left;
    if ($mark !== false) {
        $markW = (int) round(imagesx($mark) * $markH / imagesy($mark));
        imagecopyresampled($img, $mark, $left, 56, 0, 0, $markW, $markH, imagesx($mark), imagesy($mark));
        imagedestroy($mark);
        $logoX = $left + $markW + 16;
    }
    $nameSize = 17;
    $nameY = 56 + (int) round($markH / 2 + $nameSize / 2);
    $kurozenW = share_draw_text($img, 'KUROZEN', $nameSize, $heavy, $white, $logoX, $nameY, $nameSize * 0.2);
    share_draw_text($img, 'GEAR', $nameSize, $light, $white, $logoX + $kurozenW + $nameSize * 0.65, $nameY, $nameSize * 0.2);

    $sold = ($listing['status'] ?? '') === 'satildi';
    $category = SHARE_CATEGORIES[$listing['category'] ?? ''] ?? '';
    $condition = SHARE_CONDITIONS[$listing['condition'] ?? ''] ?? '';

    // Text block anchored to the bottom, so the price sits at the same height whatever the title length.
    $title = share_text($listing['title'] ?? '', 120);
    $size = mb_strlen($title) > 48 ? 36 : 44;
    $leading = (int) round($size * 1.28);
    $lines = share_wrap($title, $size, $bold, $textWidth - 20, 3);
    // Balance the lines (like CSS text-wrap: balance) so a lone short word does not hang on the last line.
    if (count($lines) > 1 && !str_ends_with(end($lines), '…')) {
        for ($w = $textWidth - 40; $w > $textWidth * 0.55; $w -= 20) {
            $narrower = share_wrap($title, $size, $bold, $w, 3);
            if (count($narrower) !== count($lines) || str_ends_with(end($narrower), '…')) {
                break;
            }
            $lines = $narrower;
        }
    }
    $priceBaseline = $H - 142;
    $titleBaseline = $priceBaseline - ($sold ? 92 : 98) - $leading * (count($lines) - 1);

    if ($category !== '') {
        share_draw_text($img, mb_strtoupper($category, 'UTF-8'), 15, $bold, $muted, $left, $titleBaseline - $size - 30, 3);
    }
    foreach ($lines as $i => $text) {
        share_draw_text($img, $text, $size, $bold, $white, $left, $titleBaseline + $i * $leading);
    }

    if ($sold) {
        $label = 'SATILDI';
        $lw = (int) share_text_width($label, 22, $heavy, 3);
        $top = $priceBaseline - 46;
        share_rounded_rect($img, $left, $top, $left + $lw + 44, $top + 54, 10, imagecolorallocate($img, 190, 40, 46));
        share_draw_text($img, $label, 22, $heavy, $white, $left + 22, $top + 38, 3);
    } else {
        $priceW = share_draw_text($img, share_price($listing['price'] ?? 0), 50, $heavy, $white, $left, $priceBaseline);
        if (($listing['status'] ?? '') === 'rezerve') {
            // Reserved: the price stays, with an amber tag so nobody expects it to be free tomorrow.
            $label = 'REZERVE';
            $lw = (int) share_text_width($label, 16, $heavy, 3);
            $x0 = (int) ($left + $priceW + 22);
            $top = $priceBaseline - 36;
            share_rounded_rect($img, $x0, $top, $x0 + $lw + 32, $top + 40, 8, imagecolorallocate($img, 217, 149, 30));
            share_draw_text($img, $label, 16, $heavy, imagecolorallocate($img, 20, 16, 8), $x0 + 16, $top + 28, 3);
        }
    }

    // Footer line: condition, area, domain.
    imageline($img, $left, $H - 92, $left + $textWidth - 40, $H - 92, $line);
    $details = array_filter([$condition !== '' ? "Kondisyon: $condition" : '', 'Antalya içi', 'kurozen.tr']);
    $x = $left;
    foreach (array_values($details) as $i => $text) {
        if ($i > 0) {
            imagefilledellipse($img, (int) ($x + 12), $H - 57, 5, 5, $muted);
            $x += 24;
        }
        $x += share_draw_text($img, $text, 16, $body, $i === count($details) - 1 ? $white : $muted, $x, $H - 51);
    }
    return $img;
}

/**
 * GET share/image&id=…: the banner as JPEG. Rendering takes a moment, so each version is kept in a private
 * cache folder next to the web root; a new listing version (any edit) gets a new file and a new URL.
 */
function share_image(): never
{
    $id = is_string($_GET['id'] ?? null) ? $_GET['id'] : '';
    $listing = share_listing($id);
    if ($listing === null || !function_exists('imagettftext')) {
        // Fall back to the site's own banner, so a preview never breaks.
        header('Location: /og-image.png', true, 302);
        header('Cache-Control: public, max-age=300');
        exit;
    }
    $cacheDir = dirname(__DIR__, 3) . '/kurozen-cache';
    if (!is_dir($cacheDir) && is_writable(dirname($cacheDir))) {
        @mkdir($cacheDir, 0700);
    }
    $file = $cacheDir . '/share-' . hash('sha256', $id) . '-' . $listing['_version'] . '.jpg';
    $jpeg = is_file($file) ? (string) file_get_contents($file) : '';
    if ($jpeg === '') {
        $image = share_render($listing);
        ob_start();
        imagejpeg($image, null, 86);
        $jpeg = (string) ob_get_clean();
        imagedestroy($image);
        if (is_dir($cacheDir) && is_writable($cacheDir)) {
            foreach (glob($cacheDir . '/share-' . hash('sha256', $id) . '-*.jpg') ?: [] as $old) {
                @unlink($old);
            }
            @file_put_contents($file, $jpeg, LOCK_EX);
        }
    }
    header('Content-Type: image/jpeg');
    header('Content-Length: ' . strlen($jpeg));
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Cache-Control: public, max-age=86400');
    echo $jpeg;
    exit;
}

const MAIL_CARD_WIDTH = 640;
const MAIL_CARD_HEIGHT = 480;

/**
 * A public listing photo cropped to 4:3 for e-mails (?r=photos/card&id=), so a tall phone photo never stretches a
 * message. Mail apps load it from anywhere, hence the cross-origin resource policy. Without GD the photo is sent as is.
 */
function photos_card(): never
{
    $id = record_id($_GET['id'] ?? null);
    $stmt = db()->prepare('SELECT mime, bytes FROM photos WHERE id = ? AND is_public = 1');
    $stmt->execute([$id]);
    $photo = $stmt->fetch();
    if (!$photo) {
        throw new HttpError(404, 'Bulunamadı.');
    }
    $mime = (string) $photo['mime'];
    $bytes = (string) $photo['bytes'];
    if (function_exists('imagecreatefromstring')) {
        $cacheDir = dirname(__DIR__, 3) . '/kurozen-cache';
        if (!is_dir($cacheDir) && is_writable(dirname($cacheDir))) {
            @mkdir($cacheDir, 0700);
        }
        $file = $cacheDir . '/card-' . hash('sha256', $id) . '.jpg';
        $jpeg = is_file($file) ? (string) file_get_contents($file) : '';
        if ($jpeg === '') {
            $source = @imagecreatefromstring($bytes);
            if ($source !== false) {
                $canvas = imagecreatetruecolor(MAIL_CARD_WIDTH, MAIL_CARD_HEIGHT);
                imagefill($canvas, 0, 0, imagecolorallocate($canvas, 244, 244, 245));
                share_cover($canvas, $source, 0, 0, MAIL_CARD_WIDTH, MAIL_CARD_HEIGHT);
                ob_start();
                imagejpeg($canvas, null, 84);
                $jpeg = (string) ob_get_clean();
                imagedestroy($canvas);
                imagedestroy($source);
                if ($jpeg !== '' && is_dir($cacheDir) && is_writable($cacheDir)) {
                    @file_put_contents($file, $jpeg, LOCK_EX);
                }
            }
        }
        if ($jpeg !== '') {
            [$mime, $bytes] = ['image/jpeg', $jpeg];
        }
    }
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . strlen($bytes));
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Cross-Origin-Resource-Policy: cross-origin');
    header('Cache-Control: public, max-age=31536000, immutable');
    echo $bytes;
    exit;
}
