import { ArrowLeftRight, Camera, MessageSquareText, Search } from "lucide-react";
import type { Metadata } from "next";
import { Container, PageHeader } from "@/components/section";
import { JsonLd, breadcrumbLd } from "@/components/seo/json-ld";
import { ButtonLink } from "@/components/ui/button";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/site-config";

export const metadata: Metadata = pageMeta({
  title: "PC takas: eski sistemini ya da parçanı ver, yükselt",
  description: `Kurozen Gear'da ${site.serviceArea} içi bilgisayar ve parça takası: eski sistemini ya da ekran kartını teklif et, yayındaki bir ilanla takas et; farkı fiyat teklifimizden sonra görürsün.`,
  path: "/takas/",
});

const steps = [
  { icon: Search, title: "İlanı Seç", text: "İlandaki “Takasla yükselt” bağlantısına dokun." },
  { icon: Camera, title: "Sistemini Anlat", text: "Parçaları ve fotoğrafları gönder." },
  { icon: MessageSquareText, title: "Farkı Gör", text: "Teklifimizde aradaki farkı yazarız." },
  { icon: ArrowLeftRight, title: "Elden Takas", text: "Anlaşırsak elden takas ederiz." },
];

export default function TradePage() {
  return (
    <Container>
      <JsonLd data={breadcrumbLd([{ name: "Takas", path: "/takas/" }])} />
      <PageHeader title="Bilgisayar ve parça takası" />
      <div className="py-10">
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-3 rounded-xl border border-line p-5">
              <span className="flex items-center gap-2 text-xs font-semibold text-muted">
                <step.icon className="size-5 text-fg" strokeWidth={1.75} aria-hidden />
                Adım {index + 1}
              </span>
              <h2 className="font-semibold">{step.title}</h2>
              <p className="text-sm leading-relaxed text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/ilanlar/">İlanlara göz at</ButtonLink>
          <ButtonLink href="/sistemini-sat/" variant="secondary">
            Takassız sat
          </ButtonLink>
        </div>
      </div>
    </Container>
  );
}
