import type { Metadata } from "next";
import { AdminBuilds } from "@/components/admin/admin-builds";

export const metadata: Metadata = { title: "Sistem Talepleri" };

export default function AdminBuildsPage() {
  return <AdminBuilds />;
}
