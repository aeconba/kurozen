# v0.17 Fiyat verisi ve ön değerleme — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Adımlar `- [ ]` ile izlenir.

**Goal:** Kurozen'in kendi alış ve satış kayıtlarından fiyat önerisi (panel) ve satıcıya teklif formunda dürüst,
bağlayıcı olmayan bir ön değerleme aralığı.

**Architecture:** Donanım "model anahtarı" çıkarımı (RTX 3060, RX 6700 XT, i5-12400F, Ryzen 5 5600…) TS'de
(`src/lib/pricing.ts`) ve PHP'de (`server/api/lib/pricing.php`) aynı kurallarla; ikisi de
`scripts/fixtures/model-keys.json` test vektörleriyle sınanır. Panel verisi istemcide (admin snapshot + admin/sales)
hesaplanır. Herkese açık ön değerleme sunucuda hesaplanır; yalnızca toplu sayılar döner.

**Tech Stack:** Next.js 16 static export, React 19, TS, Vitest; PHP 8.1 + MySQL.

**Spec:** Kullanıcının isteği (sohbet, 2026-12-14): "kendi satış verinle fiyatlama + anında ön değerleme". Ayrı spec
yok; kurallar aşağıdaki Global Constraints'te. Rulings geçicidir.

## Global Constraints

- Uydurma veri yok: ön değerleme yalnızca son 365 günde Kurozen'in **kabul edilmiş** tekliflerde ödediği fiyatlardan.
- En az 3 benzer kayıt yoksa ön değerleme gösterilmez (`null`), yerine "inceleyip teklif vereceğiz" metni.
- Aralık: 25.–75. yüzdelik, 250 ₺'ye yuvarlanır; tek fiyat gösterilmez.
- Metin: "Ön değerleme kesin teklif değildir; cihazı görmeden fiyat verilmez." Bağlayıcı ifade yok.
- Herkese açık uç nokta tekil kayıt, teklif numarası, tarih ya da kişi bilgisi döndürmez; rate limit'li.
- Önizleme (demo) sürümünde ön değerleme ve fiyat verisi paneli gösterilmez (serverMode).

## Review Focus

1. Model anahtarı yanlış eşleşmesi: "RTX 3060" ile "RTX 3060 Ti", "RX 6700" ile "RX 6700 XT", "i5-12400" ile "i5-12400F" ayrı olmalı.
2. Az veride (1–2 kayıt) tekil fiyat sızmamalı (`count < 3` → `null`).
3. Eski (365 günden eski), reddedilen ya da fiyatsız teklifler hesaba girmemeli.
4. Boş/anlamsız girişte (GPU "yok", "dahili") 200 + `null` dönmeli, hata değil.
5. Panelde satış süresi (ilana çıkış → teslim) negatif ya da eksik tarihte çökmemeli.

---

### Task 1: Model anahtarı (TS + PHP, ortak vektörler)

**Files:** Create `src/lib/pricing.ts`, `src/lib/pricing.test.ts`, `scripts/fixtures/model-keys.json`,
`server/api/lib/pricing.php`; Modify `scripts/api-trust-test.mjs` (vektörleri PHP'ye de uygula, `admin/model-keys` test
uç noktası yerine `valuation` yanıtındaki `key` alanı üzerinden).

**Interfaces — Produces:** `modelKey(text: string): string | null` (TS), `model_key(string $text): ?string` (PHP);
`priceRange(values: number[]): { low: number; high: number; count: number } | null`.

- [ ] Vektörler: `"MSI RTX 3060 Ventus 12GB"→"rtx 3060"`, `"rtx3060ti"→"rtx 3060 ti"`, `"RX 6700 XT"→"rx 6700 xt"`,
  `"Intel Core i5-12400F"→"i5-12400f"`, `"Ryzen 5 5600X"→"ryzen 5 5600x"`, `"GTX 1660 Super"→"gtx 1660 super"`,
  `"Arc A770"→"arc a770"`, `"yok"→null`, `""→null`.
- [ ] Vitest RED → TS uygulama → GREEN.
- [ ] `priceRange([...])`: <3 → null; 25./75. yüzdelik, 250'ye yuvarlama.

### Task 2: Sunucu ön değerleme

**Files:** `server/api/lib/pricing.php`, `server/api/index.php` (GET `valuation`), `scripts/api-trust-test.mjs`.

- [ ] GET `valuation&gpu=&cpu=` → `{ key: {gpu, cpu}, range: {low, high, count} | null, basis: "gpu+cpu" | "gpu" | null }`.
  GPU+CPU eşleşen ≥3 kayıt varsa onu, yoksa yalnız GPU ≥3, yoksa null. Kaynak: `offer` kayıtları, durum
  `kabul-edildi`, `quotedPrice > 0`, `updatedAt` son 365 gün. Rate limit 60/saat/IP.
- [ ] Testler: 2 kayıtla null; 3 kayıtla aralık; reddedilen/eski hariç; 3060 ≠ 3060 Ti.

### Task 3: Satıcı formunda ön değerleme

**Files:** `src/components/offers/offer-form.tsx` (özet adımı), yeni `src/components/offers/pre-valuation.tsx`.

- [ ] GPU/CPU alanından 600 ms gecikmeli istek; aralık varsa "Ön değerleme" kartı, yoksa hiçbir şey ya da "inceleyip
  teklif vereceğiz". server-e2e: 3 kabul edilmiş teklif sonrası formda aralık görünür; demo e2e: görünmez.

### Task 4: Panelde fiyat verisi

**Files:** yeni `src/components/admin/price-data.tsx`; Modify `admin-offer-review.tsx`, `admin-listing-editor.tsx`.

- [ ] Teklif incelemede "Fiyat verisi": aynı anahtarlı geçmiş alışlar (numara, tarih, ödenen), satışlar (fiyat, kaç
  günde satıldı), yayındaki ilanlar; alış ve satış aralıkları. İlan düzenleyicide başlık/özelliklerden anahtar →
  benzer satışlar ve önerilen satış aralığı.

### Task 5: Belgeler, sürüm, paket

- [ ] README, `npm version 0.17.0`, run-final, commit/push, zip.
