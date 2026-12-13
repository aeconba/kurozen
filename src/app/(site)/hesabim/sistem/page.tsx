import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountBuildView } from "@/components/account/account-views";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Sistem talebi",
  description: "Bana sistem topla talebin ve hazırladığımız öneri.",
  path: "/hesabim/sistem/",
  noindex: true,
});

export default function AccountBuildPage() {
  return (
    <Container className="py-10">
      <Suspense fallback={<LoadingBlock />}>
        <AccountBuildView />
      </Suspense>
    </Container>
  );
}
