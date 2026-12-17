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

        "CREATE TABLE IF NOT EXISTS audit_log (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id INT UNSIGNED NULL,
            user_name VARCHAR(80) NULL,
            action VARCHAR(40) NOT NULL,
            target VARCHAR(120) NOT NULL DEFAULT '',
            detail VARCHAR(255) NOT NULL DEFAULT '',
            ip_hash CHAR(64) NOT NULL,
            created_at DATETIME NOT NULL,
            KEY by_time (created_at)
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

        // One pending login code per phone. Only a keyed hash of the code is kept, for five minutes.
        "CREATE TABLE IF NOT EXISTS otp_codes (
            phone VARCHAR(20) NOT NULL PRIMARY KEY,
            code_hash CHAR(64) NOT NULL,
            attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
            sent_at DATETIME NOT NULL,
            expires_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Signed-in customers (after an SMS code). The cookie holds a random token; only its hash is stored.
        "CREATE TABLE IF NOT EXISTS customer_sessions (
            token_hash CHAR(64) NOT NULL PRIMARY KEY,
            phone VARCHAR(20) NOT NULL,
            created_at DATETIME NOT NULL,
            expires_at DATETIME NOT NULL,
            KEY by_phone (phone),
            KEY by_expiry (expires_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Every SMS and e-mail the site sent or tried to send: what for, to whom (hashed), and how it went.
        // Message texts are not kept, so login codes never sit in the database.
        "CREATE TABLE IF NOT EXISTS notifications (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            channel VARCHAR(8) NOT NULL,
            purpose VARCHAR(32) NOT NULL,
            record_ref VARCHAR(90) NULL,
            target_hash CHAR(64) NOT NULL,
            status VARCHAR(12) NOT NULL,
            detail VARCHAR(190) NULL,
            created_at DATETIME NOT NULL,
            KEY by_time (channel, created_at),
            KEY by_record (record_ref)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Customer e-mail addresses. Notifications reach an address only after its owner clicked the link in a
        // verification mail, and only for records it was confirmed for (record_contacts.confirmed_at).
        "CREATE TABLE IF NOT EXISTS contacts (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(190) NOT NULL UNIQUE,
            verified_at DATETIME NULL,
            unsubscribed_at DATETIME NULL,
            created_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS record_contacts (
            kind VARCHAR(16) NOT NULL,
            record_id VARCHAR(64) NOT NULL,
            contact_id INT UNSIGNED NOT NULL,
            confirmed_at DATETIME NULL,
            created_at DATETIME NOT NULL,
            PRIMARY KEY (kind, record_id, contact_id),
            KEY by_contact (contact_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Verification links (24 hours, single use) and the proofs a verified browser keeps. Only hashes are stored.
        "CREATE TABLE IF NOT EXISTS contact_tokens (
            token_hash CHAR(64) NOT NULL PRIMARY KEY,
            contact_id INT UNSIGNED NOT NULL,
            kind VARCHAR(16) NULL,
            record_id VARCHAR(64) NULL,
            expires_at DATETIME NOT NULL,
            used_at DATETIME NULL,
            created_at DATETIME NOT NULL,
            KEY by_contact (contact_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Price alerts: a phone (verified by SMS sign-in) or a confirmed e-mail (record_contacts kind 'alert') hears
        // when a listing gets cheaper than the price it had when the alert was set or last sent.
        "CREATE TABLE IF NOT EXISTS price_alerts (
            id VARCHAR(40) NOT NULL PRIMARY KEY,
            listing_id VARCHAR(64) NOT NULL,
            phone VARCHAR(20) NULL,
            key_hash CHAR(64) NOT NULL,
            baseline INT NOT NULL,
            created_at DATETIME NOT NULL,
            notified_at DATETIME NULL,
            KEY by_listing (listing_id),
            KEY by_phone (phone)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Customer accounts: name, e-mail (verified by a code when the account was made) and a contact number for
        // the sale. No password: every sign-in is a fresh code sent to the address.
        "CREATE TABLE IF NOT EXISTS customers (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            email VARCHAR(190) NULL UNIQUE,
            name VARCHAR(80) NOT NULL,
            phone VARCHAR(20) NOT NULL,
            created_at DATETIME NOT NULL,
            last_login_at DATETIME NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Banned e-mail addresses and phone numbers, kept only as hashes so a banned customer cannot come back.
        "CREATE TABLE IF NOT EXISTS customer_bans (
            value_hash CHAR(64) NOT NULL PRIMARY KEY,
            kind VARCHAR(8) NOT NULL,
            customer_id INT UNSIGNED NULL,
            created_at DATETIME NOT NULL,
            KEY by_customer (customer_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // Blocked connections, by the same IP hash the form limits use (the address itself is never stored).
        "CREATE TABLE IF NOT EXISTS ip_blocks (
            ip_hash CHAR(64) NOT NULL PRIMARY KEY,
            customer_id INT UNSIGNED NULL,
            until DATETIME NULL,
            created_by INT UNSIGNED NULL,
            created_at DATETIME NOT NULL,
            KEY by_customer (customer_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // The private side of a listing's device: serial number (normalised in serial_key to find the same device
        // again), when and from which offer it was bought, notes. Never part of the public listing.
        "CREATE TABLE IF NOT EXISTS devices (
            listing_id VARCHAR(64) NOT NULL PRIMARY KEY,
            serial VARCHAR(64) NOT NULL,
            serial_key VARCHAR(64) NOT NULL,
            acquired_at DATE NULL,
            source_offer_id VARCHAR(64) NULL,
            notes VARCHAR(500) NOT NULL DEFAULT '',
            updated_by INT UNSIGNED NULL,
            updated_at DATETIME NOT NULL,
            KEY by_serial (serial_key)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // What a listed device cost (purchase, extra costs). Admin only; never part of the public listing record.
        "CREATE TABLE IF NOT EXISTS listing_costs (
            listing_id VARCHAR(64) NOT NULL PRIMARY KEY,
            purchase_cost INT UNSIGNED NULL,
            extra_cost INT UNSIGNED NOT NULL DEFAULT 0,
            note VARCHAR(200) NOT NULL DEFAULT '',
            updated_by INT UNSIGNED NULL,
            updated_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        // One pending sign-up or sign-in code per address (10 minutes, 5 tries). Only the code's hash is stored;
        // a sign-up keeps the name and number it was asked with until the code is confirmed.
        "CREATE TABLE IF NOT EXISTS email_codes (
            email VARCHAR(190) NOT NULL PRIMARY KEY,
            code_hash CHAR(64) NOT NULL,
            purpose VARCHAR(10) NOT NULL,
            payload TEXT NULL,
            attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
            sent_at DATETIME NOT NULL,
            expires_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS contact_devices (
            token_hash CHAR(64) NOT NULL PRIMARY KEY,
            contact_id INT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL,
            KEY by_contact (contact_id)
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
    add_column_if_missing($pdo, 'records', 'owner', 'VARCHAR(20) NULL, ADD KEY by_owner (kind, owner)');
    add_column_if_missing($pdo, 'users', 'email', 'VARCHAR(190) NULL');
    add_column_if_missing($pdo, 'users', 'notify', 'TINYINT(1) NOT NULL DEFAULT 1');
    add_column_if_missing($pdo, 'users', 'totp_secret', 'VARCHAR(64) NULL');
    add_column_if_missing($pdo, 'users', 'totp_pending', 'VARCHAR(64) NULL');
    add_column_if_missing($pdo, 'users', 'totp_last_step', 'BIGINT NULL');
    add_column_if_missing($pdo, 'users', 'backup_codes', 'TEXT NULL');
    add_column_if_missing($pdo, 'users', 'phone', 'VARCHAR(20) NULL');
    add_column_if_missing($pdo, 'customer_sessions', 'customer_id', 'INT UNSIGNED NULL, ADD KEY by_customer (customer_id)');
    add_column_if_missing($pdo, 'price_alerts', 'customer_id', 'INT UNSIGNED NULL, ADD KEY by_customer (customer_id)');
    // A deleted account keeps only its id and dates: the address is cleared, so it may be empty.
    $pdo->exec('ALTER TABLE customers MODIFY email VARCHAR(190) NULL');
    add_column_if_missing($pdo, 'customers', 'deleted_at', 'DATETIME NULL');
    add_column_if_missing($pdo, 'customers', 'banned_at', 'DATETIME NULL');
    add_column_if_missing($pdo, 'customers', 'last_seen_at', 'DATETIME NULL');
    add_column_if_missing($pdo, 'customers', 'last_ip_hash', 'CHAR(64) NULL');
    // When the member ticked the blog newsletter themselves (their consent); NULL when they are not subscribed.
    add_column_if_missing($pdo, 'customers', 'newsletter_at', 'DATETIME NULL');
    use_customer_accounts($pdo);
    $pdo->prepare('UPDATE settings SET value = ? WHERE name = ?')->execute([(string) SCHEMA_VERSION, 'schema_version']);
}

function add_column_if_missing(PDO $pdo, string $table, string $column, string $definition): void
{
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?');
    $stmt->execute([$table, $column]);
    if ((int) $stmt->fetchColumn() === 0) {
        $pdo->exec("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
    }
}

/**
 * Records belong to customer accounts ("c:<id>"). Owners from the old phone sign-in are dropped: with SMS off those
 * numbers were never verified, so they must not open anyone's records. Old SMS sessions end.
 */
function use_customer_accounts(PDO $pdo): void
{
    $pdo->exec("UPDATE records SET owner = NULL WHERE owner IS NOT NULL AND owner NOT LIKE 'c:%'");
    $pdo->exec('DELETE FROM customer_sessions WHERE customer_id IS NULL');
}

const SCHEMA_VERSION = 11;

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
