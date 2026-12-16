import { describe, expect, it } from "vitest";
import { builtInParts, partId } from "./pc-catalog";
import { buildVerdict, checkBuild, estimateFps, fitsBuild, games, mergeCatalog, powerEstimate, resolveSelection, selectionFromParams, selectionToQuery, systemScore, type Selection } from "./pc-wizard";

const id = (name: string) => {
  const found = builtInParts.find((part) => part.name === name);
  if (!found) throw new Error(`catalog has no ${name}`);
  return found.id;
};
const build = (names: Partial<Record<keyof Selection, string>>) =>
  resolveSelection(Object.fromEntries(Object.entries(names).map(([slot, name]) => [slot, id(name as string)])), builtInParts);
const game = (name: string) => {
  const found = games.find((item) => item.name === name);
  if (!found) throw new Error(name);
  return found;
};
const statusOf = (checks: ReturnType<typeof checkBuild>, key: string) => checks.find((check) => check.key === key)?.status;

const base = {
  cpu: "AMD Ryzen 5 5600",
  board: "MSI MAG B550 Tomahawk",
  ram: "Kingston Fury Beast 16GB (2x8GB) DDR4-3200",
  gpu: "GeForce RTX 3060 12GB",
  storage: "Kingston NV2 1TB",
  psu: "Corsair CX650",
  case: "Corsair 4000D Airflow",
};

describe("catalog", () => {
  it("has unique ids and covers every slot", () => {
    const ids = builtInParts.map((part) => part.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const slot of ["cpu", "board", "ram", "gpu", "storage", "psu", "case", "cooler"]) expect(builtInParts.some((part) => part.slot === slot)).toBe(true);
    expect(builtInParts.length).toBeGreaterThan(400);
    expect(partId("Corsair RM850e")).toBe("corsair-rm850e");
  });
});

describe("checkBuild", () => {
  it("passes a matching AM4 build, the box cooler counting as a cooler", () => {
    const checks = checkBuild(build(base));
    expect(checks.filter((check) => check.status === "problem")).toEqual([]);
    expect(statusOf(checks, "cooler")).toBe("ok");
  });
  it("flags a socket mismatch", () => {
    expect(statusOf(checkBuild(build({ ...base, cpu: "AMD Ryzen 5 7600" })), "socket")).toBe("problem");
  });
  it("flags RAM of the wrong generation", () => {
    expect(statusOf(checkBuild(build({ ...base, ram: "Corsair Vengeance 32GB (2x16GB) DDR5-6000" })), "memory")).toBe("problem");
  });
  it("flags no display output for an F chip without a graphics card, not for a G chip", () => {
    const { gpu: _gpu, ...noGpu } = base;
    expect(statusOf(checkBuild(build({ ...noGpu, cpu: "Intel Core i5-12400F", board: "MSI PRO B760M-A WiFi DDR4" })), "display")).toBe("problem");
    expect(statusOf(checkBuild(build({ ...noGpu, cpu: "AMD Ryzen 5 5600G" })), "display")).toBe("ok");
  });
  it("asks for a cooler when the CPU comes without one, and checks the cooler's sockets", () => {
    expect(statusOf(checkBuild(build({ ...base, cpu: "AMD Ryzen 7 5700X" })), "cooler")).toBe("problem");
    const intel = { ...base, cpu: "Intel Core i5-13600K", board: "MSI PRO B760M-A WiFi DDR4" };
    expect(statusOf(checkBuild(build({ ...intel, cooler: "Arctic Freezer 34 eSports DUO" })), "cooler")).toBe("problem");
    expect(statusOf(checkBuild(build({ ...intel, cooler: "Deepcool AK400" })), "cooler")).toBe("ok");
  });
  it("flags a board too big for the case", () => {
    expect(statusOf(checkBuild(build({ ...base, case: "Cooler Master NR200P" })), "form")).toBe("problem");
  });
  it("checks the power supply against the estimate and the card maker's figure", () => {
    expect(statusOf(checkBuild(build({ ...base, gpu: "GeForce RTX 4090", psu: "Corsair CX550" })), "power")).toBe("problem");
    expect(statusOf(checkBuild(build({ ...base, gpu: "GeForce RTX 4060", psu: "Corsair CX550" })), "power")).toBe("ok");
    expect(powerEstimate(build(base))?.draw).toBe(88 + 170 + 60);
  });
  it("notes BIOS updates and refuses unsupported chipset generations", () => {
    expect(statusOf(checkBuild(build({ ...base, board: "MSI B450 Tomahawk Max" })), "bios")).toBe("warn");
    expect(statusOf(checkBuild(build({ ...base, cpu: "Intel Core i5-13600K", board: "ASRock B660M Pro RS" })), "bios")).toBe("warn");
    expect(statusOf(checkBuild(build({ ...base, cpu: "Intel Core i5-11400F", board: "Gigabyte B460M DS3H" })), "bios")).toBe("problem");
  });
  it("says what is missing to boot", () => {
    const checks = checkBuild(build({ cpu: "AMD Ryzen 5 5600" }));
    expect(statusOf(checks, "missing")).toBe("problem");
  });
});

describe("estimateFps", () => {
  it("is the lower of the card's and the processor's limit", () => {
    const result = estimateFps(game("Counter-Strike 2"), build(base), "1080p", "yuksek");
    expect(result?.fps).toBe(220);
    expect(result?.limit).toBe("gpu");
  });
  it("keeps a frame cap", () => {
    expect(estimateFps(game("Elden Ring"), build({ ...base, gpu: "GeForce RTX 4090" }), "1080p", "yuksek")).toMatchObject({ fps: 60, limit: "cap" });
  });
  it("drops at higher resolution and notes too little video memory", () => {
    const fhd = estimateFps(game("Cyberpunk 2077"), build({ ...base, gpu: "GeForce GTX 1650" }), "1080p", "yuksek");
    const uhd = estimateFps(game("Cyberpunk 2077"), build({ ...base, gpu: "GeForce GTX 1650" }), "4K", "yuksek");
    expect(uhd!.fps).toBeLessThan(fhd!.fps);
    expect(fhd!.notes.join(" ")).toMatch(/video belleği/i);
  });
  it("uses the built-in graphics without a card, and gives nothing without either", () => {
    const { gpu: _gpu, ...noGpu } = base;
    expect(estimateFps(game("Valorant"), build({ ...noGpu, cpu: "AMD Ryzen 7 8700G", board: "MSI PRO B650M-A WiFi" }), "1080p", "orta")?.fps).toBeGreaterThan(0);
    expect(estimateFps(game("Valorant"), build({ ...noGpu, cpu: "AMD Ryzen 5 5600" }), "1080p", "orta")).toBeNull();
  });
});

describe("systemScore", () => {
  it("is 0–100 and ranks a top build above a mid one", () => {
    const mid = systemScore(build(base));
    const top = systemScore(build({ ...base, cpu: "AMD Ryzen 7 9800X3D", board: "MSI MAG B650 Tomahawk WiFi", gpu: "GeForce RTX 4090", ram: "G.Skill Trident Z5 RGB 32GB (2x16GB) DDR5-6000" }));
    expect(mid!.score).toBeGreaterThan(0);
    expect(top!.score).toBeLessThanOrEqual(100);
    expect(top!.score).toBeGreaterThan(mid!.score);
    expect(systemScore(build({ gpu: "GeForce RTX 3060 12GB" }))).toBeNull();
  });
});

describe("selection in the address", () => {
  it("round-trips and drops unknown ids", () => {
    const selection = { cpu: id("AMD Ryzen 5 5600"), gpu: id("GeForce RTX 3060 12GB") };
    const query = selectionToQuery(selection);
    expect(selectionFromParams(new URLSearchParams(query), builtInParts)).toEqual(selection);
    expect(selectionFromParams(new URLSearchParams("cpu=yok-boyle-bir-sey&gpu=amd-ryzen-5-5600"), builtInParts)).toEqual({});
  });
});

describe("mergeCatalog", () => {
  it("gives a panel card its equivalent's index, and none when the equivalent is gone", () => {
    const merged = mergeCatalog(builtInParts, [
      { id: "pp-1", slot: "gpu", name: "Sapphire Pulse RX 7700 XT", brand: "Sapphire", vram: 12, power: 245, equivalent: "radeon-rx-7700-xt", custom: true },
      { id: "pp-2", slot: "gpu", name: "Eski Kart", brand: "", vram: 4, power: 75, equivalent: "silinmis-model", custom: true },
    ]);
    const known = resolveSelection({ cpu: "amd-ryzen-5-5600", gpu: "pp-1" }, merged);
    expect(known.gpu?.perf).toBe(180);
    expect(estimateFps(games[0]!, known, "1080p", "yuksek")?.fps).toBeGreaterThan(0);
    const orphan = resolveSelection({ cpu: "amd-ryzen-5-5600", gpu: "pp-2" }, merged);
    expect(orphan.gpu?.perf).toBe(0);
    expect(estimateFps(games[0]!, orphan, "1080p", "yuksek")).toBeNull();
    expect(merged.length).toBe(builtInParts.length + 2);
  });
});

describe("fitsBuild", () => {
  it("keeps only parts that work with what is already chosen", () => {
    const chosen = build({ cpu: "AMD Ryzen 5 7600" });
    const part = (name: string) => builtInParts.find((item) => item.name === name)!;
    expect(fitsBuild(part("MSI PRO B650M-A WiFi"), chosen)).toBe(true);
    expect(fitsBuild(part("MSI MAG B550 Tomahawk"), chosen)).toBe(false);
    expect(fitsBuild(part("Corsair Vengeance LPX 16GB (2x8GB) DDR4-3200"), chosen)).toBe(false);
    expect(fitsBuild(part("Arctic Freezer 34 eSports DUO"), chosen)).toBe(true);
    expect(fitsBuild(part("Cooler Master NR200P"), build({ board: "MSI MAG B550 Tomahawk" }))).toBe(false);
    expect(fitsBuild(part("GeForce RTX 4090"), chosen)).toBe(true);
  });
});

describe("buildVerdict", () => {
  it("counts incompatibilities apart from missing parts", () => {
    expect(buildVerdict(checkBuild(build({ cpu: "AMD Ryzen 5 5600" })))).toMatchObject({ tone: "warn", text: "Eksik parça var" });
    expect(buildVerdict(checkBuild(build({ cpu: "AMD Ryzen 5 5600", board: "MSI PRO B650M-A WiFi" })))).toMatchObject({ tone: "problem", text: "1 uyumsuzluk var" });
    expect(buildVerdict(checkBuild(build(base)))).toMatchObject({ tone: "ok", text: "Uyumsuzluk yok" });
    expect(buildVerdict(checkBuild(build({ ...base, board: "MSI B450 Tomahawk Max" })))).toMatchObject({ tone: "warn", text: "1 uyarı var" });
  });
});
