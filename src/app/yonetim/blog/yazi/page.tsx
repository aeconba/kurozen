import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminPostEditor } from "@/components/admin/admin-post-editor";

export const metadata: Metadata = { title: "Blog Yazısı" };

export default function AdminPostPage() {
  return (
    <Suspense>
      <AdminPostEditor />
    </Suspense>
  );
}
