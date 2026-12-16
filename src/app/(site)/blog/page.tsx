import type { Metadata } from "next";
import { BlogList } from "@/components/blog/blog-list";
import { Container, PageHeader } from "@/components/section";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Blog: ikinci el PC rehberleri",
  description:
    "Kurozen Gear blogu: ikinci el ekran kartı, işlemci ve hazır sistem alırken ve satarken bilmen gerekenler, donanım rehberleri.",
  path: "/blog/",
});

export default function BlogPage() {
  return (
    <Container className="pb-20">
      <PageHeader eyebrow="Kurozen Blog" title="Rehberler ve donanım yazıları">
        İkinci el bilgisayar ve parça alırken, satarken ya da sistem toplarken işine yarayacak yazılar.
      </PageHeader>
      <BlogList />
    </Container>
  );
}
