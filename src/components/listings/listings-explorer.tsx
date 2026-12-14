"use client";

import { ChevronDown, LayoutGrid, PackageSearch, Rows3, Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { fieldsFor } from "@/lib/attributes";
import { useDb } from "@/lib/client-store";
import {
  attributeChipLabel,
  readAttributeFilters,
  writeAttributeFilters,
  type AttributeFilters as AttributeFilterMap,
} from "@/lib/listing-filters";
import {
  brandKey,
  isPublic,
  listingExtras,
  listingFacets,
  queryListings,
  type ListingExtra,
  type ListingFacets,
  type ListingQuery,
  type ListingSort,
} from "@/lib/domain";
import { categories, categoryGroups, categoryLabel, conditionLabel, conditions, formatPrice } from "@/lib/labels";
import type { CategoryGroup, ListingCategory, ListingCondition } from "@/lib/types";
import { usePhone } from "@/lib/use-media";
import { parsePrice } from "@/lib/validation";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { EmptyState } from "../ui/states";
import { BuildPromo } from "../builds/build-promo";
import { inputClass } from "../ui/styles";
import { CategoryIcon, GroupIcon } from "./category-tiles";
import { ListingCard, ListingCardSkeleton } from "./listing-card";
import { AttributeFilters } from "./attribute-filters";
import { Check, Section } from "./filter-parts";

/* --------------------------------- URL state -------------------------------- */

const sortLabels: Record<ListingSort, string> = {
  yeni: "En yeni",
  eski: "En eski",
  "fiyat-artan": "Fiyat: düşükten yükseğe",
  "fiyat-azalan": "Fiyat: yüksekten düşüğe",
};

const extraLabel: Record<ListingExtra, string> = { raporlu: "Kontrol raporu var", kutulu: "Kutusu var", faturali: "Faturası var", garantili: "Üretici garantisi devam ediyor" };
const extraChip: Record<ListingExtra, string> = { raporlu: "Kontrol raporlu", kutulu: "Kutulu", faturali: "Faturalı", garantili: "Üretici garantili" };

const list = (value: string | null) => (value ? value.split(",").map((item) => item.trim()).filter(Boolean) : []);
const only = <T extends string>(values: string[], allowed: readonly T[]) =>
  [...new Set(values)].filter((value): value is T => (allowed as readonly string[]).includes(value));

const readQuery = (params: URLSearchParams): ListingQuery => {
  const group = categoryGroups.find((item) => item.id === params.get("grup"));
  const picked = only(list(params.get("kategori")), categories);
  const sort = params.get("sirala");
  const chosen = picked.length > 0 ? picked : (group?.categories ?? []);
  return {
    q: params.get("q") ?? "",
    categories: chosen,
    conditions: only(list(params.get("durum")), conditions),
    brands: [...new Set(list(params.get("marka")).map(brandKey).filter(Boolean))].slice(0, 20),
    extras: only(list(params.get("ozellik")), listingExtras),
    minPrice: parsePrice(params.get("min") ?? ""),
    maxPrice: parsePrice(params.get("max") ?? ""),
    availableOnly: params.get("stok") === "hemen",
    includeSold: params.get("satilanlar") === "1",
    sort: sort && sort in sortLabels ? (sort as ListingSort) : "yeni",
    attributes: readAttributeFilters(params, chosen),
  };
};

/** The group whose categories are exactly the chosen ones, if any. */
const wholeGroup = (picked: ListingCategory[]) =>
  categoryGroups.find(
    (group) => group.categories.length === picked.length && group.categories.every((category) => picked.includes(category)),
  );

const activeCount = (query: ListingQuery) =>
  (query.categories.length > 0 ? 1 : 0) +
  query.conditions.length +
  query.brands.length +
  query.extras.length +
  (query.minPrice || query.maxPrice ? 1 : 0) +
  (query.availableOnly ? 1 : 0) +
  (query.includeSold ? 1 : 0) +
  Object.keys(query.attributes).length;

const VIEW_KEY = "kurozen:ilan-gorunum";
type View = "kompakt" | "genis";

/* ------------------------------- Filter pieces ------------------------------ */

const CategoryTree = ({
  picked,
  counts,
  onChange,
}: {
  picked: ListingCategory[];
  counts: ListingFacets["categories"] | null;
  onChange: (next: ListingCategory[]) => void;
}) => {
  const [open, setOpen] = useState<Set<CategoryGroup>>(
    () => new Set(categoryGroups.filter((group) => group.categories.some((category) => picked.includes(category))).map((group) => group.id)),
  );
  // Groups chosen from outside (quick chips, links) open up; nothing closes by itself.
  const pickedKey = picked.join(",");
  useEffect(() => {
    const withPicks = categoryGroups.filter((group) => group.categories.some((category) => pickedKey.split(",").includes(category)));
    if (withPicks.length === 0) return;
    setOpen((current) => (withPicks.every((group) => current.has(group.id)) ? current : new Set([...current, ...withPicks.map((group) => group.id)])));
  }, [pickedKey]);
  const toggleOpen = (id: CategoryGroup) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <ul className="flex flex-col">
      {categoryGroups.map((group) => {
        const chosen = group.categories.filter((category) => picked.includes(category));
        const total = counts ? group.categories.reduce((sum, category) => sum + (counts[category] ?? 0), 0) : undefined;
        const single = group.categories.length === 1;
        const expanded = open.has(group.id) && !single;
        const listId = `kategori-${group.id}`;
        return (
          <li key={group.id}>
            <div className="flex items-center gap-1">
              <Check
                className="flex-1 font-medium"
                checked={chosen.length === group.categories.length}
                indeterminate={chosen.length > 0 && chosen.length < group.categories.length}
                count={total}
                onChange={(checked) =>
                  onChange(
                    checked
                      ? [...new Set([...picked, ...group.categories])]
                      : picked.filter((category) => !group.categories.includes(category)),
                  )
                }
              >
                <GroupIcon group={group.id} className="size-4 shrink-0 text-muted" />
                <span className="truncate">{group.label}</span>
              </Check>
              {!single && (
                <button
                  type="button"
                  onClick={() => toggleOpen(group.id)}
                  aria-expanded={expanded}
                  aria-controls={listId}
                  aria-label={`${group.label}: alt kategoriler`}
                  className="grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-fg sm:size-9"
                >
                  <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} aria-hidden />
                </button>
              )}
            </div>
            {!single && (
              <ul id={listId} hidden={!expanded} className="mb-1 ml-3 border-l border-line pl-3">
                {group.categories.map((category) => (
                  <li key={category}>
                    <Check
                      checked={picked.includes(category)}
                      count={counts ? (counts[category] ?? 0) : undefined}
                      onChange={(checked) =>
                        onChange(checked ? [...picked, category] : picked.filter((item) => item !== category))
                      }
                    >
                      <CategoryIcon category={category} className="size-4 shrink-0 text-subtle" />
                      <span className="truncate">{categoryLabel[category]}</span>
                    </Check>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
};

const BrandList = ({
  brands,
  picked,
  onChange,
}: {
  brands: ListingFacets["brands"];
  picked: string[];
  onChange: (next: string[]) => void;
}) => {
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState("");
  const searchId = useId();
  const needle = brandKey(filter);
  const matching = needle ? brands.filter((brand) => brand.key.includes(needle)) : brands;
  const shown = all || needle ? matching : matching.slice(0, 8);
  return (
    <div className="flex flex-col gap-1">
      {brands.length > 10 && (
        <>
          <label htmlFor={searchId} className="sr-only">
            Marka ara
          </label>
          <input
            id={searchId}
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Marka ara"
            className={inputClass(false, "mb-2 py-2 text-sm")}
          />
        </>
      )}
      {shown.map((brand) => (
        <Check
          key={brand.key}
          checked={picked.includes(brand.key)}
          count={brand.count}
          onChange={(checked) => onChange(checked ? [...picked, brand.key] : picked.filter((key) => key !== brand.key))}
        >
          <span className="truncate">{brand.label}</span>
        </Check>
      ))}
      {shown.length === 0 && <p className="py-2 text-sm text-subtle">Bu adla marka yok.</p>}
      {!needle && matching.length > 8 && (
        <button
          type="button"
          onClick={() => setAll((value) => !value)}
          className="mt-1 self-start text-sm font-semibold underline-offset-4 hover:underline"
        >
          {all ? "Daha az göster" : `Tüm markalar (${matching.length})`}
        </button>
      )}
    </div>
  );
};

const PriceRange = ({
  min,
  max,
  range,
  onApply,
}: {
  min: number | null;
  max: number | null;
  range: ListingFacets["price"];
  onApply: (min: number | null, max: number | null) => void;
}) => {
  const ids = { min: useId(), max: useId() };
  const [draft, setDraft] = useState({ min: min ? min.toLocaleString("tr-TR") : "", max: max ? max.toLocaleString("tr-TR") : "" });
  // Follow outside changes (a chip removed, "clear all").
  useEffect(() => {
    setDraft({ min: min ? min.toLocaleString("tr-TR") : "", max: max ? max.toLocaleString("tr-TR") : "" });
  }, [min, max]);
  const apply = () => {
    let low = parsePrice(draft.min);
    let high = parsePrice(draft.max);
    if (low && high && low > high) [low, high] = [high, low];
    if (low !== min || high !== max) onApply(low, high);
  };
  return (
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
          </label>
          <input
            id={ids[key]}
            inputMode="numeric"
            enterKeyHint="done"
            value={draft[key]}
            placeholder={range ? (key === "min" ? range.min : range.max).toLocaleString("tr-TR") : ""}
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
  );
};

/* --------------------------------- Explorer --------------------------------- */

export const ListingsExplorer = () => {
  const db = useDb();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = useMemo(() => readQuery(new URLSearchParams(params.toString())), [params]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [text, setText] = useState(query.q);
  const [view, setView] = useState<View>("kompakt");
  const phone = usePhone();
  const ids = { search: useId(), sort: useId(), sortMobile: useId() };

  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY);
    if (saved === "genis" || saved === "kompakt") setView(saved);
  }, []);
  const chooseView = (next: View) => {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };

  const replace = (next: URLSearchParams) => {
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };
  const update = (changes: Record<string, string | null>, chosen?: ListingCategory[]) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    // A new category choice keeps only the details its fields still have.
    if (chosen) writeAttributeFilters(next, readAttributeFilters(next, chosen));
    replace(next);
  };

  // Typing searches after a short pause, so the URL is not rewritten on every key.
  useEffect(() => {
    if (text.trim() === query.q) return;
    const timer = window.setTimeout(() => update({ q: text.trim() || null }), 250);
    return () => window.clearTimeout(timer);
    // Only the typed text starts this; update() reads the current params itself.
  }, [text]);
  // A chip or "clear all" emptied the search.
  useEffect(() => {
    if (query.q === "") setText((current) => (current.trim() === "" ? current : ""));
  }, [query.q]);

  const setCategories = (next: ListingCategory[]) => {
    const group = wholeGroup(next);
    update(group && group.categories.length > 1 ? { grup: group.id, kategori: null } : { grup: null, kategori: next.join(",") || null }, next);
  };
  const setConditions = (next: ListingCondition[]) => update({ durum: next.join(",") || null });
  const setBrands = (next: string[]) => update({ marka: next.join(",") || null });
  const setExtras = (next: ListingExtra[]) => update({ ozellik: next.join(",") || null });
  const setPrice = (min: number | null, max: number | null) => update({ min: min ? String(min) : null, max: max ? String(max) : null });
  const setAttributes = (filters: AttributeFilterMap) => {
    const next = new URLSearchParams(params.toString());
    writeAttributeFilters(next, filters);
    replace(next);
  };
  const detailFields = useMemo(() => fieldsFor(query.categories), [query.categories]);

  const results = useMemo(() => (db ? queryListings(db.listings, query) : null), [db, query]);
  const facets = useMemo(() => (db ? listingFacets(db.listings, query) : null), [db, query]);
  const anyPublished = db?.listings.some((listing) => isPublic(listing));
  const filtersOn = activeCount(query);
  const compact = phone && view === "kompakt";

  const requestHref = (() => {
    const search = new URLSearchParams();
    if (query.q) search.set("q", query.q);
    if (query.categories.length === 1) search.set("kategori", query.categories[0]!);
    const value = search.toString();
    return value ? `/parca-talebi/?${value}` : "/parca-talebi/";
  })();

  const clearAll = () => {
    setText("");
    const keep = new URLSearchParams();
    if (query.sort !== "yeni") keep.set("sirala", query.sort);
    const value = keep.toString();
    router.replace(value ? `${pathname}?${value}` : pathname, { scroll: false });
  };

  const group = wholeGroup(query.categories);
  const activeChips = [
    query.q && { key: "q", label: `“${query.q}”`, clear: () => (setText(""), update({ q: null })) },
    ...(group
      ? [{ key: `grup-${group.id}`, label: group.label, clear: () => setCategories([]) }]
      : query.categories.map((category) => ({
          key: `kategori-${category}`,
          label: categoryLabel[category],
          clear: () => setCategories(query.categories.filter((item) => item !== category)),
        }))),
    ...query.conditions.map((condition) => ({
      key: `durum-${condition}`,
      label: `Kondisyon: ${conditionLabel[condition]}`,
      clear: () => setConditions(query.conditions.filter((item) => item !== condition)),
    })),
    ...query.brands.map((key) => ({
      key: `marka-${key}`,
      label: facets?.brands.find((brand) => brand.key === key)?.label ?? key,
      clear: () => setBrands(query.brands.filter((item) => item !== key)),
    })),
    ...query.extras.map((extra) => ({
      key: `ozellik-${extra}`,
      label: extraChip[extra],
      clear: () => setExtras(query.extras.filter((item) => item !== extra)),
    })),
    (query.minPrice || query.maxPrice) && {
      key: "fiyat",
      label:
        query.minPrice && query.maxPrice
          ? `${formatPrice(query.minPrice)} – ${formatPrice(query.maxPrice)}`
          : query.minPrice
            ? `En az ${formatPrice(query.minPrice)}`
            : `En çok ${formatPrice(query.maxPrice ?? 0)}`,
      clear: () => setPrice(null, null),
    },
    ...detailFields.flatMap((field) => {
      const filter = query.attributes[field.key];
      if (!filter) return [];
      const { [field.key]: _removed, ...rest } = query.attributes;
      return [{ key: `a-${field.key}`, label: attributeChipLabel(field, filter), clear: () => setAttributes(rest) }];
    }),
    query.availableOnly && { key: "stok", label: "Hemen alınabilir", clear: () => update({ stok: null }) },
    query.includeSold && { key: "satilan", label: "Satılanlar dahil", clear: () => update({ satilanlar: null }) },
  ].filter((chip): chip is { key: string; label: string; clear: () => void } => Boolean(chip));

  const filters = (
    <div className="flex flex-col gap-6">
      <Section title="Kategori">
        <CategoryTree picked={query.categories} counts={facets?.categories ?? null} onChange={setCategories} />
      </Section>

      <Section title="Fiyat (₺)">
        <PriceRange min={query.minPrice} max={query.maxPrice} range={facets?.price ?? null} onApply={setPrice} />
      </Section>

      <AttributeFilters
        fields={detailFields}
        noCategory={query.categories.length === 0}
        facets={facets?.attributes ?? null}
        value={query.attributes}
        onChange={setAttributes}
      />

      <Section title="Kondisyon">
        <div className="flex flex-col">
          {conditions.map((condition) => (
            <Check
              key={condition}
              checked={query.conditions.includes(condition)}
              count={facets ? (facets.conditions[condition] ?? 0) : undefined}
              onChange={(checked) =>
                setConditions(checked ? [...query.conditions, condition] : query.conditions.filter((item) => item !== condition))
              }
            >
              {conditionLabel[condition]}
            </Check>
          ))}
        </div>
      </Section>

      {facets && facets.brands.length > 0 && (
        <Section title="Marka">
          <BrandList brands={facets.brands} picked={query.brands} onChange={setBrands} />
        </Section>
      )}

      <Section title="Ürün bilgisi">
        <div className="flex flex-col">
          {listingExtras.map((extra) => (
            <Check
              key={extra}
              checked={query.extras.includes(extra)}
              count={facets?.extras[extra]}
              onChange={(checked) => setExtras(checked ? [...query.extras, extra] : query.extras.filter((item) => item !== extra))}
            >
              {extraLabel[extra]}
            </Check>
          ))}
        </div>
      </Section>

      <Section title="Durum">
        <div className="flex flex-col">
          <Check checked={query.availableOnly} onChange={(checked) => update({ stok: checked ? "hemen" : null })}>
            Yalnızca hemen alınabilir (rezerve olmayan)
          </Check>
          <Check checked={query.includeSold} onChange={(checked) => update({ satilanlar: checked ? "1" : null })}>
            Satılan ilanları da göster
          </Check>
        </div>
      </Section>
    </div>
  );

  const sortSelect = (id: string, className?: string) => (
    <>
      <label htmlFor={id} className="sr-only">
        Sırala
      </label>
      <select
        id={id}
        value={query.sort}
        onChange={(event) => update({ sirala: event.target.value === "yeni" ? null : event.target.value })}
        className={inputClass(false, cn("h-11 cursor-pointer py-0 pr-8", className))}
      >
        {Object.entries(sortLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </>
  );

  return (
    <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-[280px_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside aria-label="Filtreler" className="hidden lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:block">
        <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line p-5">
          <div className="mb-5 flex items-center justify-between gap-3">
            <p className="font-display text-sm font-bold">Filtreler</p>
            {filtersOn > 0 && (
              <button type="button" onClick={clearAll} className="text-xs font-semibold text-muted underline-offset-4 hover:text-fg hover:underline">
                Temizle
              </button>
            )}
          </div>
          {filters}
        </div>
      </aside>

      {/* Search, sort and (phones) the filter button. Sticks under the header while scrolling. */}
      <div className="sticky top-16 z-30 -mx-4 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-canvas/80 sm:-mx-6 sm:px-6 lg:static lg:col-start-2 lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="flex gap-2 sm:gap-3">
          <div className="relative min-w-0 flex-1">
            <label htmlFor={ids.search} className="sr-only">
              İlanlarda ara
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <input
              id={ids.search}
              type="search"
              enterKeyHint="search"
              placeholder="Model, marka ya da özellik ara"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={inputClass(false, "h-11 pl-10")}
            />
          </div>
          <Button
            variant="secondary"
            className="relative h-11 shrink-0 px-3.5 lg:hidden"
            aria-haspopup="dialog"
            onClick={() => setSheetOpen(true)}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            <span className="sr-only min-[400px]:not-sr-only">Filtrele</span>
            {filtersOn > 0 && (
              <span className="grid min-w-5 place-items-center rounded-full bg-inverse px-1 text-[11px] font-bold tabular-nums text-inverse-fg">
                {filtersOn}
                <span className="sr-only"> filtre açık</span>
              </span>
            )}
          </Button>
          <div className="hidden w-60 shrink-0 sm:block">{sortSelect(ids.sort)}</div>
        </div>

        {/* Quick group switch: replaces the old picture tiles. */}
        <ul className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Kategori grupları">
          {[{ id: "" as const, label: "Tümü" }, ...categoryGroups.filter((item) => item.id !== "diger").map((item) => ({ id: item.id, label: item.short }))].map(
            (item) => {
              const selected = item.id === "" ? query.categories.length === 0 : group?.id === item.id;
              const groupCategories = categoryGroups.find((entry) => entry.id === item.id)?.categories ?? [];
              const count =
                facets && item.id !== ""
                  ? groupCategories.reduce((sum, category) => sum + (facets.categories[category] ?? 0), 0)
                  : facets
                    ? Object.values(facets.categories).reduce((sum, value) => sum + (value ?? 0), 0)
                    : null;
              return (
                <li key={item.id || "tumu"} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCategories(selected ? [] : groupCategories)}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-sm transition-colors",
                      selected ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
                    )}
                  >
                    {item.id !== "" && <GroupIcon group={item.id} className="size-4" />}
                    {item.label}
                    {count !== null && <span className={cn("text-xs tabular-nums", selected ? "opacity-70" : "text-subtle")}>{count}</span>}
                  </button>
                </li>
              );
            },
          )}
        </ul>
      </div>

      <div className="min-w-0 lg:col-start-2">
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p aria-live="polite" className="mr-auto text-sm sm:mr-2">
            {results === null ? (
              <span className="text-subtle">İlanlar yükleniyor…</span>
            ) : (
              <>
                <strong className="font-display font-bold tabular-nums">{results.length}</strong> <span className="text-muted">ilan</span>
              </>
            )}
          </p>
          {/* Phones: sort and layout next to the count. */}
          <div className="flex items-center gap-2 sm:hidden">
            {sortSelect(ids.sortMobile, "h-9 w-auto max-w-44 py-0 pl-3 text-sm")}
            <div role="group" aria-label="Görünüm" className="flex rounded-md border border-line-strong p-0.5">
              {(
                [
                  { value: "kompakt", label: "İki sütun", icon: LayoutGrid },
                  { value: "genis", label: "Tek sütun", icon: Rows3 },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={view === option.value}
                  aria-label={option.label}
                  title={option.label}
                  onClick={() => chooseView(option.value)}
                  className={cn(
                    "grid size-8 place-items-center rounded transition-colors",
                    view === option.value ? "bg-inverse text-inverse-fg" : "text-muted",
                  )}
                >
                  <option.icon className="size-4" aria-hidden />
                </button>
              ))}
            </div>
          </div>
        </div>

        {activeChips.length > 0 && (
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                aria-label={`Filtreyi kaldır: ${chip.label}`}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line-strong bg-surface pl-3 pr-2 text-xs font-medium transition-colors hover:border-fg"
              >
                {chip.label}
                <X className="size-3.5 text-subtle" aria-hidden />
              </button>
            ))}
            {activeChips.length > 1 && (
              <button
                type="button"
                onClick={clearAll}
                className="h-8 shrink-0 whitespace-nowrap px-1 text-xs font-semibold text-muted underline-offset-4 hover:text-fg hover:underline"
              >
                Tümünü temizle
              </button>
            )}
          </div>
        )}

        {facets && facets.missing > 0 && (
          <p className="mt-3 text-xs text-subtle">Bilgisi girilmemiş {facets.missing} ilan gösterilmiyor.</p>
        )}

        <div className="mt-4">
          {results === null && (
            <div className={cn("grid sm:grid-cols-2 sm:gap-6 xl:grid-cols-3", compact ? "grid-cols-2 gap-3" : "gap-6")}>
              <ListingCardSkeleton />
              <ListingCardSkeleton />
              <ListingCardSkeleton />
            </div>
          )}

          {results !== null && results.length === 0 && (
            <EmptyState
              icon={PackageSearch}
              title={anyPublished ? "Bu filtrelere uyan ilan yok" : "Henüz yayında ilan yok"}
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  {anyPublished && filtersOn + (query.q ? 1 : 0) > 0 && (
                    <Button variant="secondary" onClick={clearAll}>
                      Filtreleri temizle
                    </Button>
                  )}
                  <ButtonLink href={requestHref}>Bu parçayı arıyorum</ButtonLink>
                </div>
              }
            >
              {anyPublished
                ? "Aramayı genişletmeyi dene ya da talep bırak; aradığın ürün elimize geçince haber verelim."
                : "Yeni ilanlar yayınlandığında burada listelenecek. Instagram hesabımızdan da duyuruyoruz."}
            </EmptyState>
          )}

          {results !== null && results.length > 0 && (
            <>
              <ul className={cn("grid sm:grid-cols-2 sm:gap-6 xl:grid-cols-3", compact ? "grid-cols-2 gap-3" : "gap-6")}>
                {results.map((listing) => (
                  <li key={listing.id} className="flex">
                    <div className="w-full">
                      <ListingCard listing={listing} headingLevel="h2" compact={compact} />
                    </div>
                  </li>
                ))}
              </ul>
              {results.some((listing) => listing.isSample) && (
                <p className="mt-6 text-xs text-subtle">&ldquo;Örnek&rdquo; etiketli ilanlar demo amaçlıdır, satışta değildir.</p>
              )}
              <div className="mt-10 flex flex-col gap-4">
                <div className="flex flex-col gap-4 rounded-xl border border-dashed border-line-strong p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-display font-bold">Aradığını bulamadın mı?</p>
                    <p className="mt-1 text-sm text-muted">Talep bırak, aradığın ürün elimize geçince sana haber verelim.</p>
                  </div>
                  <ButtonLink href={requestHref} variant="secondary" className="shrink-0">
                    Bu parçayı arıyorum
                  </ButtonLink>
                </div>
                <BuildPromo title="Hangi parçaları alacağını bilemedin mi?" text="Bütçeni ve ne için kullanacağını yaz, ilanlardan sana uygun sistemi önerelim." />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Phones and tablets: the same filters in a sheet; results update while choosing. */}
      <Dialog
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Filtrele"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={clearAll} disabled={filtersOn === 0}>
              Temizle
            </Button>
            <Button className="flex-[2]" onClick={() => setSheetOpen(false)}>
              {results === null ? "İlanları göster" : results.length === 0 ? "Uyan ilan yok" : `${results.length} ilanı göster`}
            </Button>
          </div>
        }
      >
        {filters}
      </Dialog>
    </div>
  );
};

