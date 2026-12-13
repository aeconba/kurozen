"use client";

import { Star } from "lucide-react";
import { useSiteContact } from "@/lib/server-config";
import { cn } from "./ui/cn";

/**
 * "Google'da değerlendir" link to the review address set in the panel. Renders nothing until one is set.
 * With `lead`, the link follows a short sentence in the same line; `muted` matches the footer's quiet links.
 */
export const GoogleReviewLink = ({ className, lead, muted }: { className?: string; lead?: string; muted?: boolean }) => {
  const { googleReview } = useSiteContact();
  if (!googleReview) return null;
  const link = (
    <a
      href={googleReview}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1.5 underline-offset-2",
        muted ? "text-muted transition-colors hover:text-fg" : "font-semibold text-fg hover:underline",
      )}
    >
      <Star className="size-4" aria-hidden />
      Google&rsquo;da değerlendir
      <span className="sr-only"> (yeni sekmede açılır)</span>
    </a>
  );
  if (!lead) return <span className={cn("text-sm", className)}>{link}</span>;
  return (
    <p className={cn("text-sm text-muted", className)}>
      {lead} {link}
    </p>
  );
};
