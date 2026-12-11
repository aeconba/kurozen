import type { Metadata } from "next";
import { AdminPartRequests } from "@/components/admin/admin-part-requests";

export const metadata: Metadata = { title: "Parça talepleri" };

export default function AdminPartRequestsPage() {
  return <AdminPartRequests />;
}
