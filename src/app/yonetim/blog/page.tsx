import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminBlog } from "@/components/admin/admin-blog";

export const metadata: Metadata = { title: "Blog" };

export default function AdminBlogPage() {
  return (
    <Suspense>
      <AdminBlog />
    </Suspense>
  );
}
