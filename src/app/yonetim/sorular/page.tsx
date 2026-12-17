import type { Metadata } from "next";
import { AdminQuestions } from "@/components/admin/admin-questions";

export const metadata: Metadata = { title: "İlan Soruları" };

export default function AdminQuestionsPage() {
  return <AdminQuestions />;
}
