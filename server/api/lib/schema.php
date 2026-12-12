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

        // Listings, offers, interests and part requests. The browser owns the shape of each record (data is JSON);
        // the server keeps a version per record so two admins cannot silently overwrite each other.
        "CREATE TABLE IF NOT EXISTS records (
            kind VARCHAR(16) NOT NULL,
            id VARCHAR(64) NOT NULL,
            data MEDIUMTEXT NOT NULL,
            version INT UNSIGNED NOT NULL DEFAULT 1,
            is_public TINYINT(1) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY (kind, id),
            KEY public_records (kind, is_public)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Secret keys that let a customer follow their own offer or part request without an account.
        // Only a hash is stored; the key itself lives in the customer's browser and link.
        "CREATE TABLE IF NOT EXISTS record_keys (
            kind VARCHAR(16) NOT NULL,
            id VARCHAR(64) NOT NULL,
            key_hash CHAR(64) NOT NULL,
            PRIMARY KEY (kind, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Photos are kept in the database so no upload folder has to be made writable or hidden on the host.
        "CREATE TABLE IF NOT EXISTS photos (
            id VARCHAR(40) NOT NULL PRIMARY KEY,
            mime VARCHAR(20) NOT NULL,
            bytes MEDIUMBLOB NOT NULL,
            width INT UNSIGNED NOT NULL,
            height INT UNSIGNED NOT NULL,
            is_public TINYINT(1) NOT NULL DEFAULT 0,
            owner VARCHAR(90) NULL,
            uploader_hash CHAR(64) NOT NULL,
            created_at DATETIME NOT NULL,
            KEY by_owner (owner),
            KEY unclaimed (owner, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Simple per-visitor limits for public forms (offers, interests, uploads).
        "CREATE TABLE IF NOT EXISTS form_hits (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            action VARCHAR(32) NOT NULL,
            ip_hash CHAR(64) NOT NULL,
            at DATETIME NOT NULL,
            KEY by_action (action, ip_hash, at)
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
    $stmt->execute(['schema_version', (string) SCHEMA_VERSION]);
    $stmt->execute(['offer_seq', '0']);
    $pdo->prepare('UPDATE settings SET value = ? WHERE name = ?')->execute([(string) SCHEMA_VERSION, 'schema_version']);
}

const SCHEMA_VERSION = 2;

/** Brings an older install up to date. Every statement is idempotent, so running it twice is harmless. */
function migrate_if_needed(PDO $pdo): void
{
    $stmt = $pdo->prepare('SELECT value FROM settings WHERE name = ?');
    $stmt->execute(['schema_version']);
    $current = (int) $stmt->fetchColumn();
    if ($current > 0 && $current < SCHEMA_VERSION) {
        create_schema($pdo);
    }
}
