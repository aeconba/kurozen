import { describe, expect, it } from "vitest";
import type { Purchase } from "./aftersale";
import { diffDb, isPanelPath, purchasesFor } from "./server-db";
import { deleteListing, emptyDb, saveListing, setInterestHandled } from "./domain";
import type { Db } from "./types";

const input = {
  title: "RTX 3070",
  category: "ekran-karti" as const,
  condition: "iyi" as const,
  price: 12000,
  summary: "Temiz",
  description: "",
  specs: [],
  photos: [],
  status: "yayinda" as const,
  featured: false,
};

describe("diffDb", () => {
  const base = (): Db => {
    let db = saveListing(emptyDb(), { id: "a", input, now: "2026-01-01T00:00:00.000Z" }).db;
    db = saveListing(db, { id: "b", input, now: "2026-01-01T00:00:00.000Z" }).db;
    return {
      ...db,
      interests: [
        { id: "i1", listingId: "a", listingTitle: "RTX 3070", name: "Ali", phone: "5321234567", message: "", createdAt: "", handled: false },
      ],
    };
  };

  it("sends only the records that changed", () => {
    const before = base();
    const after = saveListing(before, { id: "a", input: { ...input, price: 11000 }, now: "2026-01-02T00:00:00.000Z" }).db;
    expect(diffDb(before, after)).toEqual([{ kind: "listing", id: "a", op: "put", data: after.listings.find((l) => l.id === "a") }]);
  });

  it("sends new and removed records", () => {
    const before = base();
    const added = saveListing(before, { id: "c", input, now: "2026-01-02T00:00:00.000Z" }).db;
    expect(diffDb(before, added).map((change) => [change.op, change.id])).toEqual([["put", "c"]]);
    expect(diffDb(before, deleteListing(before, "b")).map((change) => [change.op, change.id])).toEqual([["delete", "b"]]);
  });

  it("covers every collection", () => {
    const before = base();
    const changes = diffDb(before, setInterestHandled(before, "i1", true));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: "interest", id: "i1", op: "put" });
  });

  it("finds nothing when nothing changed", () => {
    const before = base();
    expect(diffDb(before, { ...before })).toEqual([]);
  });
});

describe("purchasesFor", () => {
  const purchase = { id: "s-a" } as Purchase;
  it("shows purchases only to the account they were loaded for", () => {
    expect(purchasesFor({ purchases: [purchase], purchasesOf: "ayse@ornek.com" }, "ayse@ornek.com")).toEqual([purchase]);
    expect(purchasesFor({ purchases: [purchase], purchasesOf: "ayse@ornek.com" }, "mehmet@ornek.com")).toEqual([]);
    expect(purchasesFor({ purchases: [purchase], purchasesOf: "ayse@ornek.com" }, null)).toEqual([]);
    expect(purchasesFor({ purchases: [purchase], purchasesOf: null }, null)).toEqual([]);
  });
});

describe("isPanelPath", () => {
  it("uses the panel's data only on panel pages, so a signed-in team member's Hesabım stays their own", () => {
    expect(isPanelPath("/yonetim/")).toBe(true);
    expect(isPanelPath("/yonetim/ilan/")).toBe(true);
    expect(isPanelPath("/yonetim")).toBe(true);
    expect(isPanelPath("/hesabim/")).toBe(false);
    expect(isPanelPath("/ilan/")).toBe(false);
    expect(isPanelPath("/yonetimler/")).toBe(false);
    expect(isPanelPath(null)).toBe(false);
  });
});
