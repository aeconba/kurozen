import type { Metadata } from "next";
import { AdminUsers } from "@/components/admin/admin-team";

export const metadata: Metadata = { title: "Kullanıcılar" };

export default function AdminUsersPage() {
  return <AdminUsers />;
}
