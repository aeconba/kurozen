import type { Metadata } from "next";
import { Suspense } from "react";
import { NewsletterLeave } from "@/components/blog/newsletter-leave";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Blog bülteni",
  description: "Blog bülteni e-postalarını durdur.",
  path: "/bulten/",
  noindex: true,
});

export default function NewsletterPage() {
  return (
    <Container className="py-10 sm:py-16">
      <Suspense fallback={<LoadingBlock />}>
        <NewsletterLeave />
      </Suspense>
    </Container>
  );
}
