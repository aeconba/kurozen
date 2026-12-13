import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailConfirm } from "@/components/email-confirm";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "E-posta bildirimleri",
  description: "E-posta adresini doğrula ya da bildirimleri durdur.",
  path: "/e-posta/",
  noindex: true,
});

export default function EmailPage() {
  return (
    <Container className="py-10 sm:py-16">
      <Suspense fallback={<LoadingBlock />}>
        <EmailConfirm />
      </Suspense>
    </Container>
  );
}
