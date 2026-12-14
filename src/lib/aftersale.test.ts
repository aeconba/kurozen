import { describe, expect, it } from "vitest";
import { issueOpen, issueStatusLabel, warrantyLeft } from "./aftersale";

describe("warrantyLeft", () => {
  const now = new Date("2026-12-14T10:00:00+03:00");
  it("counts whole days to the end date, inclusive of today", () => {
    expect(warrantyLeft("2027-01-13", now)).toBe(30);
    expect(warrantyLeft("2026-12-14", now)).toBe(0);
  });
  it("is null when there is no warranty or it has ended", () => {
    expect(warrantyLeft(null, now)).toBeNull();
    expect(warrantyLeft("2026-12-13", now)).toBeNull();
  });
});

describe("issue statuses", () => {
  it("labels every status and knows which are closed", () => {
    expect(issueStatusLabel.alindi).toBe("Alındı");
    expect(issueStatusLabel["geri-alim"]).toBe("Geri alım yapılacak");
    expect(issueOpen("onarim")).toBe(true);
    expect(issueOpen("cozuldu")).toBe(false);
    expect(issueOpen("kapsam-disi")).toBe(false);
  });
});
