import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingsExplorer } from "@/components/listings/listings-explorer";
import { RecentlyViewed } from "@/components/listings/recently-viewed";
import { Container, PageHeader } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "İlanlar: ikinci el bilgisayar, PC parçası, telefon, Antalya",
  description: `Kurozen Gear'ın ${site.serviceArea} içinde sattığı ikinci el bilgisayarlar, parçalar, telefon, tablet, kulaklık ve diğer aksesuarlar.`,
  path: "/ilanlar/",
});

export default function ListingsPage() {
  return (
    <Container>
      <PageHeader eyebrow="İlanlar" title="İkinci el bilgisayar, telefon ve aksesuar">
        Kurozen Gear&rsquo;ın yayınladığı ilanlar. Satışlar şimdilik yalnızca {site.serviceArea} içinde; sitede ödeme
        alınmaz, ilgini bildirdiğinde seninle iletişime geçilir.
      </PageHeader>
      <div className="pt-4 pb-10 sm:py-10">
        <Suspense fallback={<LoadingBlock label="İlanlar yükleniyor" />}>
          <ListingsExplorer />
        </Suspense>
        <RecentlyViewed className="mt-16" />
      </div>
    </Container>
  );
}
