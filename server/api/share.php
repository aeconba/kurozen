<?php
declare(strict_types=1);

/*
 * Serves the listing page and sitemap.xml with live data for link previews and search engines.
 * .htaccess sends /ilan/?id=…, /blog/<slug>/, /haberler/<slug>/ and /sitemap.xml here; all fall back to the static files if anything fails.
 */

header_remove('X-Powered-By');

require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/share.php';

$root = dirname(__DIR__);
if (($_GET['page'] ?? '') === 'sitemap') {
    share_sitemap($root . '/sitemap.xml');
}
if (($_GET['page'] ?? '') === 'post') {
    share_post_page($root . '/blog/yazi/index.html', is_string($_GET['slug'] ?? null) ? $_GET['slug'] : '');
}
if (($_GET['page'] ?? '') === 'news') {
    share_news_page($root . '/haberler/yazi/index.html', is_string($_GET['slug'] ?? null) ? $_GET['slug'] : '');
}
share_listing_page($root . '/ilan/index.html');
