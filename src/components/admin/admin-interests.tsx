"use client";

import { MessageSquareHeart, Phone } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { setInterestHandled } from "@/lib/domain";
import { formatDateTime } from "@/lib/labels";
import { formatTrPhone, phoneHref } from "@/lib/validation";
import { cn } from "../ui/cn";
import { EmptyState, LoadingBlock } from "../ui/states";
import { AdminPageHeader } from "./admin-shell";

type Filter = "bekleyen" | "tamamlanan" | "tumu";
const filterLabels: Record<Filter, string> = { bekleyen: "Bekleyen", tamamlanan: "Dönüş yapılan", tumu: "Tümü" };

export const AdminInterests = () => {
  const db = useDb();
  const [filter, setFilter] = useState<Filter>("bekleyen");
  /** Rows toggled on this view stay put until the filter changes, so a mis-click can be undone. */
  const [pinned, setPinned] = useState<string[]>([]);
  const items = useMemo(() => {
    if (!db) return null;
    return db.interests.filter((interest) => {
      if (filter === "tumu" || pinned.includes(interest.id)) return true;
      return filter === "bekleyen" ? !interest.handled : interest.handled;
    });
  }, [db, filter, pinned]);

  const chooseFilter = (value: Filter) => {
    setFilter(value);
    setPinned([]);
  };

  const toggleHandled = (id: string, handled: boolean) => {
    setPinned((current) => (current.includes(id) ? current : [...current, id]));
    mutateDb((current) => setInterestHandled(current, id, handled));
  };

  return (
    <>
      <AdminPageHeader title="İlgi bildirimleri" description="Ziyaretçilerin ilan sayfasından gönderdiği ilgi notları." />
      <div role="group" aria-label="Filtre" className="flex gap-1">
        {(Object.keys(filterLabels) as Filter[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => chooseFilter(value)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm transition-colors",
              filter === value ? "border-fg bg-inverse text-inverse-fg" : "border-line-strong text-muted hover:border-fg hover:text-fg",
            )}
          >
            {filterLabels[value]}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {items === null && <LoadingBlock />}
        {items !== null && items.length === 0 && (
          <EmptyState icon={MessageSquareHeart} title={filter === "bekleyen" ? "Bekleyen bildirim yok" : "Bildirim yok"}>
            Ziyaretçiler bir ilanda &ldquo;İlgileniyorum&rdquo; dediğinde burada görünür.
          </EmptyState>
        )}
        {items !== null && items.length > 0 && (
          <ul className="flex flex-col gap-3">
            {items.map((interest) => (
              <li key={interest.id} className={cn("rounded-xl border border-line p-5", interest.handled && "opacity-70")}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-subtle">{formatDateTime(interest.createdAt)}</p>
                    <p className="mt-1 font-semibold">
                      {interest.name}{" "}
                      <a href={phoneHref(interest.phone)} className="ml-1 inline-flex items-center gap-1 text-sm font-normal tabular-nums text-muted hover:text-fg">
                        <Phone className="size-3.5" aria-hidden />
                        {formatTrPhone(interest.phone)}
                      </a>
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      İlan:{" "}
                      <Link href={`/yonetim/ilan/?id=${interest.listingId}`} className="font-medium text-fg underline-offset-2 hover:underline">
                        {interest.listingTitle}
                      </Link>
                    </p>
                    {interest.message && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{interest.message}</p>}
                  </div>
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm text-muted">
                    <input
                      type="checkbox"
                      checked={interest.handled}
                      onChange={(event) => toggleHandled(interest.id, event.target.checked)}
                      className="size-5 accent-[var(--fg)]"
                    />
                    Dönüş yapıldı
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
};
