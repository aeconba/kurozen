import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/section";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { Notice, Placeholder } from "@/components/ui/states";
import { legalBodies } from "@/content/legal";
import { applicabilityLabel, legalDocs } from "@/content/legal-index";
import { pageMeta } from "@/lib/seo";

type Params = { slug: string };

export const dynamicParams = false;

export const generateStaticParams = () => legalDocs.map((doc) => ({ slug: doc.slug }));

export const generateMetadata = async ({ params }: { params: Promise<Params> }): Promise<Metadata> => {
  const { slug } = await params;
  const doc = legalDocs.find((item) => item.slug === slug);
  if (!doc) return {};
  return pageMeta({ title: doc.title, description: doc.description, path: `/yasal/${doc.slug}/` });
};

export default async function LegalPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const doc = legalDocs.find((item) => item.slug === slug);
  const body = legalBodies[slug];
  if (!doc || !body) notFound();

  return (
    <Container className="grid gap-12 py-12 lg:grid-cols-[1fr_260px] lg:py-16">
      <article className="min-w-0">
        <p className="eyebrow">Yasal</p>
        <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{doc.title}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-subtle">
          <Badge tone="warn">Taslak</Badge>
          <Badge tone="outline">{applicabilityLabel[doc.applicability]}</Badge>
          <span>
            Yürürlük tarihi: <Placeholder value={null} label="tarih" />
          </span>
        </div>
        <Notice tone="warn" className="mt-6 max-w-[72ch]" title="Bu metin bir taslaktır">
          Hukuki danışmanlık değildir ve mevzuata uygunluk garantisi vermez. Yayından önce bir hukukçu tarafından gözden
          geçirilmeli; köşeli parantez içindeki alanlar doldurulmalıdır. {doc.applicabilityNote}
        </Notice>
        <div className="legal-prose mt-8">{body}</div>
      </article>
      <nav aria-label="Yasal sayfalar" className="lg:sticky lg:top-24 lg:self-start">
        <p className="eyebrow">Yasal sayfalar</p>
        <ul className="mt-4 flex flex-col gap-1 text-sm">
          {legalDocs.map((item) => (
            <li key={item.slug}>
              <Link
                href={`/yasal/${item.slug}/`}
                aria-current={item.slug === slug ? "page" : undefined}
                className={cn(
                  "block rounded-md px-3 py-2 transition-colors",
                  item.slug === slug ? "bg-raised font-semibold text-fg" : "text-muted hover:bg-surface hover:text-fg",
                )}
              >
                {item.title}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/iletisim/#isletme-bilgileri" className="block rounded-md px-3 py-2 text-muted hover:bg-surface hover:text-fg">
              İletişim ve işletme bilgileri
            </Link>
          </li>
        </ul>
      </nav>
    </Container>
  );
}
