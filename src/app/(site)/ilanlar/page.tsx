import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingsExplorer } from "@/components/listings/listings-explorer";
import { Container, PageHeader } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "İlanlar",
  description: `Kurozen Gear'ın ${site.serviceArea} içinde sattığı ikinci el bilgisayar sistemleri, ekran kartları, işlemciler ve diğer parçalar.`,
  path: "/ilanlar/",
});

export default function ListingsPage() {
  return (
    <Container>
      <PageHeader eyebrow="İlanlar" title="İkinci el sistemler ve parçalar">
        Kurozen Gear&rsquo;ın yayınladığı ilanlar. Satışlar şimdilik yalnızca {site.serviceArea} içinde; sitede ödeme
        alınmaz, ilgini bildirdiğinde seninle iletişime geçilir.
      </PageHeader>
      <div className="py-10">
        <Suspense fallback={<LoadingBlock label="İlanlar yükleniyor" />}>
          <ListingsExplorer />
        </Suspense>
      </div>
    </Container>
  );
}
