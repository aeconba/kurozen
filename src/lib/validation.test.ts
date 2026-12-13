import { describe, expect, it } from "vitest";
import {
  normalizeContactPhone,
  validatePartRequest,
  emptyOfferFields,
  formatTrPhone,
  formatPhoneIntl,
  normalizePhone,
  phoneHref,
  maskPhone,
  normalizeTrPhone,
  parsePrice,
  validateListingDraft,
  validateOfferFields,
  validatePhotoFile,
} from "./validation";

describe("normalizeTrPhone", () => {
  it.each([
    ["0532 123 45 67", "5321234567"],
    ["+90 532 123 45 67", "5321234567"],
    ["90(532)1234567", "5321234567"],
    ["532-123-45-67", "5321234567"],
  ])("accepts %s", (input, expected) => {
    expect(normalizeTrPhone(input)).toBe(expected);
  });

  it.each(["", "12345", "0212 123 45 67", "05321234567 8", "abc"])("rejects %s", (input) => {
    expect(normalizeTrPhone(input)).toBeNull();
  });
});

describe("phone formatting", () => {
  it("formats a normalized number for display", () => {
    expect(formatTrPhone("5321234567")).toBe("0532 123 45 67");
  });
  it("masks the middle digits", () => {
    expect(maskPhone("5321234567")).toBe("0532 *** ** 67");
  });
});

describe("parsePrice", () => {
  it.each([
    ["12.500", 12500],
    ["12 500", 12500],
    ["8500", 8500],
    ["8.500 ₺", 8500],
  ])("reads %s", (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });
  it.each(["", "abc", "0", "-5", "12,5"])("rejects %s", (input) => {
    expect(parsePrice(input)).toBeNull();
  });
});

describe("validateOfferFields", () => {
  const complete = {
    ...emptyOfferFields(),
    title: "Oyun sistemi",
    cpu: "Ryzen 5 5600",
    gpu: "RTX 3060 12 GB",
    ram: "16 GB DDR4",
    storage: "1 TB NVMe",
    usage: "İki yıl günlük kullanım",
    expectedPrice: "25.000",
  };

  it("passes a complete form", () => {
    expect(validateOfferFields(complete, 2)).toEqual({});
  });

  it("requires the core components, price and at least one photo", () => {
    const errors = validateOfferFields(emptyOfferFields(), 0);
    expect(Object.keys(errors).sort()).toEqual(
      ["cpu", "expectedPrice", "gpu", "photos", "ram", "storage", "title", "usage"].sort(),
    );
  });

  it("rejects an unreadable price", () => {
    expect(validateOfferFields({ ...complete, expectedPrice: "çok" }, 1).expectedPrice).toBeDefined();
  });
});

describe("validatePhotoFile", () => {
  it("accepts jpeg under the size limit", () => {
    expect(validatePhotoFile({ type: "image/jpeg", size: 2_000_000, name: "a.jpg" })).toBeNull();
  });
  it("rejects other types", () => {
    expect(validatePhotoFile({ type: "application/pdf", size: 1000, name: "a.pdf" })).toMatch(/JPG/);
  });
  it("rejects files over 10 MB", () => {
    expect(validatePhotoFile({ type: "image/png", size: 11 * 1024 * 1024, name: "b.png" })).toMatch(/10 MB/);
  });
});

describe("validateListingDraft", () => {
  it("requires title, summary and a positive price", () => {
    const errors = validateListingDraft({ title: "", summary: "", price: "", photoCount: 0, status: "taslak" });
    expect(Object.keys(errors).sort()).toEqual(["price", "summary", "title"]);
  });
  it("requires a photo before publishing", () => {
    const errors = validateListingDraft({ title: "GPU", summary: "Temiz", price: "100", photoCount: 0, status: "yayinda" });
    expect(errors.photos).toBeDefined();
  });
});

describe("validatePartRequest", () => {
  const ok = { part: "RTX 3060", maxBudget: "", name: "Ali", phone: "0532 111 22 33", consent: true };
  it("accepts a complete request with an empty budget", () => {
    expect(validatePartRequest(ok)).toEqual({});
  });
  it("flags each missing or invalid field", () => {
    expect(Object.keys(validatePartRequest({ part: "x", maxBudget: "çok", name: "", phone: "123", consent: false })).sort()).toEqual(
      ["consent", "maxBudget", "name", "part", "phone"],
    );
  });
});

describe("international phone numbers", () => {
  it("keeps Turkish numbers in the 10-digit form", () => {
    expect(normalizePhone("0532 123 45 67", "90")).toBe("5321234567");
    expect(normalizePhone("0532 123 45 67")).toBe("5321234567");
  });

  it("stores other countries with their dial code", () => {
    expect(normalizePhone("01512 3456789", "49")).toBe("+4915123456789");
    expect(normalizePhone("+49 1512 3456789", "49")).toBe("+4915123456789");
    expect(normalizePhone("+31 612345678", "49")).toBeNull();
    expect(normalizePhone("123", "49")).toBeNull();
  });

  it("formats, masks and links both forms", () => {
    expect(formatTrPhone("+4915123456789")).toBe("+49 151 234 567 89");
    expect(maskPhone("+4915123456789")).toBe("+49 *** 89");
    expect(maskPhone("5321234567")).toBe("0532 *** ** 67");
    expect(formatPhoneIntl("5321234567")).toBe("+90 532 123 45 67");
    expect(phoneHref("5321234567")).toBe("tel:+905321234567");
    expect(phoneHref("+4915123456789")).toBe("tel:+4915123456789");
  });
});

describe("normalizeContactPhone", () => {
  it("accepts Turkish mobiles in any common spelling", () => {
    expect(normalizeContactPhone("0532 123 45 67")).toBe("5321234567");
    expect(normalizeContactPhone("+90 532 123 45 67")).toBe("5321234567");
  });
  it("keeps an international account number", () => {
    expect(normalizeContactPhone("+44 7911 123456")).toBe("+447911123456");
  });
  it("rejects anything else", () => {
    expect(normalizeContactPhone("12345")).toBeNull();
    expect(normalizeContactPhone("+12")).toBeNull();
    expect(normalizeContactPhone("abc")).toBeNull();
  });
});
