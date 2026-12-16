import { cn } from "./cn";

/** A small single-choice switch (radio group): resolution, preset, kind. */
export const Segmented = <T extends string>({ label, options, value, onChange, text }: { label: string; options: T[]; value: T; onChange: (value: T) => void; text: (value: T) => string }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line p-0.5">
    {options.map((option) => (
      <button
        key={option}
        type="button"
        role="radio"
        aria-checked={value === option}
        onClick={() => onChange(option)}
        className={cn(
          "h-8 rounded-md px-3 text-xs font-semibold transition-colors",
          value === option ? "bg-inverse text-inverse-fg" : "text-muted hover:text-fg",
        )}
      >
        {text(option)}
      </button>
    ))}
  </div>
);
