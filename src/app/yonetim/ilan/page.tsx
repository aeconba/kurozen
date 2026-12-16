import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminListingEditor } from "@/components/admin/admin-listing-editor";
import { LoadingBlock } from "@/components/ui/states";

export const metadata: Metadata = { title: "İlan Düzenle" };

export default function AdminListingPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <AdminListingEditor />
    </Suspense>
  );
}
