import type { Metadata } from "next";
import { CompareView } from "@/components/listings/compare-view";
import { Container, PageHeader } from "@/components/section";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Karşılaştır",
  description: "Seçtiğin Kurozen Gear ilanlarını yan yana karşılaştır.",
  path: "/karsilastir/",
  noindex: true,
});

export default function ComparePage() {
  return (
    <Container>
      <PageHeader title="Karşılaştır" />
      <div className="py-10">
        <CompareView />
      </div>
    </Container>
  );
}
