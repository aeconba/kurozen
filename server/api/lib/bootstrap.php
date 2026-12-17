<?php
declare(strict_types=1);

/*
 * Shared setup for every API request: config, database, JSON responses,
 * the admin session and the checks that guard state-changing requests.
 */

const MIN_PASSWORD_LENGTH = 10;
const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_MAX_FAILURES = 5;

final class HttpError extends Exception
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function config(): array
{
    static $config = null;
    if ($config === null) {
        $path = dirname(__DIR__) . '/config.php';
        if (!is_file($path)) {
            throw new HttpError(503, 'Sunucu henüz yapılandırılmadı (config.php yok).');
        }
        $config = require $path;
    }
    return $config;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        $pdo = new PDO(
            sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $c['db_host'], $c['db_name']),
            $c['db_user'],
            $c['db_pass'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ],
        );
        $pdo->exec("SET time_zone = '+00:00'");
    }
    return $pdo;
}

function now_utc(): string
{
    return gmdate('Y-m-d H:i:s');
}

/** ISO 8601 in UTC for the browser. */
function iso(?string $mysqlTime): ?string
{
    return $mysqlTime === null ? null : str_replace(' ', 'T', $mysqlTime) . 'Z';
}

function setting(string $key): ?string
{
    $stmt = db()->prepare('SELECT value FROM settings WHERE name = ?');
    $stmt->execute([$key]);
    $value = $stmt->fetchColumn();
    return $value === false ? null : (string) $value;
}

/** Keyed hash so client IPs are never stored in clear. */
function private_hash(string ...$parts): string
{
    $secret = setting('hash_secret') ?? throw new HttpError(503, 'Kurulum tamamlanmamış.');
    return hash_hmac('sha256', implode('|', $parts), $secret);
}

/** Cloudflare's published edge ranges (cloudflare.com/ips). Only these may tell us the visitor's address. */
const CLOUDFLARE_RANGES = [
    '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
    '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17',
    '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
    '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
    '2a06:98c0::/29', '2c0f:f248::/32',
];

function ip_in_range(string $ip, string $cidr): bool
{
    [$subnet, $bits] = explode('/', $cidr);
    $a = @inet_pton($ip);
    $b = @inet_pton($subnet);
    if ($a === false || $b === false || strlen($a) !== strlen($b)) {
        return false;
    }
    $bits = (int) $bits;
    $bytes = intdiv($bits, 8);
    if (substr($a, 0, $bytes) !== substr($b, 0, $bytes)) {
        return false;
    }
    $rest = $bits % 8;
    if ($rest === 0) {
        return true;
    }
    $mask = (0xFF << (8 - $rest)) & 0xFF;
    return (ord($a[$bytes]) & $mask) === (ord($b[$bytes]) & $mask);
}

/**
 * Behind Cloudflare every request arrives from a Cloudflare address, which would make all visitors share one
 * rate limit and one view counter. The real address is in CF-Connecting-IP, trusted only from Cloudflare itself.
 */
function client_ip(): string
{
    $remote = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    $forwarded = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? '';
    if ($forwarded === '' || filter_var($forwarded, FILTER_VALIDATE_IP) === false) {
        return $remote;
    }
    foreach (CLOUDFLARE_RANGES as $range) {
        if (ip_in_range($remote, $range)) {
            return $forwarded;
        }
    }
    return $remote;
}

function respond(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (!empty($GLOBALS['kz_after_commit']) && function_exists('flush_notifications')) {
        // Answer the visitor first, then send SMS and e-mail, so a slow provider never makes the site wait.
        if (function_exists('litespeed_finish_request')) {
            litespeed_finish_request();
        } elseif (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        }
        flush_notifications();
    }
    exit;
}

/** JSON body of a POST request. */
/** Largest JSON body accepted. Admin sync raises it; everything else stays small. */
function input_limit(?int $bytes = null): int
{
    static $limit = 64 * 1024;
    if ($bytes !== null) {
        $limit = $bytes;
    }
    return $limit;
}

function input(): array
{
    static $data = null;
    if ($data === null) {
        $raw = file_get_contents('php://input') ?: '';
        if (strlen($raw) > input_limit()) {
            throw new HttpError(413, 'İstek çok büyük.');
        }
        $decoded = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($decoded)) {
            throw new HttpError(400, 'Geçersiz istek.');
        }
        $data = $decoded;
    }
    return $data;
}

function str_input(string $key, int $maxLength = 200): string
{
    $value = input()[$key] ?? '';
    if (!is_string($value)) {
        throw new HttpError(400, "Geçersiz alan: $key");
    }
    $value = trim($value);
    if (mb_strlen($value) > $maxLength) {
        throw new HttpError(400, "Alan çok uzun: $key");
    }
    return $value;
}

/**
 * State-changing requests must come from our own pages: a JSON body, our custom header
 * (which a cross-site form cannot send without a CORS preflight we never allow) and,
 * when the browser sends one, an Origin that matches this host.
 */
function require_same_origin_post(bool $allowImage = false, bool $oneClick = false): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        throw new HttpError(405, 'Yalnızca POST.');
    }
    // RFC 8058 one-click unsubscribe: the mail provider posts a form from its own servers. The link is signed and
    // can only switch a newsletter off, so it needs neither the header nor JSON.
    if ($oneClick) {
        return;
    }
    if (($_SERVER['HTTP_X_KUROZEN'] ?? '') !== '1') {
        throw new HttpError(403, 'İstek reddedildi.');
    }
    $type = $_SERVER['CONTENT_TYPE'] ?? '';
    if (!str_starts_with($type, 'application/json') && !($allowImage && str_starts_with($type, 'image/'))) {
        throw new HttpError(415, 'JSON bekleniyor.');
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        $host = parse_url($origin, PHP_URL_HOST);
        if ($host === null || strcasecmp($host, explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]) !== 0) {
            throw new HttpError(403, 'İstek reddedildi.');
        }
    }
}

/* ------------------------------- Session -------------------------------- */

/** A private session folder outside the web root (next to public_html), or null to use PHP's default. */
function session_dir(): ?string
{
    $base = dirname(__DIR__, 3);
    $dir = $base . '/kurozen-sessions';
    if (!is_dir($dir) && is_writable($base)) {
        @mkdir($dir, 0700);
    }
    return is_dir($dir) && is_writable($dir) ? $dir : null;
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name('kz_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => (bool) (config()['secure_cookies'] ?? true),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string) (12 * 3600));
    $path = session_dir();
    if ($path !== null) {
        // Shared hosts clean the common session folder after ~24 idle minutes, whatever this app allows.
        session_save_path($path);
        ini_set('session.gc_probability', '1');
        ini_set('session.gc_divisor', '100');
    }
    session_start();
}

/** The signed-in, active user, or null. Sessions expire after 12 hours or 2 idle hours. */
function current_user(): ?array
{
    if (!isset($_COOKIE['kz_admin'])) {
        return null;
    }
    start_session();
    $id = $_SESSION['uid'] ?? null;
    if (!is_int($id)) {
        return null;
    }
    $now = time();
    if ($now - (int) ($_SESSION['started'] ?? 0) > 12 * 3600 || $now - (int) ($_SESSION['seen'] ?? 0) > 2 * 3600) {
        end_session();
        return null;
    }
    $stmt = db()->prepare('SELECT id, username, display_name, email, phone, notify, must_change, active, created_at, last_login_at, session_version, totp_secret IS NOT NULL AS two_factor FROM users WHERE id = ?');
    $stmt->execute([$id]);
    $user = $stmt->fetch();
    if (!$user || !(int) $user['active'] || (int) $user['session_version'] !== (int) ($_SESSION['sv'] ?? -1)) {
        end_session();
        return null;
    }
    $_SESSION['seen'] = $now;
    return $user;
}

function begin_session(array $user): void
{
    start_session();
    session_regenerate_id(true);
    $_SESSION = ['uid' => (int) $user['id'], 'sv' => (int) $user['session_version'], 'started' => time(), 'seen' => time()];
}

function end_session(): void
{
    start_session();
    $_SESSION = [];
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'],
        'secure' => $params['secure'],
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_destroy();
}

/** A signed-in user who has already replaced their first password. */
function require_user(bool $allowPendingPassword = false): array
{
    $user = current_user() ?? throw new HttpError(401, 'Oturum açman gerekiyor.');
    if (!$allowPendingPassword && (int) $user['must_change']) {
        throw new HttpError(403, 'Devam etmeden önce şifreni değiştirmelisin.');
    }
    return $user;
}

function public_user(array $user): array
{
    return [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'displayName' => $user['display_name'],
        'mustChangePassword' => (bool) (int) $user['must_change'],
        'active' => (bool) (int) $user['active'],
        'createdAt' => iso($user['created_at']),
        'lastLoginAt' => iso($user['last_login_at']),
        'email' => $user['email'] ?? null,
        'phone' => $user['phone'] ?? null,
        'notify' => (bool) (int) ($user['notify'] ?? 1),
        'twoFactor' => !empty($user['totp_secret']) || !empty($user['two_factor']),
    ];
}

function validate_username(string $username): string
{
    $username = mb_strtolower($username);
    if (!preg_match('/^[a-z0-9._-]{3,32}$/', $username)) {
        throw new HttpError(422, 'Kullanıcı adı 3-32 karakter olmalı; yalnızca küçük harf, rakam, nokta, tire ve alt çizgi.');
    }
    return $username;
}

function validate_password(string $password): void
{
    if (mb_strlen($password) < MIN_PASSWORD_LENGTH) {
        throw new HttpError(422, 'Şifre en az ' . MIN_PASSWORD_LENGTH . ' karakter olmalı.');
    }
    if (mb_strlen($password) > 200) {
        throw new HttpError(422, 'Şifre çok uzun.');
    }
}

function hash_password(string $password): string
{
    return password_hash($password, PASSWORD_DEFAULT);
}
