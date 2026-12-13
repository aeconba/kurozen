import type { Metadata } from "next";
import { AdminSecurity } from "@/components/admin/admin-security";

export const metadata: Metadata = { title: "Güvenlik" };

export default function AdminSecurityPage() {
  return <AdminSecurity />;
}
