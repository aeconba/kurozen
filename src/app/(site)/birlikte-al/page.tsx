import type { Metadata } from "next";
import { BundleView } from "@/components/listings/bundle-view";
import { Container, PageHeader } from "@/components/section";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Birlikte Al",
  description: "Birden fazla Kurozen Gear ilanını tek istekte sor, paket fiyatı al.",
  path: "/birlikte-al/",
  noindex: true,
});

export default function BundlePage() {
  return (
    <Container>
      <PageHeader title="Birlikte Al">
        Birden fazla ilanla ilgileniyorsan hepsini tek istekte gönder; paket fiyatını hazırlayıp sana dönelim.
      </PageHeader>
      <div className="py-10">
        <BundleView />
      </div>
    </Container>
  );
}
