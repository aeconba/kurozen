import { describe, expect, it } from "vitest";
import { addInternalNote, addSellerReply, changeOfferStatus, createOffer, decidePriceOffer, emptyDb } from "./domain";
import { emptyOfferFields } from "./validation";
import { currentStepNumber, offerProgress } from "./offer-progress";
import type { Db } from "./types";

const fields = { ...emptyOfferFields(), title: "Oyun PC", expectedPrice: "20.000" };
const phone = "5321234567";
const start = () => createOffer(emptyDb(), { id: "o1", ownerPhone: phone, fields, photos: [], now: "2026-12-01T10:00:00.000Z" }).db;
const at = (day: number) => `2026-12-${String(day).padStart(2, "0")}T10:00:00.000Z`;
const states = (db: Db) => offerProgress(db.offers[0]!).map((step) => `${step.key}:${step.state}`);

describe("offer progress", () => {
  it("starts with the offer sent and in review", () => {
    const steps = offerProgress(start().offers[0]!);
    expect(steps.map((step) => step.label)).toEqual(["Gönderildi", "İnceleme", "Fiyat teklifi", "Sonuç"]);
    expect(states(start())).toEqual(["gonderildi:done", "inceleme:current", "teklif:upcoming", "sonuc:upcoming"]);
    expect(currentStepNumber(steps)).toBe(2);
  });

  it("marks the review step as waiting on the seller while information is pending, and back to review after a reply", () => {
    const waiting = changeOfferStatus(start(), "o1", { status: "bilgi-bekleniyor", message: "Seri no?", now: at(2) });
    expect(offerProgress(waiting.offers[0]!)[1]).toMatchObject({ state: "current", tone: "warn", note: "Bilgi bekleniyor" });
    const replied = addSellerReply(waiting, "o1", phone, "X123", [], at(3));
    expect(offerProgress(replied.offers[0]!)[1]).toMatchObject({ state: "current", tone: "neutral" });
  });

  it("puts the seller on the price step and closes it with their decision", () => {
    const quoted = changeOfferStatus(start(), "o1", { status: "teklif-verildi", message: "", quotedPrice: 18000, now: at(2) });
    expect(states(quoted)).toEqual(["gonderildi:done", "inceleme:done", "teklif:current", "sonuc:upcoming"]);
    expect(offerProgress(quoted.offers[0]!)[2]?.note).toBe("Sıra sende");
    expect(currentStepNumber(offerProgress(quoted.offers[0]!))).toBe(3);

    const agreed = decidePriceOffer(quoted, "o1", phone, true, "", at(3));
    expect(states(agreed)).toEqual(["gonderildi:done", "inceleme:done", "teklif:done", "sonuc:done"]);
    expect(offerProgress(agreed.offers[0]!)[3]).toMatchObject({ label: "Anlaşıldı", tone: "ok" });
    expect(currentStepNumber(offerProgress(agreed.offers[0]!))).toBe(4);

    const noted = addInternalNote(agreed, "o1", "Cumartesi buluşulacak", at(4));
    expect(offerProgress(noted.offers[0]!)[3]?.label).toBe("Anlaşıldı");

    const declined = decidePriceOffer(quoted, "o1", phone, false, "", at(3));
    expect(offerProgress(declined.offers[0]!)[3]).toMatchObject({ label: "Reddettin", tone: "neutral" });
  });

  it("skips the price step when we turn the offer down during review, even after an earlier price offer", () => {
    const rejected = changeOfferStatus(start(), "o1", { status: "reddedildi", message: "", now: at(2) });
    expect(states(rejected)).toEqual(["gonderildi:done", "inceleme:done", "teklif:skipped", "sonuc:done"]);
    expect(offerProgress(rejected.offers[0]!)[3]).toMatchObject({ label: "Reddedildi", tone: "danger" });

    let db = changeOfferStatus(start(), "o1", { status: "teklif-verildi", message: "", quotedPrice: 18000, now: at(2) });
    db = changeOfferStatus(db, "o1", { status: "bilgi-bekleniyor", message: "Fatura var mı?", now: at(3) });
    expect(states(db)).toEqual(["gonderildi:done", "inceleme:current", "teklif:upcoming", "sonuc:upcoming"]);
    db = addInternalNote(db, "o1", "not", at(4));
    db = changeOfferStatus(db, "o1", { status: "reddedildi", message: "", now: at(5) });
    expect(offerProgress(db.offers[0]!)[2]?.state).toBe("skipped");
  });

  it("counts an acceptance with our price as the price step, and one without it as skipped", () => {
    const priced = changeOfferStatus(start(), "o1", { status: "kabul-edildi", message: "", quotedPrice: 18000, now: at(2) });
    expect(offerProgress(priced.offers[0]!)[2]?.state).toBe("done");
    expect(offerProgress(priced.offers[0]!)[3]).toMatchObject({ label: "Kabul edildi", tone: "ok" });
    const plain = changeOfferStatus(start(), "o1", { status: "kabul-edildi", message: "", now: at(2) });
    expect(offerProgress(plain.offers[0]!)[2]?.state).toBe("skipped");
  });
});
