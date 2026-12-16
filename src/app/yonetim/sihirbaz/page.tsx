import type { Metadata } from "next";
import { AdminWizard } from "@/components/admin/admin-wizard";

export const metadata: Metadata = { title: "PC Sihirbazı" };

export default function AdminWizardPage() {
  return <AdminWizard />;
}
