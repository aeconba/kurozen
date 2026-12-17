import type { Metadata } from "next";
import { Suspense } from "react";
import { Container, PageHeader } from "@/components/section";
import { UpgradeAdvisor, UpgradeAdvisorFallback } from "@/components/upgrade/upgrade-advisor";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Sistemini yükselt: hangi parça en çok FPS kazandırır?",
  description:
    "Bilgisayarındaki parçaları ve oynadığın oyunları seç; ekran kartı, işlemci, bellek ya da SSD değişiminin tahmini FPS farkını, güç kaynağı ve BIOS uyarılarıyla birlikte gör. Stokta uygun parça varsa hemen göster.",
  path: "/sistemini-yukselt/",
});

export default function UpgradePage() {
  return (
    <Container>
      <PageHeader eyebrow="Sistemini Yükselt" title="Hangi parça en çok fark yaratır?">
        Bilgisayarındaki parçaları ve oynadığın oyunları seç; ekran kartı, işlemci, bellek ya da depolama değişiminin tahmini FPS farkını
        sıralayalım. Stokta uygun parça varsa yanında gösteriyoruz, eskisini takasla değerlendirebiliriz.
      </PageHeader>
      <Suspense fallback={<UpgradeAdvisorFallback />}>
        <UpgradeAdvisor />
      </Suspense>
    </Container>
  );
}
