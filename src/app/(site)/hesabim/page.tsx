import type { Metadata } from "next";
import { AccountView } from "@/components/account/account-views";
import { Container, PageHeader } from "@/components/section";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Hesabım",
  description: "Gönderdiğin teklifler ve durumları.",
  path: "/hesabim/",
  noindex: true,
});

export default function AccountPage() {
  return (
    <Container>
      <PageHeader eyebrow="Hesap" title="Hesabım" />
      <div className="py-10">
        <AccountView />
      </div>
    </Container>
  );
}
