import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminSaleSheet } from "@/components/admin/admin-sale-sheet";
import { LoadingBlock } from "@/components/ui/states";

export const metadata: Metadata = { title: "Teslim Tutanağı" };

export default function AdminSalePage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <AdminSaleSheet />
    </Suspense>
  );
}
