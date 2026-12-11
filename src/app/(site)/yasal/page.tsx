import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHeader } from "@/components/section";
import { Badge } from "@/components/ui/badge";
import { applicabilityLabel, legalDocs } from "@/content/legal-index";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Yasal bilgiler",
  description: "Kurozen Gear KVKK aydınlatma metni, gizlilik ve çerez politikası, kullanım koşulları ve satış koşulları.",
  path: "/yasal/",
});

export default function LegalIndexPage() {
  return (
    <Container>
      <PageHeader eyebrow="Yasal" title="Yasal bilgiler">
        Tüm metinler taslaktır ve yayından önce bir hukukçu tarafından gözden geçirilmelidir.
      </PageHeader>
      <ul className="grid gap-4 py-10 sm:grid-cols-2">
        {legalDocs.map((doc) => (
          <li key={doc.slug}>
            <Link href={`/yasal/${doc.slug}/`} className="flex h-full flex-col rounded-xl border border-line p-5 transition-colors hover:border-line-strong hover:bg-surface">
              <span className="font-display font-bold">{doc.title}</span>
              <span className="mt-1.5 text-sm text-muted">{doc.description}</span>
              <span className="mt-4">
                <Badge tone="outline">{applicabilityLabel[doc.applicability]}</Badge>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}
