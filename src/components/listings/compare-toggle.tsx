"use client";

import { Columns3 } from "lucide-react";
import { toggleCompare, useCompareList } from "@/lib/browser-lists";
import type { Listing } from "@/lib/types";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { useToast } from "../ui/toast";

const useCompareToggle = (listing: Listing) => {
  const toast = useToast();
  const list = useCompareList();
  const active = list.includes(listing.id);
  const toggle = () => {
    try {
      if (toggleCompare(listing.id) === "full") toast("En fazla 3 ilan karşılaştırabilirsin", "danger");
    } catch {
      toast("Karşılaştırma listesi kaydedilemedi; tarayıcı depolaması kullanılamıyor.", "danger");
    }
  };
  return { active, toggle };
};

/** Small square button on a listing card; sits above the card's stretched link. */
export const CompareIconButton = ({ listing, className }: { listing: Listing; className?: string }) => {
  const { active, toggle } = useCompareToggle(listing);
  return (
    <button
      type="button"
      aria-label={`Karşılaştır: ${listing.title}`}
      title={active ? "Karşılaştırmadan çıkar" : "Karşılaştır"}
      aria-pressed={active}
      onClick={toggle}
      className={cn(
        "relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors active:scale-95",
        active ? "border-fg bg-inverse text-inverse-fg" : "border-line text-muted hover:border-fg hover:text-fg",
        className,
      )}
    >
      <Columns3 className="size-4" aria-hidden />
    </button>
  );
};

/** Labelled button for the listing page. */
export const CompareButton = ({ listing, className }: { listing: Listing; className?: string }) => {
  const { active, toggle } = useCompareToggle(listing);
  return (
    <Button variant="ghost" size="sm" aria-pressed={active} onClick={toggle} className={className}>
      <Columns3 className="size-4" aria-hidden />
      {active ? "Karşılaştırmada" : "Karşılaştır"}
    </Button>
  );
};
