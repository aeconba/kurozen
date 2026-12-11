import type { Metadata } from "next";
import { AdminInterests } from "@/components/admin/admin-interests";

export const metadata: Metadata = { title: "İlgi bildirimleri" };

export default function AdminInterestsPage() {
  return <AdminInterests />;
}
