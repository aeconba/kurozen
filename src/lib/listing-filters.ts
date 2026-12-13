import { fieldsFor, formatAttribute, type AttributeField } from "./attributes";
import type { ListingCategory } from "./types";

/** A filter on one category detail: options (any of them), a range (ends included) or "yes". */
export type AttributeFilter =
  | { kind: "select"; values: string[] }
  | { kind: "number"; min: number | null; max: number | null }
  | { kind: "boolean" };

export type AttributeFilters = Record<string, AttributeFilter>;

const PREFIX = "a.";
const RANGE = /^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/;

/**
 * The detail filters in the address bar: a.<key>=v1,v2 (options), a.<key>=min-max (either end may be empty),
 * a.<key>=1 (yes). Only the chosen categories' fields count; anything else, or a value that does not fit, is
 * ignored, so a hand-edited or outdated link still shows listings.
 */
export const readAttributeFilters = (params: URLSearchParams, categories: ListingCategory[]): AttributeFilters => {
  const filters: AttributeFilters = {};
  for (const field of fieldsFor(categories)) {
    const raw = params.get(`${PREFIX}${field.key}`);
    if (raw === null) continue;
    if (field.type === "select") {
      const values = [...new Set(raw.split(",").map((value) => value.trim()))].filter((value) => field.options?.includes(value));
      if (values.length > 0) filters[field.key] = { kind: "select", values };
    } else if (field.type === "boolean") {
      if (raw === "1") filters[field.key] = { kind: "boolean" };
    } else if (field.type === "number") {
      const match = RANGE.exec(raw.trim());
      if (!match || (match[1] === undefined && match[2] === undefined)) continue;
      const low = match[1] === undefined ? null : Number(match[1]);
      const high = match[2] === undefined ? null : Number(match[2]);
      const swap = low !== null && high !== null && low > high;
      filters[field.key] = { kind: "number", min: swap ? high : low, max: swap ? low : high };
    }
  }
  return filters;
};

/** Replaces every a.* key with the given filters. */
export const writeAttributeFilters = (params: URLSearchParams, filters: AttributeFilters) => {
  for (const key of [...params.keys()]) if (key.startsWith(PREFIX)) params.delete(key);
  for (const [key, filter] of Object.entries(filters)) {
    const value =
      filter.kind === "select" ? filter.values.join(",") : filter.kind === "boolean" ? "1" : `${filter.min ?? ""}-${filter.max ?? ""}`;
    if (value !== "" && value !== "-") params.set(`${PREFIX}${key}`, value);
  }
};

/** The active-filter chip: "RAM: en az 8 GB", "Renk: Siyah, Beyaz", "Dokunmatik ekran". */
export const attributeChipLabel = (field: AttributeField, filter: AttributeFilter): string => {
  if (filter.kind === "boolean") return field.label;
  if (filter.kind === "select") return `${field.label}: ${filter.values.join(", ")}`;
  const { min, max } = filter;
  const text = (value: number) => formatAttribute(field, value);
  if (min !== null && max !== null) return `${field.label}: ${min === max ? text(min) : `${text(min)} – ${text(max)}`}`;
  return `${field.label}: ${min !== null ? `en az ${text(min)}` : `en çok ${text(max ?? 0)}`}`;
};
