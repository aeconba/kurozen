# Hesap silme ve Müşteriler sekmesi Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Müşteri hesabını kodla kalıcı silebilsin; yönetici Müşteriler sekmesinde kayıtlı / online / silinmiş / yasaklı müşterileri ve geçmişlerini görsün, yasaklasın, IP engellesin.

**Architecture:** `customers` tablosuna durum sütunları, iki yeni tablo (`customer_bans`, `ip_blocks`); silme kodu mevcut `email_codes` akışında `purpose 'delete'`. Yönetici uçları `require_user()` ile korunur. Arayüz: Hesabım'da silme penceresi, panelde `/yonetim/musteriler/` (liste + `?id=` detay).

**Tech Stack:** PHP 8.1 + MySQL, Next.js 16 statik export, React 19, Tailwind 4; testler: node API betikleri (sahte SMTP), Playwright e2e, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-hesap-silme-musteriler-design.md`

## Global Constraints

- IP adresi açık saklanmaz ve panelde gösterilmez; yalnızca `private_hash('form', client_ip())` ile aynı özet kullanılır (rate_limit ile aynı).
- Yasak değerleri yalnızca özet olarak: `private_hash('ban', 'email', $email)`, `private_hash('ban', 'phone', $phone)` (telefon `loose_phone` ile normalize edilmiş hâli).
- Silinen hesabın adı, e-postası, telefonu saklanmaz; kayıtlarda ad `"Silinmiş müşteri"`, telefon `""` olur.
- Online = `last_seen_at` son 300 saniye içinde, silinmemiş, yasaklanmamış.
- IP engeli seçenekleri: 1, 7, 30 gün ya da süresiz (`days: 0`). Yönetici rotaları (`auth/`, `users/`, `admin/`, `messages/` önekleri) engelden etkilenmez.
- Bütün yönetici işlemleri `audit()` ile İşlem geçmişine yazılır.
- Metinler Türkçe, hukuki garanti iddiası yok; slogan bu ekranlarda yok; e-postada slogan yok.
- `server/api/config.php` asla commit edilmez, zip'e girmez. Test betikleri yalnızca yerel test veritabanında.
- Commit sonu: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` ve `Claude-Session: https://claude.ai/code/session_01CKxwhDib45dc7ybEk6QaVu`.

## Review Focus

1. Silinmiş müşterinin teklifi / ilgisi panelde boş telefonla açılınca sayfa çökmemeli → Task 4 e2e adımı.
2. Silme kodu girişte, giriş kodu silmede kullanılamamalı → Task 1 testi.
3. Yasaklanan müşterinin açık oturumu hemen bitmeli; aynı telefonla (farklı yazımla, `+90…`) yeni e-postayla kayıt reddedilmeli → Task 2 testi.
4. IP engeli yöneticiyi panelden atmamalı; engel kaldırılınca müşteri yeniden erişmeli → Task 2 testi.
5. Silinen müşterinin fiyat alarmı / e-posta bağlantısı kalmamalı: fiyat düşünce o adrese e-posta gitmemeli → Task 1 testi.

---

### Task 1: Sunucu — şema ve hesap silme

**Files:**
- Modify: `server/api/lib/schema.php` (SCHEMA_VERSION 8; `add_column_if_missing` ile `customers.deleted_at DATETIME NULL`, `banned_at DATETIME NULL`, `last_seen_at DATETIME NULL`, `last_ip_hash CHAR(64) NULL`; `ALTER TABLE customers MODIFY email VARCHAR(190) NULL`; yeni tablolar `customer_bans (value_hash CHAR(64) PK, kind VARCHAR(8), customer_id INT UNSIGNED, created_at DATETIME)`, `ip_blocks (ip_hash CHAR(64) PK, customer_id INT UNSIGNED NULL, until DATETIME NULL, created_by INT UNSIGNED NULL, created_at DATETIME)`)
- Modify: `server/api/lib/customer.php`, `server/api/lib/messages.php`, `server/api/index.php`
- Create: `scripts/api-customers-test.mjs` (yardımcılar `scripts/api-account-test.mjs` ile aynı kalıp: `browser()`, `check()`, `startFakeSmtp(2525)`, `lastTo()`, `codeIn()`); `package.json` → `"test:api:customers": "node scripts/api-customers-test.mjs"`; scratchpad `run-all-api.sh`'a ekle.

**Interfaces:**
- Produces: `POST customer/delete-code {}` → `{status:'sent', expiresIn, resendIn, attempts}` (girişli değilse 401); `POST customer/delete {code}` → `{result:'deleted'|'wrong'|'expired'|'locked'|'none', attemptsLeft?}`; `delete_customer(array $customer): void`; `account_code_message($code, $purpose)` artık `'register'|'login'|'delete'` alır (konu `"Kurozen Gear hesap silme kodun"`, not: `"Bu kodu sen istemediysen hesabın güvende; kimseyle paylaşma."`).
- `current_customer()` silinmiş/yasaklı müşteriyi döndürmez.

- [ ] **Step 1: Failing test** — `api-customers-test.mjs` "Silme" bölümü:
  - girişsiz `customer/delete-code` → 401
  - kayıt + giriş sonrası `delete-code` → 200, e-posta konusu `Kurozen Gear hesap silme kodun`
  - silme koduyla `customer/verify` → `result === 'none'` (Review 2)
  - yeni giriş kodu iste (61 sn bekle), o kodla `customer/delete` → `result === 'none'` (Review 2)
  - yanlış kod → `wrong`, `attemptsLeft === 4`
  - doğru silme kodu → `deleted`; ardından `customer/me` → `customer === null`
  - silmeden önce bıraktığı teklifin `admin/snapshot`'ta `ownerPhone === ''` ve sahibinin kayıtlarında görünmediği; ilgi kaydında `name === 'Silinmiş müşteri'`
  - silmeden önce kurduğu fiyat alarmı: yönetici fiyatı düşürünce o adrese yeni e-posta yok (Review 5)
  - aynı e-postayla `customer/login` → "hesap bulunamadı" e-postası (hesap gerçekten yok), yeniden kayıt mümkün
- [ ] **Step 2:** `run-api.sh config-e2e.php scripts/api-customers-test.mjs` → 404'lerle FAIL.
- [ ] **Step 3: Implement** — `customer_delete_code()` (`issue_account_code($email, 'delete', null)`); `customer_delete()` (`customer_verify` ile aynı kod kontrolü ama yalnızca `purpose === 'delete'` ve oturumdaki e-posta; doğruysa `delete_customer`, oturum çerezini sil); `customer_verify` `purpose 'delete'` satırını `none` sayar. `delete_customer`: tek transaction'da `owner = 'c:<id>'` kayıtlarında `name`→`Silinmiş müşteri`, `phone`/`ownerPhone`→`''`, owner NULL (`write_record`, sürüm artar); `price_alerts`, `customer_sessions` (customer_id), `email_codes` (e-posta), adresin `contacts`/`record_contacts`/`contact_tokens` satırları silinir; `customers` satırında `email=NULL, name='', phone='', deleted_at=now`; `audit('customer-delete', 'c:<id>')`.
- [ ] **Step 4:** test PASS; `run-all-api.sh` hepsi geçer.
- [ ] **Step 5: Commit** `Sunucu: hesap silme (kod, anonimleştirme)`.

### Task 2: Sunucu — Müşteriler, yasak, IP engeli, online

**Files:** Modify `server/api/lib/customer.php` (ya da yeni `server/api/lib/customers-admin.php`, index.php'de require), `server/api/index.php`; Test: `scripts/api-customers-test.mjs` "Yönetim" bölümü (yönetici girişi `scripts/api-test.mjs`'deki kurulum + giriş kalıbıyla).

**Interfaces:**
- Consumes: Task 1 sütunları/tabloları, `delete_customer`.
- Produces (hepsi `require_user()`):
  - `GET admin/customers` → `{customers: CustomerRow[], counts: {total, online, deleted, banned}}`; `CustomerRow = {id, name, email, phone, createdAt, lastLoginAt, lastSeenAt, online, status: 'active'|'banned'|'deleted', ipBlocked, records}`; `total` = silinmemiş müşteri sayısı.
  - `GET admin/customer&id=N` → `{customer: CustomerRow, records: [{kind:'offer'|'interest'|'request'|'build'|'alert', id, title, status, createdAt}]}` (tarihe göre yeni→eski; başlık: teklif `fields.title`, ilgi `listingTitle`, talep `part`, sistem `"Sistem talebi · " + bütçe`, alarm ilan başlığı).
  - `POST admin/customer-ban {id}`, `POST admin/customer-unban {id}`, `POST admin/ip-block {id, days: 0|1|7|30}`, `POST admin/ip-unblock {id}` → `{customer: CustomerRow}`.
  - `customer_gate(string $route): void` index.php'de `migrate_if_needed` sonrası; yönetici önekleri dışında, engelli IP → `403 'Bu bağlantıdan erişim engellendi.'`.
  - `current_customer()` bulduğunda `last_seen_at`/`last_ip_hash`'i 60 sn'de bir günceller.
  - `customer_register`/`customer_login`: e-posta ya da telefon özeti `customer_bans`'ta ise `403 'Bu bilgilerle kayıt ya da giriş yapılamıyor.'`.

- [ ] **Step 1: Failing test:**
  - yöneticisiz `admin/customers` → 401
  - kayıtlı müşteri listede, `online === true`, counts doğru; silinen müşteri `status 'deleted'`, `email === null`
  - detayda teklif + ilgi + alarm kayıtları
  - ban → müşterinin `customer/me` → `null`; aynı e-postayla login → 403; farklı e-posta + aynı telefon `+90 532…` yazımıyla register → 403 (Review 3); unban → login çalışır
  - ip-block (days 7) → aynı IP'den `customer/me` ve `data/public` → 403, yönetici `admin/customers` → 200 (Review 4); ip-unblock → 200
  - geçersiz `days: 5` → 422
  - İşlem geçmişinde (`admin/audit`) `customer-ban`, `ip-block` satırları
- [ ] **Step 2:** FAIL doğrula.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** PASS + `run-all-api.sh`.
- [ ] **Step 5: Commit** `Sunucu: Müşteriler, yasak, IP engeli`.

### Task 3: Hesabım — silme penceresi (sunucu + demo)

**Files:** Modify `src/components/account/account-profile.tsx` (Çıkış yap'ın altına `DeleteAccount`), `src/lib/demo-accounts.ts` (`removeDemoAccount(email: string): void`); Create `src/components/account/delete-account.tsx`; Test: `src/lib/demo-accounts.test.ts`, `scripts/e2e.mjs` adımı.

**Interfaces:** Consumes Task 1 uçları; demo kodu mevcut `src/lib/otp.ts` ile (e-posta anahtarlı, ekranda "Demo modu: e-posta gönderilmedi").

- Akış: kırmızı-kenarlı ikincil buton "Hesabımı kalıcı olarak sil" → Dialog: neyin silineceği (ad, e-posta, telefon, oturumlar, alarmlar silinir; teklif ve talepler adın olmadan kayıtlarda kalır) → "Silme kodunu gönder" 10 saniye `disabled`, etiket `Silme kodunu gönder (10)` geri sayar → kod alanı → "Hesabımı sil" → başarı: `signOut()`, `/`'a git, toast `Hesabın silindi`.
- [ ] **Step 1: Failing tests** — vitest `removeDemoAccount` deneme hesabını siler, `DEMO_ACCOUNT`'u silmez; e2e adımı "Hesap silme: 10 sn sayaç, kod, hesap silinir, aynı e-postayla giriş olmaz" (sayaç sırasında buton disabled, `waitForTimeout(10500)` sonra etkin).
- [ ] **Step 2:** FAIL doğrula. **Step 3:** Uygula. **Step 4:** vitest + tsc + `run-demo-e2e.sh` PASS.
- [ ] **Step 5: Commit** `Hesabım: kalıcı hesap silme`.

### Task 4: Panel — Müşteriler sekmesi

**Files:** Create `src/app/yonetim/musteriler/page.tsx`, `src/components/admin/admin-customers.tsx`; Modify `src/components/admin/admin-shell.tsx` (İş akışı grubuna, Sistem talepleri'nin altına `{href:'/yonetim/musteriler/', label:'Müşteriler', icon: UserRound, key: <boş kısayol harfi>}`, `serverOnly`), `src/components/admin/admin-command.tsx`; Test: `scripts/server-e2e.mjs`.

**Interfaces:** Consumes Task 2 uçları.

- Liste: dört sayaç kartı (Toplam, Online, Silinmiş, Yasaklı), arama (ad/e-posta/telefon), durum sekmeleri (Tümü/Online/Yasaklı/Silinmiş), tablo (mobilde kart). Satır → `/yonetim/musteriler/?id=N`.
- Detay: bilgiler, kayıt / son giriş / son görülme, kayıt zaman çizelgesi (her biri ilgili yönetim sayfasına bağlantı), işlemler: "Yasakla" / "Yasağı kaldır" (onay penceresi), "IP'yi engelle" (1/7/30 gün/süresiz radyo + "Aynı IP'yi başka müşteriler de paylaşıyor olabilir" uyarısı) / "IP engelini kaldır".
- Demo'da: "Müşteriler yalnızca sunucu sürümünde" açıklaması.
- [ ] **Step 1: Failing e2e** (server-e2e sonuna): yönetici Müşteriler'de satıcıyı görür, detayda teklifini görür; yeni bir müşteri kayıt olur, teklif bırakır, hesabını siler; panelde "Silinmiş" sayısı 1, o teklif yönetim teklif sayfasında açılır ve "Silinmiş müşteri"/boş telefonla çökmez (Review 1); yasakla → o müşterinin sayfası girişe düşer; yasağı kaldır.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. **Step 4:** `run-e2e.sh` PASS, konsol hatası yok.
- [ ] **Step 5: Commit** `Panel: Müşteriler sekmesi`.

### Task 5: Belgeler, sürüm, paket

- KVKK (`src/content/legal.tsx`): hesabını Hesabım'dan kalıcı silebileceği ve neyin kaldığı; kötüye kullanımda e-posta/telefon özetinin yasak listesinde tutulabileceği; IP'nin özetinin güvenlik için tutulduğu (açık hâli değil).
- README: Müşteri hesapları bölümüne silme; yeni "Müşteriler sekmesi" paragrafı; `test:api:customers`.
- `npm version 0.14.0 --no-git-tag-version`; tüm testler (vitest, tsc, run-all-api, demo e2e, server e2e) geçer.
- Commit `v0.14.0: hesap silme ve Müşteriler sekmesi`, push; `npm run build:cpanel` → zip (`-x "api/config.php"`) → SendUserFile.
