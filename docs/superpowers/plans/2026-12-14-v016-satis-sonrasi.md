# v0.16 Satış, teslim tutanağı, satış sonrası, gerçek alıcı yorumu — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Satılan her cihaz için gizli satış kaydı, alıcının onayladığı teslim tutanağı, Hesabım'da "Satın aldıklarım"
(garanti geri sayımı, sorun bildirme, yorum), panelde garanti talepleri ve yorum onayı, 7 gün sonra satış sonrası
e-postası ve sitede yalnızca doğrulanmış alımlardan gelen yorumlar.

**Architecture:** `records` tablosunda üç yeni tür: `sale` (gizli, alıcı hesabıysa owner), `issue` (müşteriye ait),
`review` (müşteriye ait, yayın kararı yöneticide). Hepsi kendi uç noktalarıyla yazılır; `admin/sync` bu türleri
taşımaz. Bildirimler mevcut olay merkezinden (`NOTIFY_EVENTS`, `deliver_event`) gider. Satış sonrası e-postası
`run_due_jobs()` ile, isteklerin sonunda en çok 10 dakikada bir.

**Tech Stack:** PHP 8.1 + MySQL, Next.js 16 statik çıktı, React 19, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-guven-sistemi-design.md` (v0.16 bölümü)

## Global Constraints

- Uydurma yok: örnek yorum, puan, sayı yok; ortalama yalnızca en az 3 yayımlanmış yorumla.
- Kişisel veri herkese açık veriye girmez: sitede yorum için yalnızca "Ad S." + ürün başlığı + tarih + puan + metin.
- Garanti 30 gün varsayılan (ilanın `kzWarrantyDays`'i), teslim gününden; geri alım yalnızca ayıplı/kusurlu üründe.
- Yönetici yorum metnini değiştiremez; yalnızca yayımlar ya da gizler.
- Satış sonrası e-postası satış başına bir kez; bildirim kapalıysa ya da e-posta yoksa gönderilmez.
- Hesap silinince: satış kaydında ad/telefon/e-posta boşaltılır, kayıt saklanır; yorumları silinir.
- Önizleme (GitHub Pages) sürümünde bu özellikler gizli (`serverMode`).
- Slogan e-postalarda yok.

## Review Focus

- Başkasının satışına (id tahmini) sorun ya da yorum yazmak: 404 dönmeli.
- Garanti süresi bitmiş satışa sorun bildirimi: 422 ve anlaşılır metin.
- Aynı satışa ikinci yorum: 409.
- Hesap açmadan önce kaydedilen satış, o e-postayla kayıt/giriş yapılınca hesaba bağlanmalı.
- `run_due_jobs` aynı satış için iki kez e-posta göndermemeli (eşzamanlı iki istek).

---

### Task 1: Sunucu — satış kaydı, tutanak onayı, hesaba bağlama

**Files:** Create `server/api/lib/sales.php`, `scripts/api-sales-test.mjs`; Modify `server/api/index.php`,
`server/api/lib/customer.php` (verify'da satış sahiplenme, silmede e-posta boşaltma), `package.json`.

- POST `admin/sale` {listingId, name, phone, email?, price, deliveredAt (YYYY-MM-DD, ileri tarih değil),
  warrantyDays (0..365), checklist {shown, reportReviewed, warrantyExplained: bool}, accessories ≤200, note ≤500}:
  ilan başına bir satış (`sale` id = `s-<listingId>`), numara `KZ-S-<yıl>-<4 hane>`; e-postanın hesabı varsa owner;
  yoksa e-posta onaysız iletişim kaydına bağlanır. Güncellemede numara ve alıcı onayı korunur.
- GET `admin/sale&listingId=` → {sale|null}; GET `admin/sales` → liste (yeni en üstte).
- Müşteri: `customer/records` yanıtına `purchases` (satış görünümü: numara, ilan başlığı/id, fiyat, teslim tarihi,
  garanti bitişi, kontrol listesi, aksesuar, onay tarihi; not/telefon yok). POST `customer/sale/confirm` {id}: yalnızca
  sahibi, bir kez, `confirmedAt`.
- customer_verify başarılı olunca, e-postasıyla kaydedilmiş sahipsiz satışlar hesaba geçer.
- Test (önce RED): yetkisiz 401; geçersiz tarih 422; kayıt, owner; başka müşteri onaylayamaz (404); hesap sonradan
  açılınca satış "purchases"ta; silinen hesapta satış kalır, ad/telefon/e-posta boş.
- Commit `Sunucu: satış kaydı ve teslim tutanağı`.

### Task 2: Sunucu — garanti talepleri, satış sonrası e-postası

**Files:** Create `server/api/lib/aftersale.php`, Modify `events.php`, `messages.php`, `index.php`, test dosyası.

- POST `customer/issue` {saleId, text 10..1000, photos ≤4}: sahibi, garanti bitmemiş, açık talep yoksa; durum `alindi`;
  olaylar `issue-received` (müşteri), `admin-new-issue`.
- GET `admin/issues`; POST `admin/issue` {id, status ∈ alindi|inceleniyor|onarim|degisim|geri-alim|kapsam-disi|cozuldu,
  reply ≤500}: değişince `issue-update` e-postası (durum + yanıt).
- `run_due_jobs()`: `settings.jobs_at` 10 dakikadan eskiyse; teslimi 7+ gün önce, `followupAt` boş, sahibi olan
  satışlara `sale-followup` (yorum bağlantısı) ve `followupAt` (koşullu UPDATE ile tek gönderim).
- Test: süresi bitmiş 422, başkasının satışı 404, ikinci açık talep 409, durum e-postası gider, takip e-postası bir kez.
- Commit `Sunucu: garanti talepleri ve satış sonrası e-postası`.

### Task 3: Sunucu — yorumlar

- POST `customer/review` {saleId, rating 1..5, text 10..600}: sahibi, satış başına bir (409), durum `bekliyor`.
- GET `admin/reviews`; POST `admin/review` {id, status ∈ yayinda|gizli}; metin değişmez.
- GET `reviews/public` → {reviews: [{id, name "Ad S.", title, rating, text, at}], count, average|null (≥3)}.
- Hesap silinince yorumları silinir.
- Test: yayımlanmamış görünmez, ad kısaltılır, ortalama 2 yorumda null, 3'te var; admin metni değiştiremez.
- Commit `Sunucu: doğrulanmış alıcı yorumları`.

### Task 4: Panel — satış penceresi, tutanak, garanti talepleri, yorumlar

- İlan düzenleyicide (serverMode, ilan satıldı ise) "Satış kaydı" paneli: form + "Teslim tutanağını yazdır"
  (`/yonetim/satis/?listingId=` yazdırılabilir: satış no, ürün, rapor özeti, kontrol listesi, garanti, imza alanları).
- Yeni sayfalar `/yonetim/garanti/` (talepler, durum + yanıt) ve `/yonetim/yorumlar/` (yayımla/gizle); gezinme
  (serverOnly).
- e2e (sunucu).
- Commit `Panel: satış kaydı, garanti talepleri, yorumlar`.

### Task 5: Site — Satın aldıklarım, sorun bildir, yorum, yorumların görünmesi

- `/hesabim/` "Satın aldıklarım": kart (ürün, teslim, garanti kalan gün / bitti), "Teslim aldım, bilgiler doğru",
  tutanak ve kontrol raporu bağlantısı, "Sorun bildir" formu (fotoğraflı), talep durumu, "Yorum yaz" (yıldız + metin).
- Ana sayfada ve `/hakkimizda/`'da yorumlar bölümü yalnızca yayımlanmış yorum varsa; "Doğrulanmış alım" rozeti;
  ortalama ≥3'te.
- e2e (sunucu) + demo e2e'de bölümlerin görünmediği.
- Commit `Site: satın aldıklarım, garanti talebi, yorumlar`.

### Task 6: Belgeler, sürüm, paket

- README, KVKK (satış kaydı, yorumlar), `npm version 0.16.0`, tüm testler, commit, push, cPanel zip.
