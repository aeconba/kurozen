"use client";

import { PackageSearch } from "lucide-react";
import { useMemo } from "react";
import { useDb } from "@/lib/client-store";
import { ButtonLink } from "../ui/button";
import { EmptyState } from "../ui/states";
import { usePhone } from "@/lib/use-media";
import { ListingCard, ListingCardSkeleton } from "./listing-card";

export const FeaturedListings = () => {
  const db = useDb();
  const phone = usePhone();
  const featured = useMemo(() => {
    if (!db) return null;
    const published = db.listings.filter((listing) => listing.status === "yayinda");
    const picked = published.filter((listing) => listing.featured);
    return (picked.length > 0 ? picked : published).slice(0, 3);
  }, [db]);

  if (!featured) {
    return (
      <div role="status" className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
        <span className="sr-only">İlanlar yükleniyor…</span>
        <ListingCardSkeleton />
        <ListingCardSkeleton />
        <ListingCardSkeleton />
      </div>
    );
  }

  if (featured.length === 0) {
    return (
      <EmptyState
        icon={PackageSearch}
        title="Şu an yayında ilan yok"
        action={
          <ButtonLink href="/sistemini-sat/" variant="secondary">
            Sistemini sat
          </ButtonLink>
        }
      >
        Yeni ilanlar eklendiğinde burada görünecek. Bu arada kendi sistemini satmak için bize gönderebilirsin.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
        {featured.map((listing) => (
          <ListingCard key={listing.id} listing={listing} compact={phone} />
        ))}
      </div>
      {featured.some((listing) => listing.isSample) && (
        <p className="mt-4 text-xs text-subtle">&ldquo;Örnek&rdquo; etiketli ilanlar demo amaçlıdır, satışta değildir.</p>
      )}
    </>
  );
};
