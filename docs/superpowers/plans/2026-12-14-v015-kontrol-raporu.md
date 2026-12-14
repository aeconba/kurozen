# v0.15 Kontrol Raporu, cihaz pasaportu, garanti — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Her ilana gerçek değerlerle doldurulan kontrol raporu, gizli seri numaralı cihaz pasaportu ve 1 ay garanti.

**Architecture:** Rapor ve garanti süresi herkese açık ilan kaydında (`inspection`, `kzWarrantyDays`); seri numarası ayrı,
gizli `device` kaydında, kendi yönetici uçlarıyla (ortak `Db` modeline girmez). Sunucu pasaportun herkese açık
özetini hesaplar.

**Tech Stack:** Next.js 16 static export, React 19, TS, Tailwind 4, Vitest, Playwright; PHP 8.1 + MySQL.

**Spec:** `docs/superpowers/specs/2026-12-14-guven-sistemi-design.md`

## Global Constraints

- Şablon yalnızca madde başlığı önerir; değer ve sonuç yöneticiden gelir; boş madde kaydedilmez, yayımlanmaz.
- Seri numarası, kaynak teklif, notlar hiçbir herkese açık yanıtta yok; pasaportta yalnızca son 4 hane.
- "Yenilenmiş" sözcüğü ürün niteliği olarak kullanılmaz. Garanti metninde "yasal hakların saklıdır".
- Pasaport ve seri no alanı yalnızca `serverMode`; önizleme derlemesi için ek iş yok.
- Sınırlar: madde ≤ 40, başlık ≤ 80, değer ≤ 60, not ≤ 200, özet ≤ 400, rapor fotoğrafı ≤ 8, seri no ≤ 64
  (harf, rakam, `-` `/` `.` boşluk), garanti günü 0–365 tam sayı.

## Review Focus

1. Rapor fotoğrafları kaydedilince herkese açık olmalı ve ilan silinince/rapordan çıkarılınca serbest kalmalı (photo_ids).
2. `device` kaydı `data/public`, `admin/snapshot` dışında hiçbir yoldan sızmamalı; pasaport yayında olmayan ilan için 404.
3. Aynı seri numarası iki ilanda: pasaport eski ilanın satıldığını ve cihazın geri döndüğünü gösterir; büyük/küçük harf ve boşluk farkı aynı sayılır.
4. Raporu olmayan eski ilanlar ve `kzWarrantyDays` olmayan eski ilanlar sitede çökmemeli (garanti satırı yok, rapor yok).
5. Gelecek tarihli `checkedAt` ya da geçersiz sonuç değeri 422.

---

### Task 1: Sunucu — rapor doğrulama, cihaz kaydı, pasaport

**Files:** Create `server/api/lib/trust.php`, `scripts/api-trust-test.mjs`; Modify `server/api/index.php`,
`server/api/lib/data.php` (photo_ids rapor fotoğrafları; admin_sync listing'de `clean_listing_inspection`),
`package.json` (`test:api:trust`).

**Produces:** POST `admin/device` `{listingId, serial, acquiredAt?, sourceOfferId?, notes?}` → `{device}`;
GET `admin/device&id=` → `{device|null, duplicates:[{listingId,title,status,soldAt}]}`;
GET `passport/view&id=` → `{serialTail|null, warrantyDays, events:[{type, at, listingId?, title?}]}`
(type: acquired | inspected | listed | sold | returned).

- [ ] Step 1: api-trust-test: geçersiz rapor 422 (gelecek tarih, sonuç "harika", 41 madde); geçerli rapor kaydolur,
  rapor fotoğrafı herkese açık olur, rapordan çıkınca serbest kalır; yöneticisiz admin/device 401; device kaydı
  data/public'te yok; seri no `ABC-1234` ve ` abc-1234 ` aynı → duplicates; pasaport: son 4 hane, olay sırası,
  eski ilan satıldı + returned; taslak ilan pasaportu 404.
- [ ] Step 2: RED. Step 3: uygula. Step 4: run-all-api PASS. Step 5: commit `Sunucu: kontrol raporu ve cihaz pasaportu`.

### Task 2: Ortak model ve şablonlar

**Files:** Create `src/lib/inspection.ts` (+ `inspection.test.ts`); Modify `src/lib/types.ts`.

- `Inspection = {checkedAt; checkedBy; items: InspectionItem[]; photos: Photo[]; summary?}`,
  `InspectionItem = {id; label; result: "ok"|"note"|"fail"; value?; note?}`; `Listing.inspection?`, `Listing.kzWarrantyDays?`.
- `inspectionTemplate(category): string[]` (kategori → öneri başlıkları, bilinmeyende genel), `DEFAULT_WARRANTY_DAYS = 30`,
  `warrantyLabel(days)` ("1 ay Kurozen garantisi" / "N gün…" / null), `hasReport(listing)`.
- [ ] Vitest: her kategori şablonu boş değil ve tekrarsız; warrantyLabel(30/0/undefined/14); hasReport boş maddede false.
- [ ] Commit `Kontrol raporu modeli`.

### Task 3: Panel — rapor, garanti, cihaz bilgisi

**Files:** Create `src/components/admin/inspection-editor.tsx`, `src/components/admin/device-editor.tsx`;
Modify `src/components/admin/admin-listing-editor.tsx`.

- Rapor bölümü: şablondan madde ekle (çipler), özel madde, sonuç (Sorunsuz / Not var / Sorunlu), değer, not, test
  fotoğrafları, kontrol tarihi (bugün), kontrol eden (oturumdaki yönetici adı), özet. Garanti: 30 gün varsayılan,
  "Garantisiz (olduğu gibi)" seçeneği. Cihaz (yalnızca serverMode): seri no, alış tarihi, kaynak teklif, not; aynı seri
  başka ilanda ise uyarı ve bağlantı. İlan kaydından sonra cihaz kaydı ayrı uçla kaydedilir.
- [ ] server-e2e: yönetici ilana 2 madde + değer + fotoğraf + seri no girer; demo e2e: rapor bölümü çalışır, cihaz bölümü yok.
- [ ] Commit `Panel: kontrol raporu, garanti, cihaz`.

### Task 4: Site — rozet, rapor, pasaport, rapor sayfası, garanti sayfası

**Files:** Create `src/components/listings/inspection-report.tsx`, `src/components/listings/device-passport.tsx`,
`src/app/(site)/ilan/rapor/page.tsx`, `src/app/(site)/garanti/page.tsx`; Modify `listing-card.tsx`,
`listing-detail.tsx`, filtre (`domain.ts` extras + explorer), footer.

- Kartta "Kontrol raporlu" rozeti; ilan sayfasında garanti satırı (bağlantı `/garanti/`), rapor bölümü, pasaport
  (serverMode); `/ilan/rapor/?id=` yazdırılabilir, QR ilana; filtre "Kontrol raporlu"; `/garanti/` sayfası.
- [ ] Vitest: filtre. e2e (iki ortam): rozet, rapor, rapor sayfası QR, garanti sayfası; sunucuda pasaport son 4 hane.
- [ ] Commit `Site: kontrol raporu, pasaport, garanti`.

### Task 5: Belgeler, sürüm, paket

- README (kontrol raporu, pasaport, garanti, `test:api:trust`, hukukçu kontrol listesine garanti metni), KVKK
  gerekmez (seri no kişisel veri değil, herkese açık değil); `npm version 0.15.0`; bütün testler; commit
  `v0.15.0: kontrol raporu, cihaz pasaportu, garanti`; push; paket.
