import data from "../../server/api/lib/attributes.json";
import type { Listing, ListingCategory } from "./types";

/**
 * Category templates: the detailed fields a listing of each category may carry (storage, battery health, socket…).
 * The single source is server/api/lib/attributes.json, so the PHP API checks listings against the same list.
 * Every field is optional; older listings have none.
 */
export type AttributeValue = string | number | boolean;
export type Attributes = Record<string, AttributeValue>;
export type AttributeType = "select" | "number" | "boolean" | "text";

export type AttributeField = {
  key: string;
  label: string;
  type: AttributeType;
  options?: string[];
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  chips?: number[];
  chipMode?: "exact" | "atLeast";
};

type RawField = Omit<AttributeField, "key">;
const source = data as { fields: Record<string, RawField>; categories: Record<string, string[]> };

export const TEXT_ATTRIBUTE_LIMIT = 80;

export const templates = Object.fromEntries(
  Object.entries(source.categories).map(([category, keys]) => [category, keys.map((key) => ({ key, ...source.fields[key] }))]),
) as Record<ListingCategory, AttributeField[]>;

/** One category's fields in its own order; for several, only the fields every one of them has. */
export const fieldsFor = (categories: ListingCategory[]): AttributeField[] => {
  const [first, ...rest] = categories;
  if (first === undefined) return [];
  return (templates[first] ?? []).filter((field) => rest.every((category) => templates[category]?.some((item) => item.key === field.key)));
};

const fieldOf = (category: ListingCategory, key: string) => templates[category]?.find((field) => field.key === key);

/** The template's fields only, without empty values; numbers typed as text become numbers. Runs before saving. */
export const cleanAttributes = (category: ListingCategory, attrs: unknown): Attributes => {
  if (typeof attrs !== "object" || attrs === null) return {};
  const raw = attrs as Record<string, unknown>;
  const clean: Attributes = {};
  for (const field of templates[category] ?? []) {
    const value = raw[field.key];
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      const text = value.trim();
      if (text === "") continue;
      if (field.type === "number") {
        const number = Number(text.replace(",", "."));
        clean[field.key] = Number.isFinite(number) ? number : text;
      } else {
        clean[field.key] = field.type === "text" ? text.slice(0, TEXT_ATTRIBUTE_LIMIT) : text;
      }
    } else if (typeof value === "number" || typeof value === "boolean") {
      clean[field.key] = value;
    }
  }
  return clean;
};

const fitsStep = (field: AttributeField, value: number) => {
  const step = field.step ?? 1;
  return Math.abs(value / step - Math.round(value / step)) < 1e-9;
};

/** What is wrong with each value, keyed by field. */
export const attributeErrors = (category: ListingCategory, attrs: Attributes): Record<string, string> => {
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(attrs)) {
    const field = fieldOf(category, key);
    if (!field) {
      errors[key] = "Bu kategoride böyle bir bilgi yok.";
    } else if (field.type === "select") {
      if (typeof value !== "string" || !field.options?.includes(value)) errors[key] = "Listeden bir seçenek seç.";
    } else if (field.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) errors[key] = "Bir sayı yaz.";
      else if (value < (field.min ?? 0) || value > (field.max ?? Infinity)) errors[key] = `${field.min} ile ${field.max} arasında bir değer yaz.`;
      else if (!fitsStep(field, value)) errors[key] = field.step ? "En fazla bir ondalık basamak yaz." : "Tam sayı yaz.";
    } else if (field.type === "boolean") {
      if (typeof value !== "boolean") errors[key] = "Evet ya da hayır seç.";
    } else if (typeof value !== "string" || value.length > TEXT_ATTRIBUTE_LIMIT) {
      errors[key] = `En fazla ${TEXT_ATTRIBUTE_LIMIT} karakter yaz.`;
    }
  }
  return errors;
};

const numberText = (value: number) => value.toLocaleString("tr-TR", { maximumFractionDigits: 1 });

/** "16 GB", "%90", "15,6 inç", "Evet". */
export const formatAttribute = (field: AttributeField, value: AttributeValue): string => {
  if (typeof value === "boolean") return value ? "Evet" : "Hayır";
  if (typeof value === "number") {
    if (field.unit === "%") return `%${numberText(value)}`;
    return field.unit ? `${numberText(value)} ${field.unit}` : numberText(value);
  }
  return value;
};

/** Text and option values, so a search for "Ryzen 7" or "NVMe" finds the listing. */
export const attributeSearchText = (listing: Listing): string =>
  (templates[listing.category] ?? [])
    .filter((field) => field.type === "text" || field.type === "select")
    .map((field) => listing.attributes?.[field.key])
    .filter((value): value is string => typeof value === "string")
    .join(" ");

/** Form text for the editor: numbers as Turkish decimals, yes/no as "evet" / "hayir". */
export type AttributeDraft = Record<string, string>;

export const toAttributeDraft = (attrs: Attributes | undefined): AttributeDraft =>
  Object.fromEntries(
    Object.entries(attrs ?? {}).map(([key, value]) => [
      key,
      typeof value === "boolean" ? (value ? "evet" : "hayir") : typeof value === "number" ? numberText(value) : value,
    ]),
  );

/** The form back to values: the category's fields only, blanks left out; a mistyped number stays text for attributeErrors. */
export const fromAttributeDraft = (category: ListingCategory, draft: AttributeDraft): Attributes => {
  const raw: Record<string, unknown> = {};
  for (const field of templates[category] ?? []) {
    const text = draft[field.key];
    if (text === undefined) continue;
    raw[field.key] = field.type === "boolean" ? (text === "evet" ? true : text === "hayir" ? false : undefined) : text;
  }
  return cleanAttributes(category, raw);
};
