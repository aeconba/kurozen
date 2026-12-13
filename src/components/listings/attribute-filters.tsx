"use client";

import { useEffect, useId, useState } from "react";
import { formatAttribute, type AttributeField } from "@/lib/attributes";
import type { AttributeFacet } from "@/lib/domain";
import type { AttributeFilter, AttributeFilters as Filters } from "@/lib/listing-filters";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { inputClass } from "../ui/styles";
import { Check, Section } from "./filter-parts";

type Props = {
  /** The chosen categories' common fields; empty when no category is chosen. */
  fields: AttributeField[];
  noCategory: boolean;
  facets: Record<string, AttributeFacet> | null;
  value: Filters;
  onChange: (next: Filters) => void;
};

const withFilter = (value: Filters, key: string, filter: AttributeFilter | null): Filters => {
  const { [key]: _old, ...rest } = value;
  return filter ? { ...rest, [key]: filter } : rest;
};

const parseNumber = (text: string): number | null => {
  const cleaned = text.trim().replace("%", "").replace(",", ".");
  if (cleaned === "") return null;
  const number = Number(cleaned);
  return Number.isFinite(number) && number >= 0 ? number : null;
};

const shown = (value: number | null) => (value === null ? "" : value.toLocaleString("tr-TR", { maximumFractionDigits: 1 }));

const SelectFilter = ({
  field,
  facet,
  picked,
  onChange,
}: {
  field: AttributeField;
  facet: AttributeFacet | undefined;
  picked: string[];
  onChange: (next: string[]) => void;
}) => (
  <div className="flex flex-col">
    {(field.options ?? []).map((option) => (
      <Check
        key={option}
        checked={picked.includes(option)}
        count={facet ? (facet.options?.[option] ?? 0) : undefined}
        onChange={(checked) => onChange(checked ? [...picked, option] : picked.filter((item) => item !== option))}
      >
        <span className="truncate">{option}</span>
      </Check>
    ))}
  </div>
);

const NumberFilter = ({
  field,
  facet,
  filter,
  onChange,
}: {
  field: AttributeField;
  facet: AttributeFacet | undefined;
  filter: { min: number | null; max: number | null } | null;
  onChange: (min: number | null, max: number | null) => void;
}) => {
  const ids = { min: useId(), max: useId() };
  const min = filter?.min ?? null;
  const max = filter?.max ?? null;
  const [draft, setDraft] = useState({ min: shown(min), max: shown(max) });
  // Follow outside changes (a chip, "clear all").
  useEffect(() => setDraft({ min: shown(min), max: shown(max) }), [min, max]);
  const apply = () => {
    let low = parseNumber(draft.min);
    let high = parseNumber(draft.max);
    if (low !== null && high !== null && low > high) [low, high] = [high, low];
    if (low !== min || high !== max) onChange(low, high);
  };
  const range = facet?.range ?? null;
  const unit = field.unit === "%" ? "%" : field.unit;
  const chipOn = (chip: number) => (field.chipMode === "atLeast" ? min === chip && max === null : min === chip && max === chip);
  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        {(["min", "max"] as const).map((key) => (
          <div key={key} className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={ids[key]} className="text-xs text-subtle">
              {key === "min" ? "En az" : "En çok"}
              <span className="sr-only"> {field.label.toLocaleLowerCase("tr")}</span>
              {unit && <span aria-hidden> ({unit})</span>}
            </label>
            <input
              id={ids[key]}
              inputMode={field.step ? "decimal" : "numeric"}
              enterKeyHint="done"
              value={draft[key]}
              placeholder={range ? shown(key === "min" ? range.min : range.max) : ""}
              onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
              onBlur={apply}
              className={inputClass(false, "py-2 text-sm tabular-nums")}
            />
          </div>
        ))}
        <Button type="submit" variant="secondary" size="sm" className="h-[42px] sm:h-[38px]">
          Uygula
        </Button>
      </form>
      {field.chips && field.chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {field.chips.map((chip) => {
            const on = chipOn(chip);
            const label = formatAttribute(field, chip) + (field.chipMode === "atLeast" ? "+" : "");
            return (
              <button
                key={chip}
                type="button"
                aria-pressed={on}
                onClick={() => (on ? onChange(null, null) : onChange(chip, field.chipMode === "atLeast" ? null : chip))}
                className={cn(
                  "inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium tabular-nums transition-colors sm:h-8",
                  on ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** The category's own details in the filter panel: options with counts, ranges with quick chips, yes/no switches. */
export const AttributeFilters = ({ fields, noCategory, facets, value, onChange }: Props) => {
  if (noCategory) {
    return (
      <Section title="Ayrıntılar">
        <p className="text-sm text-subtle">Ayrıntılı filtreler için önce kategori seç.</p>
      </Section>
    );
  }
  const filterable = fields.filter((field) => field.type !== "text");
  if (filterable.length === 0) {
    return (
      <Section title="Ayrıntılar">
        <p className="text-sm text-subtle">Bu seçimde ortak ayrıntı yok.</p>
      </Section>
    );
  }
  const switches = filterable.filter((field) => field.type === "boolean");
  return (
    <>
      {filterable
        .filter((field) => field.type !== "boolean")
        .map((field) => {
          const filter = value[field.key];
          const facet = facets?.[field.key];
          return (
            <Section key={field.key} title={field.label}>
              {field.type === "select" ? (
                <SelectFilter
                  field={field}
                  facet={facet}
                  picked={filter?.kind === "select" ? filter.values : []}
                  onChange={(values) => onChange(withFilter(value, field.key, values.length > 0 ? { kind: "select", values } : null))}
                />
              ) : (
                <NumberFilter
                  field={field}
                  facet={facet}
                  filter={filter?.kind === "number" ? filter : null}
                  onChange={(min, max) =>
                    onChange(withFilter(value, field.key, min === null && max === null ? null : { kind: "number", min, max }))
                  }
                />
              )}
            </Section>
          );
        })}
      {switches.length > 0 && (
        <Section title="Diğer ayrıntılar">
          <div className="flex flex-col">
            {switches.map((field) => (
              <Check
                key={field.key}
                checked={value[field.key]?.kind === "boolean"}
                count={facets ? (facets[field.key]?.yes ?? 0) : undefined}
                onChange={(checked) => onChange(withFilter(value, field.key, checked ? { kind: "boolean" } : null))}
              >
                <span className="truncate">{field.label}</span>
              </Check>
            ))}
          </div>
        </Section>
      )}
    </>
  );
};
