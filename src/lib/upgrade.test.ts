import { describe, expect, it } from "vitest";
import { builtInParts, partId } from "./pc-catalog";
import { games, resolveSelection, systemScore, type Selection } from "./pc-wizard";
import { analyzeUpgrade, stockFor, upgradeQuery, upgradeFromParams } from "./upgrade";

const pick = (keys: string[]) => games.filter((game) => keys.includes(game.key));
const id = partId;

const oldPc: Selection = {
  cpu: id("AMD Ryzen 5 3600"),
  board: id("MSI B450 Tomahawk Max"),
  ram: id("Kingston Fury Beast 8GB (1x8GB) DDR4-3200"),
  gpu: id("GeForce GTX 1060 6GB"),
  storage: id("Seagate BarraCuda HDD 1TB"),
  psu: id("Corsair CX550"),
};

const run = (selection: Selection, resolution: "1080p" | "1440p" | "4K" = "1080p") =>
  analyzeUpgrade({ build: resolveSelection(selection, builtInParts), resolution, preset: "yuksek", games: pick(["cs2", "fortnite", "cyberpunk"]), catalog: builtInParts })!;

describe("analyzeUpgrade", () => {
  it("needs a processor and graphics to estimate", () => {
    expect(analyzeUpgrade({ build: resolveSelection({ gpu: id("GeForce GTX 1060 6GB") }, builtInParts), resolution: "1080p", preset: "yuksek", games: pick(["cs2"]), catalog: builtInParts })).toBeNull();
  });

  it("finds the graphics card as the bottleneck of an old card with a decent processor", () => {
    const result = run(oldPc, "1440p");
    expect(result.bottleneck).toBe("gpu");
    expect(result.current.every((row) => row.fps !== null)).toBe(true);
  });

  it("ranks upgrades by estimated gain, the card first, with only same-socket processors", () => {
    const result = run(oldPc, "1440p");
    const [first] = result.upgrades;
    expect(first?.kind).toBe("gpu");
    expect(first!.gain).toBeGreaterThanOrEqual(20);
    const gains = result.upgrades.filter((item) => item.gain !== null).map((item) => item.gain!);
    expect([...gains].sort((a, b) => b - a)).toEqual(gains);
    for (const item of result.upgrades.filter((upgrade) => upgrade.kind === "cpu")) expect(item.parts[0]).toMatchObject({ socket: "AM4" });
  });

  it("says when the power supply must change too", () => {
    const result = run(oldPc, "4K");
    const big = result.upgrades.find((item) => item.kind === "gpu")!;
    expect(big.psuNeeded).toBeGreaterThan(550);
    expect(big.notes.join(" ")).toMatch(/güç kaynağı/i);
  });

  it("warns about the BIOS for a Ryzen 5000 on a B450 board", () => {
    const result = run({ ...oldPc, gpu: id("GeForce RTX 4070") });
    const cpu = result.upgrades.find((item) => item.kind === "cpu" && /Ryzen \d 5\d{3}/.test(item.parts[0]!.name));
    expect(cpu?.notes.join(" ")).toMatch(/BIOS/);
  });

  it("suggests more memory below 16 GB and an SSD instead of a hard disk", () => {
    const result = run(oldPc);
    const ram = result.upgrades.find((item) => item.kind === "ram")!;
    expect(ram.parts[0]).toMatchObject({ slot: "ram", memory: "DDR4" });
    expect((ram.parts[0] as { capacity: number }).capacity).toBeGreaterThanOrEqual(16);
    const ssd = result.upgrades.find((item) => item.kind === "storage")!;
    expect(ssd.gain).toBeNull();
    expect(ssd.parts[0]).toMatchObject({ slot: "storage" });
    expect(result.upgrades.at(-1)?.kind).toBe("storage");
  });

  it("offers a platform change when the processor holds a strong card back", () => {
    const result = run({ ...oldPc, cpu: id("AMD Ryzen 5 1600"), board: id("MSI B450 Tomahawk Max"), gpu: id("GeForce RTX 4080 Super"), psu: id("Corsair RM850e") });
    expect(result.bottleneck).toBe("cpu");
    const platform = result.upgrades.find((item) => item.kind === "platform");
    expect(platform?.parts.map((part) => part.slot)).toEqual(["cpu", "board", "ram"]);
    expect(platform!.gain).toBeGreaterThan(0);
  });

  it("keeps every suggested selection compatible", () => {
    const result = run(oldPc, "1440p");
    for (const item of result.upgrades) expect(item.selection.cpu).toBeTruthy();
  });
});

describe("upgrade address", () => {
  it("round-trips parts, resolution, preset and games", () => {
    const query = upgradeQuery(oldPc, { resolution: "1440p", preset: "ultra", games: ["cs2", "cyberpunk"] });
    const back = upgradeFromParams(new URLSearchParams(query), builtInParts);
    expect(back.selection).toEqual(oldPc);
    expect(back.target).toEqual({ resolution: "1440p", preset: "ultra", games: ["cs2", "cyberpunk"] });
  });

  it("falls back to 1080p, high and four popular games", () => {
    expect(upgradeFromParams(new URLSearchParams("cozunurluk=8K&oyun=yok"), builtInParts).target).toEqual({ resolution: "1080p", preset: "yuksek", games: ["cs2", "valorant", "fortnite", "cyberpunk"] });
  });
});

describe("graphics suggestions", () => {
  it("suggests only cards with current drivers and at least 8 GB, never an older generation", () => {
    for (const resolution of ["1080p", "1440p", "4K"] as const) {
      for (const item of run(oldPc, resolution).upgrades.filter((upgrade) => upgrade.kind === "gpu")) {
        const card = item.parts[0]!;
        expect(card.name).not.toMatch(/GTX (9|10)\d\d|Vega|R9 |RX [45]\d\d\b/);
        expect(card).toMatchObject({ vram: expect.any(Number) });
        expect((card as { vram: number }).vram).toBeGreaterThanOrEqual(8);
      }
    }
  });
});

describe("balance", () => {
  it("never suggests a card the wizard itself would call too strong for the processor, even at 4K", () => {
    for (const resolution of ["1080p", "1440p", "4K"] as const) {
      for (const item of run(oldPc, resolution).upgrades.filter((upgrade) => upgrade.kind === "gpu")) {
        expect(systemScore(resolveSelection(item.selection, builtInParts))?.balance ?? "").not.toMatch(/İşlemci/);
      }
    }
  });
});

describe("stockFor", () => {
  const listings = [
    { id: "a", title: "MSI GeForce RTX 3060 Ventus 2X 12GB", status: "yayinda" as const, category: "ekran-karti" as const },
    { id: "b", title: "Ekran kartı", status: "yayinda" as const, category: "ekran-karti" as const, attributes: { gpuModel: "RTX 3060 12 GB" } },
    { id: "c", title: "Zotac RTX 3060 12GB", status: "satildi" as const, category: "ekran-karti" as const },
    { id: "d", title: "Logitech G102 mouse", status: "yayinda" as const, category: "mouse" as const },
    { id: "e", title: "Ryzen 5 5600 + RTX 3060 12GB oyun sistemi", status: "yayinda" as const, category: "hazir-sistem" as const },
    { id: "f", title: "Ryzen 7 5800H + RTX 3060 dizüstü", status: "yayinda" as const, category: "dizustu" as const },
  ];

  it("finds published part listings that carry the suggested part, never a whole system or laptop", () => {
    const rtx3060 = builtInParts.find((part) => part.id === id("GeForce RTX 3060 12GB"))!;
    expect(stockFor(rtx3060, listings, builtInParts).map((listing) => listing.id)).toEqual(["a", "b"]);
  });

  it("finds nothing for a part no listing carries", () => {
    const rtx4090 = builtInParts.find((part) => part.id === id("GeForce RTX 4090"))!;
    expect(stockFor(rtx4090, listings, builtInParts)).toEqual([]);
  });
});
