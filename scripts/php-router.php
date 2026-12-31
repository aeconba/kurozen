<?php
/*
 * Local test router for `php -S 127.0.0.1:8090 -t out scripts/php-router.php`: does what public/.htaccess does on
 * the host (listing page, blog post page, news page and sitemap through api/share.php; /haberler/ moved to
 * /blog/?tur=haberler). Never deployed.
 */
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$root = $_SERVER['DOCUMENT_ROOT'];
$share = static function (array $query) use ($root): bool {
    $_GET = $query + $_GET;
    chdir($root . '/api');
    require $root . '/api/share.php';
    return true;
};
if ($path === '/sitemap.xml') {
    return $share(['page' => 'sitemap']);
}
if (preg_match('#^/ilan/?$#', $path) && preg_match('/(^|&)id=[A-Za-z0-9_-]+(&|$)/', $_SERVER['QUERY_STRING'] ?? '')) {
    return $share([]);
}
if (preg_match('#^/blog/([a-z0-9-]{1,80})/?$#', $path, $match) && $match[1] !== 'yazi') {
    return $share(['page' => 'post', 'slug' => $match[1]]);
}
if (preg_match('#^/haberler/?$#', $path)) {
    $query = $_SERVER['QUERY_STRING'] ?? '';
    header('Location: /blog/?tur=haberler' . ($query === '' ? '' : '&' . $query), true, 301);
    return true;
}
if (preg_match('#^/haberler/([a-z0-9-]{1,80})/?$#', $path, $match) && $match[1] !== 'yazi') {
    return $share(['page' => 'news', 'slug' => $match[1]]);
}
// php -S leaves the file open after a HEAD request for a static page (link prefetches send many); past about a thousand
// open files it stops answering. HEAD for static files is answered here, without opening them.
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') {
    $file = $root . $path;
    if (is_dir($file)) {
        $file = rtrim($file, '/') . '/index.html';
    }
    if (is_file($file)) {
        header('Content-Type: ' . (str_ends_with($file, '.html') ? 'text/html; charset=UTF-8' : (mime_content_type($file) ?: 'application/octet-stream')));
        header('Content-Length: ' . filesize($file));
        return true;
    }
}
return false;
