import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintableReport } from "@/components/listings/printable-report";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kontrol raporu",
  description: "Kurozen Gear kontrol raporu: yapılan testler, ölçülen değerler ve sonuçlar.",
  path: "/ilan/rapor/",
  noindex: true,
});

export default function ReportPage() {
  return (
    <Container>
      <Suspense fallback={<LoadingBlock label="Rapor yükleniyor" />}>
        <PrintableReport />
      </Suspense>
    </Container>
  );
}
