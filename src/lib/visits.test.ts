import { describe, expect, it } from "vitest";
import { formatVisit, visitDays, type MeetingSettings } from "./visits";

const meeting = (days: number[]): MeetingSettings => ({ days, slots: ["aksam"], place: "" });

describe("visit days", () => {
  it("offers the allowed weekdays among the next 7 days, from tomorrow", () => {
    expect(visitDays(meeting([6, 7]), new Date("2026-12-13T10:00:00Z"))).toEqual(["2026-12-19", "2026-12-20"]);
    expect(visitDays(meeting([1]), new Date("2026-12-13T10:00:00Z"))).toEqual(["2026-12-14"]);
  });

  it("counts days in Istanbul, not UTC", () => {
    // 21:30 UTC on Sunday is already 00:30 on Monday 14 December in Istanbul.
    expect(visitDays(meeting([1]), new Date("2026-12-13T21:30:00Z"))).toEqual(["2026-12-21"]);
  });

  it("formats a visit time in Turkish", () => {
    expect(formatVisit({ date: "2026-12-19", slot: "aksam" })).toBe("19 Aralık Cumartesi · Akşam");
  });
});
