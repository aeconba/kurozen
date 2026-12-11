import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountOfferView } from "@/components/account/account-views";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Teklif ayrıntısı",
  description: "Teklifinin durumu, geçmişi ve gönderdiğin bilgiler.",
  path: "/hesabim/teklif/",
  noindex: true,
});

export default function AccountOfferPage() {
  return (
    <Container className="py-10">
      <Suspense fallback={<LoadingBlock />}>
        <AccountOfferView />
      </Suspense>
    </Container>
  );
}
