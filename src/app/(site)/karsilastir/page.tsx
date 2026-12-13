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
      <PageHeader eyebrow="İlanlar" title="Karşılaştır">
        En fazla 3 ilanı yan yana gör. Liste yalnızca bu tarayıcıda saklanır.
      </PageHeader>
      <div className="py-10">
        <CompareView />
      </div>
    </Container>
  );
}
