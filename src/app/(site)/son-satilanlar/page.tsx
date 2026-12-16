import type { Metadata } from "next";
import Link from "next/link";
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
      <PageHeader eyebrow="Son Satılanlar" title="Yeni sahiplerine ulaşanlar">
        Son satılan ürünler, satış günü ve ilandaki fiyatıyla. Benzerini arıyorsan{" "}
        <Link href="/parca-talebi/" className="font-semibold text-fg underline underline-offset-4">
          parça talebi bırak
        </Link>
        , eline geçince haber verelim.
      </PageHeader>
      <div className="py-8 sm:py-10">
        <RecentlySold />
      </div>
    </Container>
  );
}
