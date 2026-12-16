import type { Metadata } from "next";
import { AdminInterests } from "@/components/admin/admin-interests";

export const metadata: Metadata = { title: "İlgi Bildirimleri" };

export default function AdminInterestsPage() {
  return <AdminInterests />;
}
