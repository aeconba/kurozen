import type { Metadata } from "next";
import { Container, PageHeader } from "@/components/section";
import { RecentlySold } from "@/components/listings/recently-sold";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Son satılanlar: Kurozen Gear'dan satılan ikinci el bilgisayar ve parçalar",
  description: "Kurozen Gear'da son satılan ikinci el bilgisayarlar ve donanım parçaları, satış tarihleri ve ilan fiyatlarıyla. Benzerini arıyorsan parça talebi bırak.",
  path: "/son-satilanlar/",
});

export default function RecentlySoldPage() {
  return (
    <Container>
      <PageHeader title="Yeni sahiplerine ulaşanlar" />
      <div className="py-8 sm:py-10">
        <RecentlySold />
      </div>
    </Container>
  );
}
