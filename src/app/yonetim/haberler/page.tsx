import type { Metadata } from "next";
import { AdminNews } from "@/components/admin/admin-news";

export const metadata: Metadata = { title: "KurozenNews" };

export default function AdminNewsPage() {
  return <AdminNews />;
}
