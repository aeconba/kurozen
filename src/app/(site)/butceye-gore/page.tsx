import type { Metadata } from "next";
import { Suspense } from "react";
import { BudgetFinder } from "@/components/budget/budget-finder";
import { Container, PageHeader } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Bütçeye göre ikinci el bilgisayar, Antalya",
  description: "Bütçeni yaz, Kurozen Gear'da yayındaki hazır sistem ve dizüstü ilanlarından sana uyanları gör. Oyun için ekran kartına göre sırala, uygun yoksa sana sistem toplayalım.",
  path: "/butceye-gore/",
});

export default function BudgetPage() {
  return (
    <Container>
      <PageHeader eyebrow="Bütçeye Göre" title="Bütçene uyan sistemi bul">
        Ne kadar ayırdığını yaz; yayındaki hazır sistem ve dizüstü ilanlarından bütçene uyanları gösterelim. Uygun yoksa eldeki parçalarla sana
        özel bir sistem toplayalım.
      </PageHeader>
      <Suspense fallback={<LoadingBlock label="Yükleniyor" rows={4} />}>
        <BudgetFinder />
      </Suspense>
    </Container>
  );
}
