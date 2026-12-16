import { ArrowLeftRight, Cpu, FileText, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container, PageHeader } from "@/components/section";
import { CategoryListings } from "@/components/seo/category-listings";
import { JsonLd, breadcrumbLd } from "@/components/seo/json-ld";
import { pageMeta } from "@/lib/seo";
import { seoCategories, seoCategory } from "@/lib/seo-pages";
import { site } from "@/lib/site-config";

export const dynamicParams = false;

/** "İkinci el ekran kartı" → "Ekran kartı". */
const shortName = (heading: string) => {
  const name = heading.replace(/^İkinci el /, "");
  return name.charAt(0).toLocaleUpperCase("tr") + name.slice(1);
};

export const generateStaticParams = () => seoCategories.map((page) => ({ kategori: page.category }));

type Props = { params: Promise<{ kategori: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const page = seoCategory((await params).kategori);
  if (!page) return {};
  return pageMeta({ title: page.title, description: page.description, path: `/ikinci-el/${page.category}/` });
};

export default async function CategoryLandingPage({ params }: Props) {
  const page = seoCategory((await params).kategori);
  if (!page) notFound();
  const path = `/ikinci-el/${page.category}/`;
  const others = seoCategories.filter((item) => item.category !== page.category);
  return (
    <Container>
      <JsonLd data={breadcrumbLd([{ name: "İlanlar", path: "/ilanlar/" }, { name: page.heading, path }])} />
      <PageHeader eyebrow={`${site.serviceArea} · İkinci el`} title={`${page.heading}, ${site.serviceArea}`}>
        {page.intro}
      </PageHeader>
      <div className="grid gap-12 py-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-14">
        <section aria-labelledby="yayindakiler">
          <h2 id="yayindakiler" className="sr-only">
            Yayındaki İlanlar
          </h2>
          <CategoryListings category={page.category} />
        </section>
        <aside className="flex flex-col gap-8 text-sm leading-relaxed">
          <div>
            <h2 className="eyebrow">İlanlarda Neye Bakmalı</h2>
            <ul className="mt-4 flex flex-col gap-3 text-muted">
              {page.look.map((line) => (
                <li key={line} className="flex gap-2.5">
                  <FileText className="mt-0.5 size-4 shrink-0 text-fg" strokeWidth={1.75} aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="eyebrow">Nasıl Alınır</h2>
            <ul className="mt-4 flex flex-col gap-3 text-muted">
              <li className="flex gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-fg" strokeWidth={1.75} aria-hidden />
                Satışlar {site.serviceArea} içinde, elden. Sitede ödeme alınmaz; ilgini bildirince seninle iletişime geçilir.
              </li>
              <li className="flex gap-2.5">
                <ArrowLeftRight className="mt-0.5 size-4 shrink-0 text-fg" strokeWidth={1.75} aria-hidden />
                <span>
                  Eski parçanı ya da sistemini verip yükseltmek istersen{" "}
                  <Link href="/takas/" className="font-semibold text-fg underline underline-offset-2">
                    takas
                  </Link>{" "}
                  teklifi gönderebilirsin.
                </span>
              </li>
              <li className="flex gap-2.5">
                <Cpu className="mt-0.5 size-4 shrink-0 text-fg" strokeWidth={1.75} aria-hidden />
                <span>
                  Parçaları seçmek istemiyorsan{" "}
                  <Link href="/sistem-topla/" className="font-semibold text-fg underline underline-offset-2">
                    bana sistem topla
                  </Link>{" "}
                  formunu doldur.
                </span>
              </li>
            </ul>
          </div>
          <nav aria-labelledby="diger-kategoriler">
            <h2 id="diger-kategoriler" className="eyebrow">
              Diğer Kategoriler
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {others.map((item) => (
                <li key={item.category}>
                  <Link href={`/ikinci-el/${item.category}/`} className="inline-flex h-9 items-center rounded-full border border-line px-3.5 text-sm hover:bg-surface">
                    {shortName(item.heading)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      </div>
    </Container>
  );
}
