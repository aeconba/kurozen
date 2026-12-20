import { describe, expect, it } from "vitest";
import { fallbackPhotoType, hasTransparency } from "./photo-alpha";

const pixels = (...alphas: number[]) => new Uint8ClampedArray(alphas.flatMap((a) => [10, 20, 30, a]));

describe("hasTransparency", () => {
  it("treats a fully opaque image as solid", () => {
    expect(hasTransparency(pixels(255, 255, 255, 255))).toBe(false);
  });

  it("finds a cut-out background", () => {
    expect(hasTransparency(pixels(255, 0, 255, 255))).toBe(true);
  });

  it("ignores near-opaque edge noise from compression", () => {
    expect(hasTransparency(pixels(255, 252, 255, 254))).toBe(false);
  });

  it("needs more than a stray pixel to call a large image transparent", () => {
    const alphas = Array.from({ length: 4096 }, () => 255);
    alphas[17] = 0;
    expect(hasTransparency(pixels(...alphas))).toBe(false);
    for (let i = 0; i < 200; i++) alphas[i] = 0;
    expect(hasTransparency(pixels(...alphas))).toBe(true);
  });
});

describe("fallbackPhotoType", () => {
  it("keeps a cut-out as PNG when WebP cannot be encoded", () => {
    expect(fallbackPhotoType(pixels(255, 0, 255, 255))).toBe("image/png");
  });

  it("uses JPEG for an ordinary photo", () => {
    expect(fallbackPhotoType(pixels(255, 255, 255, 255))).toBe("image/jpeg");
  });
});
