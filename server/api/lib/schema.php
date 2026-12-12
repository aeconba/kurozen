<?php
declare(strict_types=1);

/** Tables, created by setup.php. Statements are idempotent so setup can be re-run safely. */
function schema_statements(): array
{
    return [
        "CREATE TABLE IF NOT EXISTS settings (
            name VARCHAR(64) NOT NULL PRIMARY KEY,
            value TEXT NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS users (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(32) NOT NULL UNIQUE,
            display_name VARCHAR(80) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            must_change TINYINT(1) NOT NULL DEFAULT 1,
            active TINYINT(1) NOT NULL DEFAULT 1,
            session_version INT UNSIGNED NOT NULL DEFAULT 0,
            created_by INT UNSIGNED NULL,
            created_at DATETIME NOT NULL,
            last_login_at DATETIME NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS login_attempts (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            ip_hash CHAR(64) NOT NULL,
            username VARCHAR(64) NOT NULL,
            success TINYINT(1) NOT NULL,
            attempted_at DATETIME NOT NULL,
            KEY by_ip (ip_hash, attempted_at),
            KEY by_user (username, attempted_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS messages (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            sender_id INT UNSIGNED NOT NULL,
            recipient_id INT UNSIGNED NOT NULL,
            body TEXT NOT NULL,
            created_at DATETIME NOT NULL,
            read_at DATETIME NULL,
            KEY thread (sender_id, recipient_id, id),
            KEY inbox (recipient_id, read_at),
            CONSTRAINT fk_msg_sender FOREIGN KEY (sender_id) REFERENCES users(id),
            CONSTRAINT fk_msg_recipient FOREIGN KEY (recipient_id) REFERENCES users(id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS listing_stats (
            listing_id VARCHAR(64) NOT NULL PRIMARY KEY,
            views INT UNSIGNED NOT NULL DEFAULT 0,
            favorites INT UNSIGNED NOT NULL DEFAULT 0
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // One row per (visitor, listing, day): a view is counted once a day per visitor.
        // The visitor is a keyed hash of the IP that changes every day, so it cannot be followed over time.
        "CREATE TABLE IF NOT EXISTS view_marks (
            mark CHAR(64) NOT NULL PRIMARY KEY,
            day DATE NOT NULL,
            KEY by_day (day)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // One row per (visitor, listing) while the listing is favorited, so the count cannot be inflated by repeats.
        "CREATE TABLE IF NOT EXISTS favorite_marks (
            mark CHAR(64) NOT NULL PRIMARY KEY,
            listing_id VARCHAR(64) NOT NULL,
            created_at DATETIME NOT NULL,
            KEY by_listing (listing_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
}

function create_schema(PDO $pdo): void
{
    foreach (schema_statements() as $sql) {
        $pdo->exec($sql);
    }
    $stmt = $pdo->prepare('INSERT IGNORE INTO settings (name, value) VALUES (?, ?)');
    $stmt->execute(['hash_secret', bin2hex(random_bytes(32))]);
    $stmt->execute(['schema_version', '1']);
}
