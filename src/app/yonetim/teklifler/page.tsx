import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminOffers } from "@/components/admin/admin-offers";
import { LoadingBlock } from "@/components/ui/states";

export const metadata: Metadata = { title: "Teklifler" };

export default function AdminOffersPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <AdminOffers />
    </Suspense>
  );
}
