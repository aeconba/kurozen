import type { Metadata } from "next";
import { AdminReports } from "@/components/admin/admin-reports";

export const metadata: Metadata = { title: "Raporlar" };

export default function AdminReportsPage() {
  return <AdminReports />;
}
