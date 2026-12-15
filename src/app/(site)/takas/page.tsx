import { ArrowLeftRight, Camera, MessageSquareText, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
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
  {
    icon: Search,
    title: "İstediğin ilanı seç",
    text: "İlanlara göz at. Yayındaki bir ilanın sayfasındaki “Takasla yükselt” bağlantısı, teklif formunu o ilanla takas için açar.",
  },
  {
    icon: Camera,
    title: "Verdiğin sistemi anlat",
    text: "Sistemini ya da parçanı, kullanım durumunu ve fotoğraflarını gönder. Formun en altındaki “Takas” bölümünden takas istediğin ilanı değiştirebilirsin.",
  },
  {
    icon: MessageSquareText,
    title: "Teklifi ve farkı gör",
    text: "Gönderdiğini inceleyip fiyat teklifimizi yazarız; aradaki farkı teklifinde görürsün. Teklifinin durumunu Hesabım'dan takip edersin.",
  },
  {
    icon: ArrowLeftRight,
    title: "Elden takas",
    text: `Anlaşırsak takas ${site.serviceArea} içinde elden yapılır. Teklifi kabul etmek zorunda değilsin.`,
  },
];

export default function TradePage() {
  return (
    <Container>
      <JsonLd data={breadcrumbLd([{ name: "Takas", path: "/takas/" }])} />
      <PageHeader eyebrow={`${site.serviceArea} · Takas`} title="Bilgisayar ve parça takası">
        Eski sistemini, ekran kartını ya da başka bir parçanı ver, yayındaki ilanlarımızdan biriyle değiştir. Takas{" "}
        {site.serviceArea} içinde, elden yapılır.
      </PageHeader>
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
        <p className="mt-8 max-w-2xl text-sm leading-relaxed text-muted">
          Sadece satmak istiyorsan{" "}
          <Link href="/sistemini-sat/" className="font-semibold text-fg underline underline-offset-2">
            sistemini sat
          </Link>
          ; hangi parçaları alacağını bilmiyorsan{" "}
          <Link href="/sistem-topla/" className="font-semibold text-fg underline underline-offset-2">
            bana sistem topla
          </Link>{" "}
          formunu doldur.
        </p>
      </div>
    </Container>
  );
}
