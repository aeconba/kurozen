"use client";

import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { groupParts, partGroup } from "@/lib/part-groups";
import { slotLabels, type PcPart, type Slot } from "@/lib/pc-catalog";
import { fitsBuild, type Resolved } from "@/lib/pc-wizard";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Checkbox } from "../ui/field";
import { inputClass } from "../ui/styles";
import { partSpecs } from "./wizard-data";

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
  const [series, setSeries] = useState<string | null>(null);
  const [onlyFits, setOnlyFits] = useState(true);

  const ofSlot = useMemo(() => (slot ? parts.filter((part) => part.slot === slot) : []), [parts, slot]);
  const brands = useMemo(() => [...new Set(ofSlot.map((part) => part.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [ofSlot]);
  const words = normal(query).split(" ").filter(Boolean);
  // Series chips follow the brand and fit filters, so a chip never leads to an empty list.
  const narrowed = ofSlot.filter((part) => (!brand || part.brand === brand) && (!onlyFits || fitsBuild(part, build)));
  const seriesList = groupParts(narrowed).map((group) => ({ label: group.label, count: group.parts.length }));
  const activeSeries = series && seriesList.some((item) => item.label === series) ? series : null;
  const shown = narrowed.filter(
    (part) =>
      (!activeSeries || partGroup(part).label === activeSeries) &&
      words.every((word) => normal(`${part.name} ${partSpecs(part).join(" ")} ${partGroup(part).label}`).includes(word)),
  );
  const groups = groupParts(shown);
  const hidden = ofSlot.filter((part) => !fitsBuild(part, build)).length;
  const topPerf = Math.max(1, ...ofSlot.map((part) => (part.slot === "cpu" || part.slot === "gpu" ? part.perf : 0)));

  const close = () => {
    setQuery("");
    setBrand(null);
    setSeries(null);
    onClose();
  };

  const chip = (label: string, active: boolean, onClick: () => void, count?: number) => (
    <button
      key={label}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
        active ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted hover:border-line-strong hover:text-fg",
      )}
    >
      {label}
      {count !== undefined && <span className={cn("tabular-nums", active ? "opacity-70" : "text-subtle")}>{count}</span>}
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
        {seriesList.length > 1 && (
          <div role="group" aria-label="Seri" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
            {chip("Tüm Seriler", activeSeries === null, () => setSeries(null))}
            {seriesList.map((item) => chip(item.label, activeSeries === item.label, () => setSeries(activeSeries === item.label ? null : item.label), item.count))}
          </div>
        )}
        <Checkbox checked={onlyFits} onChange={setOnlyFits}>
          Yalnızca seçtiklerimle uyumlu olanlar{hidden > 0 && onlyFits ? ` (${hidden} parça gizlendi)` : ""}
        </Checkbox>
        <p className="text-xs text-subtle" aria-live="polite">
          {shown.length} model{groups.length > 1 ? `, ${groups.length} seri` : ""}
        </p>
        {groups.length > 0 ? (
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <section key={group.key} aria-label={group.label}>
                <h3 className="sticky -top-5 z-10 -mx-1 flex items-baseline justify-between bg-canvas/95 px-1 py-2 text-xs font-semibold tracking-wide text-muted uppercase backdrop-blur">
                  {group.label}
                  <span className="font-medium tabular-nums normal-case text-subtle">{group.parts.length} model</span>
                </h3>
                <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
                  {group.parts.map((part) => {
                    const selected = part.id === selectedId;
                    const perf = part.slot === "cpu" || part.slot === "gpu" ? part.perf : null;
                    return (
                      <li key={part.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onPick(part);
                            close();
                          }}
                          className={cn("flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-raised", selected && "bg-raised")}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-fg">
                              {part.name}
                              {part.custom && <span className="ml-2 rounded-full border border-line-strong px-1.5 py-0.5 text-[10px] font-medium text-muted">Mağazadan</span>}
                            </span>
                            <span className="mt-0.5 block text-xs text-muted">{partSpecs(part).join(" · ")}</span>
                          </span>
                          {perf !== null && (
                            <span className="hidden w-20 shrink-0 sm:block" title="Tahmini göreceli oyun performansı">
                              <span className="block h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                                <span className="block h-full rounded-full bg-fg" style={{ width: `${Math.round((perf / topPerf) * 100)}%` }} />
                              </span>
                              <span className="sr-only">Tahmini göreceli performans {perf}</span>
                            </span>
                          )}
                          {selected && <Check className="size-4 shrink-0" aria-label="Seçili" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-line px-4 py-8 text-center text-sm text-muted">
            {onlyFits && hidden > 0
              ? "Seçtiğin diğer parçalarla uyumlu model yok; büyük ihtimalle onlar da kendi aralarında uyumsuz. Uyumluluk kontrolüne bak ya da tümünü göster."
              : "Bu filtrelere uyan model yok."}
            {onlyFits && hidden > 0 && (
              <button type="button" onClick={() => setOnlyFits(false)} className="text-sm font-semibold text-fg underline underline-offset-2">
                Tümünü Göster
              </button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
};
