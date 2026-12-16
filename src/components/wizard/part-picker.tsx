"use client";

import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { slotLabels, type PcPart, type Slot } from "@/lib/pc-catalog";
import { fitsBuild, type Resolved } from "@/lib/pc-wizard";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Checkbox } from "../ui/field";
import { inputClass } from "../ui/styles";
import { partSpecs } from "./wizard-data";

/** The one extra filter each part type gets next to brand: the value that decides what it fits. */
const facet = (part: PcPart): string | null => {
  switch (part.slot) {
    case "cpu":
    case "board":
      return part.socket;
    case "ram":
      return part.memory;
    case "storage":
      return part.kind;
    case "case":
      return part.form;
    case "cooler":
      return part.kind;
    case "psu":
      return part.rating;
    default:
      return null;
  }
};

const order = (a: PcPart, b: PcPart) => {
  if ((a.slot === "cpu" || a.slot === "gpu") && a.slot === b.slot) return b.perf - a.perf || a.name.localeCompare(b.name, "tr");
  return a.name.localeCompare(b.name, "tr", { numeric: true });
};

const normal = (text: string) => text.toLocaleLowerCase("tr").replace(/[\s-]+/g, " ");

type PickerProps = {
  slot: Slot | null;
  parts: PcPart[];
  build: Resolved;
  selectedId?: string;
  onPick: (part: PcPart) => void;
  onClose: () => void;
};

export const PartPicker = ({ slot, parts, build, selectedId, onPick, onClose }: PickerProps) => {
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState<string | null>(null);
  const [value, setValue] = useState<string | null>(null);
  const [onlyFits, setOnlyFits] = useState(true);

  const ofSlot = useMemo(() => (slot ? parts.filter((part) => part.slot === slot).sort(order) : []), [parts, slot]);
  const brands = useMemo(() => [...new Set(ofSlot.map((part) => part.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [ofSlot]);
  const values = useMemo(() => [...new Set(ofSlot.map(facet).filter((item): item is string => item !== null))], [ofSlot]);
  const words = normal(query).split(" ").filter(Boolean);
  const shown = ofSlot.filter(
    (part) =>
      (!brand || part.brand === brand) &&
      (!value || facet(part) === value) &&
      (!onlyFits || fitsBuild(part, build)) &&
      words.every((word) => normal(`${part.name} ${partSpecs(part).join(" ")}`).includes(word)),
  );
  const hidden = ofSlot.filter((part) => !fitsBuild(part, build)).length;

  const close = () => {
    setQuery("");
    setBrand(null);
    setValue(null);
    onClose();
  };

  const chip = (label: string, active: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors",
        active ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted hover:border-line-strong hover:text-fg",
      )}
    >
      {label}
    </button>
  );

  return (
    <Dialog open={slot !== null} onClose={close} title={slot ? `${slotLabels[slot]} Seç` : ""} size="lg">
      <div className="flex flex-col gap-3">
        <label className="relative block">
          <span className="sr-only">Model ara</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Model ara, örneğin 4060 ya da B650"
            className={inputClass(false, "pl-9")}
          />
        </label>
        {brands.length > 1 && (
          <div role="group" aria-label="Marka" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {chip("Tüm Markalar", brand === null, () => setBrand(null))}
            {brands.map((item) => chip(item, brand === item, () => setBrand(brand === item ? null : item)))}
          </div>
        )}
        {values.length > 1 && (
          <div role="group" aria-label="Tür" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {chip("Tümü", value === null, () => setValue(null))}
            {values.map((item) => chip(item, value === item, () => setValue(value === item ? null : item)))}
          </div>
        )}
        <Checkbox checked={onlyFits} onChange={setOnlyFits}>
          Yalnızca seçtiklerimle uyumlu olanlar{hidden > 0 && onlyFits ? ` (${hidden} parça gizlendi)` : ""}
        </Checkbox>
        <p className="text-xs text-subtle" aria-live="polite">
          {shown.length} model
        </p>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {shown.map((part) => {
            const selected = part.id === selectedId;
            return (
              <li key={part.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(part);
                    close();
                  }}
                  className={cn("flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-raised", selected && "bg-raised")}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-fg">
                      {part.name}
                      {part.custom && <span className="ml-2 rounded-full border border-line-strong px-1.5 py-0.5 text-[10px] font-medium text-muted">Mağazadan</span>}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">{partSpecs(part).join(" · ")}</span>
                  </span>
                  {selected && <Check className="mt-0.5 size-4 shrink-0" aria-label="Seçili" />}
                </button>
              </li>
            );
          })}
          {shown.length === 0 && (
            <li className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted">
              {onlyFits && hidden > 0
                ? "Seçtiğin diğer parçalarla uyumlu model yok; büyük ihtimalle onlar da kendi aralarında uyumsuz. Uyumluluk kontrolüne bak ya da tümünü göster."
                : "Bu filtrelere uyan model yok."}
              {onlyFits && hidden > 0 && (
                <button type="button" onClick={() => setOnlyFits(false)} className="text-sm font-semibold text-fg underline underline-offset-2">
                  Tümünü Göster
                </button>
              )}
            </li>
          )}
        </ul>
      </div>
    </Dialog>
  );
};
