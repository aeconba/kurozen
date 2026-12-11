import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminOfferReview } from "@/components/admin/admin-offer-review";
import { LoadingBlock } from "@/components/ui/states";

export const metadata: Metadata = { title: "Teklif inceleme" };

export default function AdminOfferPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <AdminOfferReview />
    </Suspense>
  );
}
