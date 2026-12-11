import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminListings } from "@/components/admin/admin-listings";
import { LoadingBlock } from "@/components/ui/states";

export const metadata: Metadata = { title: "İlanlar" };

export default function AdminListingsPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <AdminListings />
    </Suspense>
  );
}
