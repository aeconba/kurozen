import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminCustomers } from "@/components/admin/admin-customers";
import { LoadingBlock } from "@/components/ui/states";

export const metadata: Metadata = { title: "Müşteriler" };

export default function AdminCustomersPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <AdminCustomers />
    </Suspense>
  );
}
