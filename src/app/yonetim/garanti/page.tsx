import type { Metadata } from "next";
import { AdminWarranty } from "@/components/admin/admin-warranty";

export const metadata: Metadata = { title: "Garanti Talepleri" };

export default function AdminWarrantyPage() {
  return <AdminWarranty />;
}
