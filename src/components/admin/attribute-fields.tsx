"use client";

import { TEXT_ATTRIBUTE_LIMIT, templates, type AttributeDraft, type AttributeField } from "@/lib/attributes";
import { categoryLabel } from "@/lib/labels";
import type { ListingCategory } from "@/lib/types";
import { cn } from "../ui/cn";
import { Field } from "../ui/field";
import { inputClass } from "../ui/styles";

type Props = {
  category: ListingCategory;
  value: AttributeDraft;
  onChange: (next: AttributeDraft) => void;
  errors: Record<string, string>;
};

const Input = ({
  field,
  text,
  error,
  onChange,
}: {
  field: AttributeField;
  text: string;
  error?: string;
  onChange: (text: string) => void;
}) => (
  <Field label={field.label} error={error}>
    {(props) => {
      if (field.type === "select" || field.type === "boolean") {
        const options = field.type === "boolean" ? [{ value: "evet", label: "Evet" }, { value: "hayir", label: "Hayır" }] : (field.options ?? []).map((option) => ({ value: option, label: option }));
        return (
          <select {...props} value={text} onChange={(event) => onChange(event.target.value)} className={inputClass(Boolean(error), "h-11 py-0")}>
            <option value="">Belirtilmedi</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );
      }
      if (field.type === "number") {
        return (
          <div className="relative">
            <input
              {...props}
              inputMode={field.step ? "decimal" : "numeric"}
              value={text}
              onChange={(event) => onChange(event.target.value)}
              className={inputClass(Boolean(error), cn("tabular-nums", field.unit && "pr-14"))}
            />
            {field.unit && (
              <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-subtle">
                {field.unit}
              </span>
            )}
          </div>
        );
      }
      return <input {...props} maxLength={TEXT_ATTRIBUTE_LIMIT} value={text} onChange={(event) => onChange(event.target.value)} className={inputClass(Boolean(error))} />;
    }}
  </Field>
);

/** The chosen category's detail fields in the listing editor. All optional; what is filled shows in filters and on the listing. */
export const AttributeFields = ({ category, value, onChange, errors }: Props) => {
  const fields = templates[category] ?? [];
  return (
    <fieldset aria-labelledby="ilan-ayrintilar" className="flex min-w-0 flex-col gap-4 border-t border-line pt-5">
      <div>
        <legend id="ilan-ayrintilar" className="text-sm font-semibold">
          Ayrıntılar
        </legend>
        <p className="mt-1 text-[13px] text-subtle">
          {categoryLabel[category]} için. Hepsi isteğe bağlı; doldurulanlar ilan sayfasında ve filtrelerde görünür.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {fields.map((field) => (
          <Input
            key={field.key}
            field={field}
            text={value[field.key] ?? ""}
            error={errors[field.key]}
            onChange={(text) => onChange({ ...value, [field.key]: text })}
          />
        ))}
      </div>
    </fieldset>
  );
};
