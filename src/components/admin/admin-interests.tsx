"use client";

import { MessageSquareHeart } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { mutateDb, useDb } from "@/lib/client-store";
import { fold, setInterestHandled } from "@/lib/domain";
import { formatPrice, listingStatusLabel } from "@/lib/labels";
import { PhotoView } from "../photo";
import { EmptyState, LoadingBlock } from "../ui/states";
import { InboxCard, InboxToolbar, type InboxFilter } from "./admin-inbox";
import { AdminPageHeader } from "./admin-shell";
import { ContactActions } from "./admin-ui";
import { AdminBundle } from "./admin-bundle";
import { AdminVisit } from "./admin-visit";

export const AdminInterests = () => {
  const db = useDb();
  const [filter, setFilter] = useState<InboxFilter>("bekleyen");
  const [query, setQuery] = useState("");
  /** Rows toggled on this view stay put until the filter changes, so a mis-click can be undone. */
  const [pinned, setPinned] = useState<string[]>([]);

  const items = useMemo(() => {
    if (!db) return null;
    const text = fold(query.trim());
    const digits = query.replace(/\D/g, "").replace(/^0/, "");
    return db.interests
      .filter((interest) => {
        if (
          filter !== "tumu" &&
          !pinned.includes(interest.id) &&
          (filter === "bekleyen" ? interest.handled : !interest.handled)
        )
          return false;
        if (!text) return true;
        return (
          fold(`${interest.name} ${interest.listingTitle} ${interest.message}`).includes(text) ||
          (digits.length >= 3 && interest.phone.includes(digits))
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [db, filter, pinned, query]);

  const counts = {
    bekleyen: db?.interests.filter((interest) => !interest.handled).length ?? 0,
    tamamlanan: db?.interests.filter((interest) => interest.handled).length ?? 0,
    tumu: db?.interests.length ?? 0,
  };

  return (
    <>
      <AdminPageHeader
        title="İlgi Bildirimleri"
        description="Ziyaretçilerin “İlgileniyorum” ya da “Birlikte almak istiyorum” diyerek bıraktığı notlar. Birlikte alımlara paket fiyatı yaz, dönüş yaptıklarını işaretle."
      />
      <InboxToolbar
        filter={filter}
        onFilter={(value) => {
          setFilter(value);
          setPinned([]);
        }}
        counts={counts}
        query={query}
        onQuery={setQuery}
        placeholder="İsim, ilan ya da telefon ara"
      />
      <div className="mt-4">
        {items === null && <LoadingBlock />}
        {items !== null && items.length === 0 && (
          <EmptyState
            icon={MessageSquareHeart}
            className="bg-canvas"
            title={
              query ? "Aramaya uyan bildirim yok" : filter === "bekleyen" ? "Bekleyen bildirim yok" : "Bildirim yok"
            }
          >
            Ziyaretçiler bir ilanda &ldquo;İlgileniyorum&rdquo; dediğinde burada görünür.
          </EmptyState>
        )}
        {db && items !== null && items.length > 0 && (
          <ul className="flex flex-col gap-3">
            {items.map((interest) => {
              const listing = db.listings.find((item) => item.id === interest.listingId);
              return (
                <li key={interest.id}>
                  <InboxCard
                    name={interest.name}
                    createdAt={interest.createdAt}
                    handled={interest.handled}
                    onHandled={(handled) => {
                      setPinned((current) => (current.includes(interest.id) ? current : [...current, interest.id]));
                      mutateDb((current) => setInterestHandled(current, interest.id, handled));
                    }}
                    context={
                      <Link
                        href={`/yonetim/ilan/?id=${interest.listingId}`}
                        className="group mt-1 inline-flex max-w-full items-center gap-2.5 rounded-lg border border-line p-1.5 pr-3 hover:border-line-strong"
                      >
                        <PhotoView
                          photo={listing?.photos[0]}
                          sizes="aspect-square"
                          className="w-9 shrink-0 rounded-md"
                          alt=""
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-fg group-hover:underline">
                            {interest.listingTitle}
                          </span>
                          <span className="block text-xs text-subtle">
                            {interest.bundle
                              ? `Birlikte alım · ${interest.bundle.length} ilan`
                              : listing
                                ? `${formatPrice(listing.price)} · ${listingStatusLabel[listing.status]}`
                                : "İlan silinmiş"}
                          </span>
                        </span>
                      </Link>
                    }
                    message={interest.message}
                    extra={
                      <>
                        <AdminBundle interest={interest} />
                        <AdminVisit interest={interest} />
                      </>
                    }
                    contact={<ContactActions phone={interest.phone} name={interest.name} />}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
};
