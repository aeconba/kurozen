import { describe, expect, it } from "vitest";
import { builtInCover, coverFor } from "./game-covers";
import { games } from "./pc-wizard";

describe("game covers", () => {
  it("ships a built-in cover for every Steam game", () => {
    expect(builtInCover("cs2")).toBe("/games/cs2.webp");
    expect(builtInCover("warzone")).toBe("/games/warzone.webp");
  });

  it("has no built-in cover for games without official Steam art", () => {
    for (const key of ["valorant", "lol", "fortnite", "minecraft"]) expect(builtInCover(key)).toBeNull();
  });

  it("prefers the panel's upload over the built-in cover", () => {
    expect(coverFor("cs2", { cs2: "photo-1" })).toEqual({ kind: "server", id: "photo-1" });
    expect(coverFor("cs2", {})).toEqual({ kind: "static", src: "/games/cs2.webp" });
    expect(coverFor("valorant", {})).toBeNull();
  });

  it("only names known games", () => {
    const keys = new Set(games.map((game) => game.key));
    for (const key of ["cs2", "apex", "pubg", "r6", "gta5", "rdr2", "cyberpunk", "eldenring", "bg3", "forza5", "fc25", "warzone"]) {
      expect(keys.has(key)).toBe(true);
    }
  });
});
