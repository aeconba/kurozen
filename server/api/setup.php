<?php
declare(strict_types=1);

/*
 * One-time setup: creates the tables and the first admin accounts.
 * Works only while there is no user yet, and only for someone who knows the
 * database password from config.php. Once an account exists it refuses to run.
 */

require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/schema.php';

header_remove('X-Powered-By');
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'");

function e(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function page(string $title, string $body): never
{
    echo '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="robots" content="noindex"><title>' . e($title) . ' · Kurozen</title><style>'
        . 'body{margin:0;background:#0b0b0c;color:#f2f2f2;font:15px/1.55 system-ui,sans-serif}main{max-width:560px;margin:48px auto;padding:0 20px}'
        . 'h1{font-size:26px;margin:0 0 8px}p{color:#b5b5b8}fieldset{border:1px solid #2a2a2d;border-radius:12px;padding:16px 18px;margin:18px 0}'
        . 'legend{padding:0 6px;font-weight:700}label{display:block;margin:12px 0 4px;font-size:13px;color:#c9c9cc}'
        . 'input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid #3a3a3e;background:#141416;color:#fff;font:inherit}'
        . 'button{margin-top:18px;width:100%;padding:12px;border:0;border-radius:8px;background:#f2f2f2;color:#0b0b0c;font-weight:700;font:inherit;cursor:pointer}'
        . '.err{background:#3b1416;border:1px solid #7a2a2e;color:#ffc9cc;padding:12px 14px;border-radius:10px}'
        . '.ok{background:#11301d;border:1px solid #2b6b43;color:#c6f2d4;padding:12px 14px;border-radius:10px}a{color:#fff}small{color:#8d8d92}'
        . '</style></head><body><main>' . $body . '</main></body></html>';
    exit;
}

if (!is_file(__DIR__ . '/config.php')) {
    page('Kurulum', '<h1>Önce config.php</h1><p>Bu klasördeki <b>config.sample.php</b> dosyasını <b>config.php</b> adıyla kopyalayıp cPanel\'de oluşturduğun MySQL veritabanının adını, kullanıcısını ve şifresini yaz. Sonra bu sayfayı yenile.</p>');
}

try {
    $pdo = db();
    create_schema($pdo);
} catch (Throwable $error) {
    page('Kurulum', '<h1>Veritabanına bağlanılamadı</h1><p class="err">config.php içindeki veritabanı bilgilerini kontrol et.</p><p><small>' . e($error instanceof PDOException ? 'Bağlantı hatası.' : $error->getMessage()) . '</small></p>');
}

$hasUsers = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() > 0;
if ($hasUsers) {
    page('Kurulum tamamlandı', '<h1>Kurulum zaten tamamlanmış</h1><p>Yönetici hesabı var. Yeni kullanıcıları yönetim panelindeki <b>Kullanıcılar</b> sayfasından ekleyebilirsin.</p><p>Güvenlik için bu dosyayı (<b>api/setup.php</b>) sunucudan silebilirsin.</p><p><a href="../yonetim/">Yönetim paneline git</a></p>');
}

$errors = [];
$values = [
    'u1' => 'alierenconba', 'n1' => '',
    'u2' => 'atakananilates', 'n2' => '',
];

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $ipHash = private_hash('setup', client_ip());
    $since = gmdate('Y-m-d H:i:s', time() - 3600);
    $tries = $pdo->prepare("SELECT COUNT(*) FROM login_attempts WHERE ip_hash = ? AND username = '#setup' AND success = 0 AND attempted_at > ?");
    $tries->execute([$ipHash, $since]);
    if ((int) $tries->fetchColumn() >= 10) {
        page('Kurulum', '<h1>Çok fazla deneme</h1><p class="err">Bir saat sonra tekrar dene.</p>');
    }

    foreach (['u1', 'n1', 'u2', 'n2'] as $key) {
        $values[$key] = trim((string) ($_POST[$key] ?? ''));
    }
    $dbPass = (string) ($_POST['db_pass'] ?? '');
    if (!hash_equals((string) config()['db_pass'], $dbPass)) {
        $pdo->prepare('INSERT INTO login_attempts (ip_hash, username, success, attempted_at) VALUES (?, ?, 0, ?)')
            ->execute([$ipHash, '#setup', now_utc()]);
        sleep(1);
        $errors[] = 'Veritabanı şifresi config.php ile eşleşmiyor.';
    }

    $accounts = [];
    foreach ([1, 2] as $i) {
        $username = $values["u$i"];
        $password = (string) ($_POST["p$i"] ?? '');
        $again = (string) ($_POST["r$i"] ?? '');
        if ($i === 2 && $username === '' && $password === '') {
            continue;
        }
        try {
            $username = validate_username($username);
            validate_password($password);
            if (!hash_equals($password, $again)) {
                throw new HttpError(422, 'Şifreler aynı değil.');
            }
            $name = $values["n$i"] !== '' ? mb_substr($values["n$i"], 0, 80) : $username;
            $accounts[] = [$username, $name, hash_password($password)];
        } catch (HttpError $error) {
            $errors[] = "$i. hesap: " . $error->getMessage();
        }
    }
    if (count($accounts) === 2 && $accounts[0][0] === $accounts[1][0]) {
        $errors[] = 'İki hesabın kullanıcı adı aynı olamaz.';
    }

    if (!$errors) {
        $pdo->beginTransaction();
        // Lock the table so two setup submissions cannot both create "first" accounts.
        $count = (int) $pdo->query('SELECT COUNT(*) FROM users FOR UPDATE')->fetchColumn();
        if ($count > 0) {
            $pdo->rollBack();
            page('Kurulum', '<h1>Kurulum zaten tamamlanmış</h1><p><a href="../yonetim/">Yönetim paneline git</a></p>');
        }
        $insert = $pdo->prepare('INSERT INTO users (username, display_name, password_hash, must_change, created_at) VALUES (?, ?, ?, 1, ?)');
        foreach ($accounts as [$username, $name, $hash]) {
            $insert->execute([$username, $name, $hash, now_utc()]);
        }
        $pdo->commit();
        $list = implode('', array_map(fn ($a) => '<li><b>' . e($a[0]) . '</b></li>', $accounts));
        page('Kurulum tamamlandı', '<h1>Hazır</h1><p class="ok">Hesaplar oluşturuldu.</p><ul>' . $list . '</ul>'
            . '<p>İlk girişte her kullanıcıdan kendi şifresini belirlemesi istenecek.</p>'
            . '<p>Güvenlik için şimdi bu dosyayı (<b>api/setup.php</b>) cPanel Dosya Yöneticisi\'nden silebilirsin; dosya kalsa da artık çalışmaz.</p>'
            . '<p><a href="../yonetim/">Yönetim paneline git →</a></p>');
    }
}

$errorHtml = $errors ? '<div class="err">' . implode('<br>', array_map('e', $errors)) . '</div>' : '';
$account = function (int $i, bool $optional) use ($values): string {
    return '<fieldset><legend>' . $i . '. yönetici' . ($optional ? ' <small>(isteğe bağlı)</small>' : '') . '</legend>'
        . '<label for="u' . $i . '">Kullanıcı adı</label><input id="u' . $i . '" name="u' . $i . '" value="' . e($values["u$i"]) . '" autocomplete="off" ' . ($optional ? '' : 'required') . '>'
        . '<label for="n' . $i . '">Görünen ad</label><input id="n' . $i . '" name="n' . $i . '" value="' . e($values["n$i"]) . '" placeholder="Örn. Ali Eren">'
        . '<label for="p' . $i . '">Geçici şifre</label><input id="p' . $i . '" name="p' . $i . '" type="password" minlength="' . MIN_PASSWORD_LENGTH . '" autocomplete="new-password" ' . ($optional ? '' : 'required') . '>'
        . '<label for="r' . $i . '">Geçici şifre (tekrar)</label><input id="r' . $i . '" name="r' . $i . '" type="password" autocomplete="new-password" ' . ($optional ? '' : 'required') . '>'
        . '</fieldset>';
};

page('Kurulum', '<h1>Kurozen yönetim kurulumu</h1>'
    . '<p>Tablolar hazır. İlk yönetici hesaplarını oluştur. Bu sayfa yalnızca bir kez çalışır.</p>' . $errorHtml
    . '<form method="post" autocomplete="off">'
    . '<fieldset><legend>Doğrulama</legend><label for="db_pass">config.php\'deki veritabanı şifresi</label><input id="db_pass" name="db_pass" type="password" required><small>Kurulumu yalnızca sunucuya erişimi olan kişinin yapabilmesi için.</small></fieldset>'
    . $account(1, false) . $account(2, true)
    . '<p><small>Şifre en az ' . MIN_PASSWORD_LENGTH . ' karakter. İlk girişte herkes kendi şifresini belirler.</small></p>'
    . '<button type="submit">Hesapları oluştur</button></form>');
