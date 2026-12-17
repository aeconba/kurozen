import { describe, expect, it } from "vitest";
import { builtInParts } from "./pc-catalog";
import { presets } from "./pc-presets";
import { checkBuild, resolveSelection, systemScore } from "./pc-wizard";

describe("wizard presets", () => {
  it("offers three starting points", () => {
    expect(presets.map((preset) => preset.title)).toEqual(["1080p Oyun", "1440p Oyun", "4K ve Yayın"]);
  });

  for (const preset of presets) {
    it(`${preset.title}: every part is in the catalog and nothing clashes`, () => {
      for (const id of Object.values(preset.selection)) expect(builtInParts.some((part) => part.id === id)).toBe(true);
      const build = resolveSelection(preset.selection, builtInParts);
      expect(Object.keys(preset.selection)).toEqual(expect.arrayContaining(["cpu", "board", "ram", "gpu", "storage", "psu", "case"]));
      const problems = checkBuild(build).filter((check) => check.status !== "ok");
      expect(problems).toEqual([]);
    });
  }

  it("climbs in score from the first to the last", () => {
    const scores = presets.map((preset) => systemScore(resolveSelection(preset.selection, builtInParts))?.score ?? 0);
    expect(scores[0]).toBeLessThan(scores[1] ?? 0);
    expect(scores[1]).toBeLessThan(scores[2] ?? 0);
  });
});
