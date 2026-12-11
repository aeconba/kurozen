import Link from "next/link";
import { withBase } from "@/lib/base-path";
import { categories, categoryImage, categoryLabel } from "@/lib/labels";
import type { ListingCategory } from "@/lib/types";
import { cn } from "../ui/cn";

/** The four renders shown together on the "Tümü" tile. */
const collage: ListingCategory[] = ["ekran-karti", "islemci", "ram", "hazir-sistem"];

/** Studio render of a category on its dark stage. Always dark, whatever the theme. */
export const CategoryArt = ({ category, className }: { category: ListingCategory | ""; className?: string }) => (
  <span className={cn("relative block overflow-hidden rounded-lg bg-[#0d0d0e]", className)}>
    {category ? (
      // eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized webp
      <img
        src={withBase(categoryImage(category))}
        alt=""
        width={1200}
        height={900}
        loading="lazy"
        decoding="async"
        className="size-full scale-[1.18] object-cover transition-transform duration-300 group-hover:scale-[1.24] motion-reduce:transition-none"
      />
    ) : (
      <span className="grid size-full grid-cols-2 grid-rows-2">
        {collage.map((item) => (
          // eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized webp
          <img
            key={item}
            src={withBase(categoryImage(item))}
            alt=""
            width={1200}
            height={900}
            loading="lazy"
            decoding="async"
            className="size-full scale-125 object-cover"
          />
        ))}
      </span>
    )}
  </span>
);

const tileText = "mt-2 flex items-baseline justify-between gap-2 px-0.5 text-sm";

/** Category links for the home page; each opens the listings filtered by that category. */
export const CategoryLinks = () => (
  <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-9">
    {categories.map((category) => (
      <li key={category} className="w-36 shrink-0 snap-start sm:w-auto">
        <Link href={`/ilanlar/?kategori=${category}`} className="group block rounded-xl focus-visible:outline-offset-4">
          <CategoryArt category={category} className="aspect-square" />
          <span className={cn(tileText, "font-medium")}>{categoryLabel[category]}</span>
        </Link>
      </li>
    ))}
  </ul>
);

/** Visual category filter: one radio per category, the render is the label. */
export const CategoryPicker = ({
  value,
  counts,
  onChange,
}: {
  value: ListingCategory | "";
  counts: Record<string, number> | null;
  onChange: (value: ListingCategory | "") => void;
}) => {
  const options: (ListingCategory | "")[] = ["", ...categories];
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Kategori</legend>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {options.map((option) => {
          const selected = value === option;
          const count = option ? (counts?.[option] ?? 0) : null;
          return (
            <li key={option || "tumu"} className="w-32 shrink-0 snap-start sm:w-auto">
              <label
                className={cn(
                  "group relative block cursor-pointer rounded-xl border p-1.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg",
                  selected ? "border-fg bg-raised" : "border-line hover:border-line-strong",
                )}
              >
                <input
                  type="radio"
                  name="kategori"
                  value={option}
                  checked={selected}
                  onChange={() => onChange(option)}
                  className="sr-only"
                />
                <CategoryArt category={option} className="aspect-[4/3]" />
                <span className={cn(tileText, "mt-1.5 pb-0.5", selected ? "font-semibold text-fg" : "text-muted")}>
                  <span className="truncate">{option ? categoryLabel[option] : "Tümü"}</span>
                  {count !== null && <span className="text-xs tabular-nums text-subtle">{count}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
};
