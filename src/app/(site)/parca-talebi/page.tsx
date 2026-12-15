import { Bell, PackageSearch, Phone } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PartRequestForm } from "@/components/requests/part-request-form";
import { Container, PageHeader } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "Parça talebi: aradığın ikinci el PC parçası, Antalya",
  description: `Aradığın ikinci el bilgisayar parçası ilanlarda yoksa talep bırak; Kurozen Gear eline geçtiğinde sana haber versin. ${site.serviceArea} içi.`,
  path: "/parca-talebi/",
});

const steps = [
  { icon: PackageSearch, text: "Aradığın parçayı ve bütçeni yaz." },
  { icon: Bell, text: "Mağazalardan topladığımız parçalar arasında eşleşen bir şey çıkarsa talebini görürüz." },
  { icon: Phone, text: "Seninle iletişime geçip parçayı ve fiyatı anlatırız; almak zorunda değilsin." },
];

export default function PartRequestPage() {
  return (
    <Container>
      <PageHeader eyebrow="Parça talebi" title="Bu parçayı arıyorum">
        Aradığın parça ilanlarda yoksa talep bırak. Elimize geçtiğinde sana haber verelim. Şimdilik yalnızca{" "}
        {site.serviceArea} içi.
      </PageHeader>
      <div className="grid gap-12 py-10 lg:grid-cols-[1fr_320px] lg:gap-16">
        <Suspense fallback={<LoadingBlock rows={4} />}>
          <PartRequestForm />
        </Suspense>
        <aside aria-labelledby="nasil-calisir" className="lg:pt-1">
          <h2 id="nasil-calisir" className="eyebrow">
            Nasıl çalışır
          </h2>
          <ol className="mt-4 flex flex-col gap-5">
            {steps.map((step) => (
              <li key={step.text} className="flex gap-3 text-sm leading-relaxed text-muted">
                <step.icon className="mt-0.5 size-5 shrink-0 text-fg" strokeWidth={1.75} aria-hidden />
                {step.text}
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </Container>
  );
}
