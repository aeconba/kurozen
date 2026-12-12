<?php
declare(strict_types=1);

/*
 * Serves the listing page and sitemap.xml with live data for link previews and search engines.
 * .htaccess sends /ilan/?id=… and /sitemap.xml here; both fall back to the static files if anything fails.
 */

header_remove('X-Powered-By');

require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/share.php';

$root = dirname(__DIR__);
if (($_GET['page'] ?? '') === 'sitemap') {
    share_sitemap($root . '/sitemap.xml');
}
share_listing_page($root . '/ilan/index.html');
