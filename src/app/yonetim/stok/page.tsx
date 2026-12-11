import type { Metadata } from "next";
import { AdminStock } from "@/components/admin/admin-stock";

export const metadata: Metadata = { title: "Stok" };

export default function AdminStockPage() {
  return <AdminStock />;
}
