"use client";

import { PackageSearch, Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { useDb } from "@/lib/client-store";
import { queryListings, type ListingQuery, type ListingSort } from "@/lib/domain";
import { categories, categoryLabel, conditionLabel, conditions, formatPrice } from "@/lib/labels";
import type { ListingCategory, ListingCondition } from "@/lib/types";
import { parsePrice } from "@/lib/validation";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState } from "../ui/states";
import { inputClass } from "../ui/styles";
import { CategoryPicker } from "./category-tiles";
import { ListingCard, ListingCardSkeleton } from "./listing-card";

const sortLabels: Record<ListingSort, string> = {
  yeni: "En yeni",
  "fiyat-artan": "Fiyat: düşükten yükseğe",
  "fiyat-azalan": "Fiyat: yüksekten düşüğe",
};

const readQuery = (params: URLSearchParams): ListingQuery => {
  const category = params.get("kategori");
  const condition = params.get("durum");
  const sort = params.get("sirala");
  return {
    q: params.get("q") ?? "",
    category: categories.includes(category as ListingCategory) ? (category as ListingCategory) : "",
    condition: conditions.includes(condition as ListingCondition) ? (condition as ListingCondition) : "",
    minPrice: parsePrice(params.get("min") ?? ""),
    maxPrice: parsePrice(params.get("max") ?? ""),
    includeSold: params.get("satilanlar") === "1",
    sort: sort && sort in sortLabels ? (sort as ListingSort) : "yeni",
  };
};

const hasFilters = (query: ListingQuery) =>
  Boolean(query.q || query.category || query.condition || query.minPrice || query.maxPrice || query.includeSold);

export const ListingsExplorer = () => {
  const db = useDb();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const query = useMemo(() => readQuery(new URLSearchParams(params.toString())), [params]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [priceDraft, setPriceDraft] = useState({ min: params.get("min") ?? "", max: params.get("max") ?? "" });
  const ids = { search: useId(), sort: useId(), min: useId(), max: useId() };

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const results = useMemo(() => (db ? queryListings(db.listings, query) : null), [db, query]);
  const counts = useMemo(() => {
    if (!db) return null;
    const base = { ...query, category: "" as const };
    const all = queryListings(db.listings, base);
    return Object.fromEntries(categories.map((category) => [category, all.filter((l) => l.category === category).length]));
  }, [db, query]);
  const anyPublished = db?.listings.some((listing) => listing.status === "yayinda" || listing.status === "satildi");
  const requestHref = (() => {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.category) params.set("kategori", query.category);
    const search = params.toString();
    return search ? `/parca-talebi/?${search}` : "/parca-talebi/";
  })();

  const activeChips = [
    query.q && { label: `“${query.q}”`, clear: () => update({ q: null }) },
    query.category && { label: categoryLabel[query.category], clear: () => update({ kategori: null }) },
    query.condition && { label: `Kondisyon: ${conditionLabel[query.condition]}`, clear: () => update({ durum: null }) },
    query.minPrice && { label: `En az ${formatPrice(query.minPrice)}`, clear: () => (setPriceDraft((d) => ({ ...d, min: "" })), update({ min: null })) },
    query.maxPrice && { label: `En çok ${formatPrice(query.maxPrice)}`, clear: () => (setPriceDraft((d) => ({ ...d, max: "" })), update({ max: null })) },
    query.includeSold && { label: "Satılanlar dahil", clear: () => update({ satilanlar: null }) },
  ].filter((chip): chip is { label: string; clear: () => void } => Boolean(chip));

  const clearAll = () => {
    setPriceDraft({ min: "", max: "" });
    router.replace(pathname, { scroll: false });
  };

  const applyPrice = () => {
    const min = parsePrice(priceDraft.min);
    const max = parsePrice(priceDraft.max);
    update({ min: min ? String(min) : null, max: max ? String(max) : null });
  };

  const filters = (
    <div className="flex flex-col gap-8">
      <fieldset>
        <legend className="eyebrow">Kondisyon</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {[{ value: "", label: "Hepsi" }, ...conditions.map((c) => ({ value: c, label: conditionLabel[c] }))].map((option) => (
            <label
              key={option.value || "hepsi"}
              className={cn(
                "relative cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                query.condition === option.value ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
              )}
            >
              <input
                type="radio"
                name="durum"
                value={option.value}
                checked={query.condition === option.value}
                onChange={() => update({ durum: option.value || null })}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="eyebrow">Fiyat (₺)</legend>
        <form
          className="mt-3 flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            applyPrice();
          }}
        >
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor={ids.min} className="text-xs text-subtle">
              En az
            </label>
            <input
              id={ids.min}
              inputMode="numeric"
              value={priceDraft.min}
              onChange={(event) => setPriceDraft((draft) => ({ ...draft, min: event.target.value }))}
              onBlur={applyPrice}
              className={inputClass(false, "py-2 text-sm")}
            />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor={ids.max} className="text-xs text-subtle">
              En çok
            </label>
            <input
              id={ids.max}
              inputMode="numeric"
              value={priceDraft.max}
              onChange={(event) => setPriceDraft((draft) => ({ ...draft, max: event.target.value }))}
              onBlur={applyPrice}
              className={inputClass(false, "py-2 text-sm")}
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" className="h-[38px]">
            Uygula
          </Button>
        </form>
      </fieldset>

      <label className="flex cursor-pointer items-center gap-3 text-sm text-muted">
        <input
          type="checkbox"
          checked={query.includeSold}
          onChange={(event) => update({ satilanlar: event.target.checked ? "1" : null })}
          className="size-5 accent-[var(--fg)]"
        />
        Satılan ilanları da göster
      </label>

      {hasFilters(query) && (
        <Button variant="ghost" size="sm" onClick={clearAll} className="self-start">
          <X className="size-4" aria-hidden />
          Filtreleri temizle
        </Button>
      )}
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end lg:col-start-2">
        <div className="relative flex-1">
          <label htmlFor={ids.search} className="sr-only">
            İlanlarda ara
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            id={ids.search}
            type="search"
            placeholder="Model, parça ya da özellik ara"
            defaultValue={query.q}
            onChange={(event) => update({ q: event.target.value.trim() || null })}
            className={inputClass(false, "pl-10")}
          />
        </div>
        <div className="flex gap-3">
          <Button
            variant="secondary"
            className="lg:hidden"
            aria-expanded={filtersOpen}
            aria-controls="filtreler"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Filtreler
          </Button>
          <div className="flex-1">
            <label htmlFor={ids.sort} className="sr-only">
              Sırala
            </label>
            <select
              id={ids.sort}
              value={query.sort}
              onChange={(event) => update({ sirala: event.target.value === "yeni" ? null : event.target.value })}
              className={inputClass(false, "h-11 cursor-pointer py-0 pr-8")}
            >
              {Object.entries(sortLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <aside
        id="filtreler"
        aria-label="Filtreler"
        className={cn(
          "lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:block",
          filtersOpen ? "mt-4 block rounded-xl border border-line p-5 lg:mt-0 lg:rounded-none lg:border-0 lg:p-0" : "hidden",
        )}
      >
        <div className="lg:sticky lg:top-24 lg:rounded-2xl lg:border lg:border-line lg:p-5">
          <p className="mb-6 hidden font-display text-sm font-bold lg:block">Filtreler</p>
          {filters}
        </div>
      </aside>

      <div className="min-w-0 lg:col-start-2">
        <div className="mt-6">
          <CategoryPicker value={query.category} counts={counts} onChange={(value) => update({ kategori: value || null })} />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <p aria-live="polite" className="mr-2 text-sm">
            {results === null ? (
              <span className="text-subtle">İlanlar yükleniyor…</span>
            ) : (
              <>
                <strong className="font-display font-bold tabular-nums">{results.length}</strong>{" "}
                <span className="text-muted">ilan</span>
              </>
            )}
          </p>
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.clear}
              aria-label={`Filtreyi kaldır: ${chip.label}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface py-1 pl-3 pr-2 text-xs font-medium transition-colors hover:border-fg"
            >
              {chip.label}
              <X className="size-3.5 text-subtle" aria-hidden />
            </button>
          ))}
          {activeChips.length > 1 && (
            <button type="button" onClick={clearAll} className="text-xs font-semibold text-muted underline-offset-4 hover:text-fg hover:underline">
              Tümünü temizle
            </button>
          )}
        </div>

        <div className="mt-4">
          {results === null && (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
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
                  {anyPublished && (
                    <Button variant="secondary" onClick={clearAll}>
                      Filtreleri temizle
                    </Button>
                  )}
                  <ButtonLink href={requestHref}>Bu parçayı arıyorum</ButtonLink>
                </div>
              }
            >
              {anyPublished
                ? "Aramayı genişletmeyi dene ya da talep bırak; aradığın parça elimize geçince haber verelim."
                : "Yeni ilanlar yayınlandığında burada listelenecek. Instagram hesabımızdan da duyuruyoruz."}
            </EmptyState>
          )}

          {results !== null && results.length > 0 && (
            <>
              <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((listing) => (
                  <li key={listing.id} className="flex">
                    <div className="w-full">
                      <ListingCard listing={listing} headingLevel="h2" />
                    </div>
                  </li>
                ))}
              </ul>
              {results.some((listing) => listing.isSample) && (
                <p className="mt-6 text-xs text-subtle">&ldquo;Örnek&rdquo; etiketli ilanlar demo amaçlıdır, satışta değildir.</p>
              )}
              <div className="mt-10 flex flex-col gap-4 rounded-xl border border-dashed border-line-strong p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-display font-bold">Aradığını bulamadın mı?</p>
                  <p className="mt-1 text-sm text-muted">Talep bırak, aradığın parça elimize geçince sana haber verelim.</p>
                </div>
                <ButtonLink href={requestHref} variant="secondary" className="shrink-0">
                  Bu parçayı arıyorum
                </ButtonLink>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
