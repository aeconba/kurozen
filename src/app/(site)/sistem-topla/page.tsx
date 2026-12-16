import { Cpu, MessageSquareText, Phone } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BuildRequestForm } from "@/components/builds/build-request-form";
import { Container, PageHeader } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "Bana sistem topla: ikinci el parçalarla PC toplama, Antalya",
  description: `Bütçeni ve ne için kullanacağını yaz; Kurozen Gear eldeki ikinci el parçalardan sana uygun bir sistem önersin. ${site.serviceArea} içi.`,
  path: "/sistem-topla/",
});

const steps = [
  { icon: Cpu, text: "Bütçeni, ne için kullanacağını ve oynadığın oyunları ya da kullandığın programları yaz." },
  { icon: MessageSquareText, text: "Eldeki ilanlardan sana uygun bir sistem önerisi hazırlarız; önerimizi Hesabım'da görürsün." },
  { icon: Phone, text: "Beğenirsen birlikte netleştiririz; almak zorunda değilsin." },
];

export default function BuildRequestPage() {
  return (
    <Container>
      <PageHeader eyebrow="Sistem talebi" title="Bana sistem topla">
        Hangi parçaları seçeceğini bilmiyorsan bütçeni ve ihtiyacını yaz, sana uygun bir sistem önerelim. Şimdilik yalnızca{" "}
        {site.serviceArea} içi.
      </PageHeader>
      <div className="grid gap-12 py-10 lg:grid-cols-[1fr_320px] lg:gap-16">
        <Suspense fallback={<LoadingBlock rows={4} />}>
          <BuildRequestForm />
        </Suspense>
        <aside aria-labelledby="nasil-calisir" className="lg:pt-1">
          <h2 id="nasil-calisir" className="eyebrow">
            Nasıl Çalışır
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
