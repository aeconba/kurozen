import type { Metadata } from "next";
import { Suspense } from "react";
import { Container, PageHeader } from "@/components/section";
import { PcWizard, PcWizardFallback } from "@/components/wizard/pc-wizard";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "PC toplama sihirbazı: uyumluluk, sistem skoru ve tahmini FPS",
  description:
    "Parça parça bilgisayarını topla: soket, bellek, kasa ve güç uyumunu kontrol et, sistem skorunu ve popüler oyunlarda tahmini FPS'i gör, hesabına kaydet ya da Kurozen Gear'a talep olarak gönder.",
  path: "/pc-toplama/",
});

export default function PcWizardPage() {
  return (
    <Container>
      <PageHeader title="Kendi sistemini topla" />
      <Suspense fallback={<PcWizardFallback />}>
        <PcWizard />
      </Suspense>
    </Container>
  );
}
