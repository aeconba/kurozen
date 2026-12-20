import { describe, expect, it } from "vitest";
import { ditherToBytes } from "./dither";

/** A slow dark ramp, like the glow behind a product: 20 → 30 over 1000 pixels. */
const ramp = Float32Array.from({ length: 1000 }, (_, i) => 20 + (i / 999) * 10);

const longestRun = (bytes: Uint8ClampedArray) => {
  let longest = 1;
  let run = 1;
  for (let i = 1; i < bytes.length; i++) {
    run = bytes[i] === bytes[i - 1] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return longest;
};

describe("ditherToBytes", () => {
  it("breaks a slow gradient's flat bands up, so no visible steps remain", () => {
    expect(longestRun(Uint8ClampedArray.from(ramp, Math.round))).toBeGreaterThan(80);
    expect(longestRun(ditherToBytes(ramp))).toBeLessThan(20);
  });

  it("keeps the average brightness", () => {
    const bytes = ditherToBytes(ramp);
    const mean = bytes.reduce((sum, value) => sum + value, 0) / bytes.length;
    expect(mean).toBeGreaterThan(24.7);
    expect(mean).toBeLessThan(25.3);
  });

  it("gives the same result every time, so a card renders identically", () => {
    expect(ditherToBytes(ramp)).toEqual(ditherToBytes(ramp));
  });

  it("stays within 0–255", () => {
    const bytes = ditherToBytes(Float32Array.from([-3, 0, 255, 260]));
    expect([...bytes].every((value) => value >= 0 && value <= 255)).toBe(true);
  });
});
