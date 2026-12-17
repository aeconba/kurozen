"use client";

import { PackagePlus, PackageCheck } from "lucide-react";
import { MAX_BUNDLE, toggleBundle, useBundleList } from "@/lib/browser-lists";
import type { Listing } from "@/lib/types";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

/**
 * "Birlikte al": puts the listing on this browser's list of listings to ask about together. Only listings on sale
 * can go on it; a reserved or sold one shows no button.
 */
export const BundleButton = ({ listing, className }: { listing: Listing; className?: string }) => {
  const toast = useToast();
  const active = useBundleList().includes(listing.id);
  if (listing.status !== "yayinda" && !active) return null;
  const toggle = () => {
    try {
      const result = toggleBundle(listing.id);
      if (result === "full") toast(`Birlikte en fazla ${MAX_BUNDLE} ilan isteyebilirsin`, "danger");
    } catch {
      toast("Liste kaydedilemedi; tarayıcı depolaması kullanılamıyor.", "danger");
    }
  };
  const Icon = active ? PackageCheck : PackagePlus;
  return (
    <Button variant="ghost" size="sm" aria-pressed={active} onClick={toggle} className={className}>
      <Icon className="size-4" aria-hidden />
      {active ? "Birlikte al listende" : "Birlikte al"}
    </Button>
  );
};
