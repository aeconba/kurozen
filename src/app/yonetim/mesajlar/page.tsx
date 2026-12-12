import type { Metadata } from "next";
import { AdminMessages } from "@/components/admin/admin-team";

export const metadata: Metadata = { title: "Mesajlar" };

export default function AdminMessagesPage() {
  return <AdminMessages />;
}
