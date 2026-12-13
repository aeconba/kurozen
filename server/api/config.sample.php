<?php
/*
 * Bu dosyayı aynı klasörde "config.php" adıyla kopyalayın ve cPanel'de oluşturduğunuz
 * MySQL veritabanı bilgilerini yazın. config.php hiçbir zaman GitHub'a eklenmez.
 */
return [
    'db_host' => 'localhost',
    'db_name' => 'cpanelkullanici_kurozen',
    'db_user' => 'cpanelkullanici_kurozen',
    'db_pass' => 'BURAYA-VERITABANI-SIFRESI',
    // Site https ile açılıyorsa true kalmalı. Yalnızca yerel testte false yapın.
    'secure_cookies' => true,

    /*
     * İsteğe bağlı: aşağıdaki bölümler boşken site eskisi gibi çalışır (SMS ve e-posta gitmez).
     * Doldurmak için başlarındaki // işaretlerini kaldırın. Şifreleri kimseyle paylaşmayın.
     */

    // NetGSM: giriş kodu, teklif durumu ve "parça bulundu" SMS'leri. Doldurulunca telefonla giriş kod ister.
    // 'sms' => [
    //     'provider' => 'netgsm',
    //     'usercode' => 'NETGSM-KULLANICI-KODU',      // NetGSM abone numarası / kullanıcı kodu
    //     'password' => 'NETGSM-API-SIFRESI',         // NetGSM panelinde API için tanımlanan şifre
    //     'header' => 'ONAYLI-BASLIK',                // NetGSM'de onaylanmış gönderici adı (mesaj başlığı)
    //     'daily_limit' => 300,                        // Günlük en fazla SMS (kötüye kullanıma karşı)
    //     'otp_package' => false,                      // OTP paketi alındıysa true: giriş kodları OTP hattından gider
    // ],

    // Yeni teklif / talep / ilgi bildiriminde yöneticilere e-posta. Adres bu alan adında olmalı (ör. bildirim@kurozen.tr).
    // 'mail' => ['from' => 'bildirim@kurozen.tr'],

    // Cloudflare Turnstile: teklif, ilgi bildirimi, parça talebi ve SMS kodu formlarında bot koruması.
    // Cloudflare panelinde Turnstile → Add widget (alan adı: kurozen.tr) ile anahtarları alın.
    // 'turnstile' => ['site_key' => 'SITE-ANAHTARI', 'secret' => 'GIZLI-ANAHTAR'],
];
