"use client";

import { CircuitBoard, Cpu, Fan, Gpu, HardDrive, MemoryStick, Package, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiGet, serverMode } from "@/lib/api";
import { builtInParts, type PcPart, type Slot } from "@/lib/pc-catalog";
import type { GameRequirements } from "@/lib/game-requirements";
import { mergeCatalog, type ServerPart } from "@/lib/pc-wizard";

export const slotIcons: Record<Slot, LucideIcon> = {
  cpu: Cpu,
  board: CircuitBoard,
  ram: MemoryStick,
  gpu: Gpu,
  storage: HardDrive,
  psu: Zap,
  case: Package,
  cooler: Fan,
};

const sizeText = (gb: number) => (gb >= 1000 ? `${Number((gb / 1000).toFixed(1))} TB` : `${gb} GB`);

/** The short spec line under a part's name. */
export const partSpecs = (part: PcPart): string[] => {
  switch (part.slot) {
    case "cpu":
      return [part.socket, `${part.cores} çekirdek / ${part.threads} iş parçacığı`, `${part.boostGhz.toLocaleString("tr-TR")} GHz`, part.igpu ? "Dahili grafik var" : "Dahili grafik yok"];
    case "gpu":
      return [`${part.vram} GB video belleği`, `${part.power} W`];
    case "board":
      return [part.socket, part.chipset, part.form, part.memory];
    case "ram":
      return [part.memory, `${part.capacity} GB (${part.sticks}x${part.capacity / part.sticks} GB)`, `${part.speed} MHz`];
    case "storage":
      return [part.kind, sizeText(part.capacity)];
    case "psu":
      return [`${part.watt} W`, part.rating, part.modular];
    case "case":
      return [part.form];
    case "cooler":
      return [part.kind, part.sockets.join(", ")];
  }
};

export type WizardCatalog = {
  parts: PcPart[];
  gameImages: Record<string, string>;
  /** The panel's replacements for the built-in requirements, by game. */
  requirements: Record<string, GameRequirements>;
  ready: boolean;
  reload: () => void;
};
type CatalogResponse = { parts: ServerPart[]; games: Record<string, string>; requirements?: Record<string, GameRequirements> };

/** The built-in catalog at once; on the live site the panel's parts and game images join it when they arrive. */
export const useWizardCatalog = (): WizardCatalog => {
  const [server, setServer] = useState<CatalogResponse | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!serverMode) return;
    let alive = true;
    apiGet<CatalogResponse>("wizard/catalog")
      .then((result) => alive && setServer(result))
      .catch(() => alive && setServer({ parts: [], games: {}, requirements: {} }));
    return () => {
      alive = false;
    };
  }, [round]);
  const parts = useMemo(() => (server ? mergeCatalog(builtInParts, server.parts) : builtInParts), [server]);
  return { parts, gameImages: server?.games ?? {}, requirements: server?.requirements ?? {}, ready: !serverMode || server !== null, reload: () => setRound((value) => value + 1) };
};
