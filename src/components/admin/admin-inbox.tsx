"use client";

import { Search } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "../ui/cn";
import { inputClass } from "../ui/styles";
import { FilterTabs, RelativeTime } from "./admin-ui";

export type InboxFilter = "bekleyen" | "tamamlanan" | "tumu";

/** Filter tabs + search shared by the interest and part-request inboxes. */
export const InboxToolbar = ({
  filter,
  onFilter,
  counts,
  query,
  onQuery,
  placeholder,
}: {
  filter: InboxFilter;
  onFilter: (value: InboxFilter) => void;
  counts: Record<InboxFilter, number>;
  query: string;
  onQuery: (value: string) => void;
  placeholder: string;
}) => {
  const id = useId();
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <FilterTabs
        label="Filtre"
        value={filter}
        onChange={onFilter}
        options={[
          { value: "bekleyen", label: "Bekleyen", count: counts.bekleyen },
          {
            value: "tamamlanan",
            label: "Dönüş yapılan",
            count: counts.tamamlanan,
          },
          { value: "tumu", label: "Tümü", count: counts.tumu },
        ]}
      />
      <div className="relative md:w-72">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
          aria-hidden
        />
        <input
          id={id}
          type="search"
          placeholder={placeholder}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          className={inputClass(false, "h-10 py-0 pl-9")}
        />
      </div>
    </div>
  );
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr"))
    .join("");

/** One customer message: who, when, about what, what they said, how to reach them, and the done toggle. */
export const InboxCard = ({
  name,
  createdAt,
  handled,
  onHandled,
  context,
  message,
  contact,
  extra,
  menu,
}: {
  name: string;
  createdAt: string;
  handled: boolean;
  onHandled: (handled: boolean) => void;
  context: ReactNode;
  message?: string;
  contact: ReactNode;
  extra?: ReactNode;
  menu?: ReactNode;
}) => (
  <article
    className={cn("rounded-xl border bg-canvas transition-colors", handled ? "border-line" : "border-line-strong")}
  >
    <div className="flex gap-4 p-4 sm:p-5">
      <span
        aria-hidden
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold",
          handled ? "bg-raised text-subtle" : "bg-inverse text-inverse-fg",
        )}
      >
        {initials(name) || "?"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="font-semibold">{name}</h2>
          <span className="text-xs text-subtle">
            <RelativeTime iso={createdAt} />
          </span>
        </div>
        <div className="mt-1 text-sm text-muted">{context}</div>
        {message && (
          <p className="mt-3 whitespace-pre-line border-l-2 border-line-strong pl-3 text-sm leading-relaxed">
            {message}
          </p>
        )}
        {extra}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {contact}
          <div className="flex items-center gap-1">
            <label
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-xs font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                handled ? "border-ok/40 bg-ok-soft text-ok" : "border-line text-fg hover:border-line-strong",
              )}
            >
              <input
                type="checkbox"
                checked={handled}
                onChange={(event) => onHandled(event.target.checked)}
                className="size-4 accent-[var(--fg)]"
              />
              Dönüş yapıldı
            </label>
            {menu}
          </div>
        </div>
      </div>
    </div>
  </article>
);
