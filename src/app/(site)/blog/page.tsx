import type { Metadata } from "next";
import { Suspense } from "react";
import { NewsBlog } from "@/components/blog/news-blog";
import { Container, PageHeader } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kurozen News&Blog: donanım haberleri ve rehberler",
  description:
    "Kurozen News&Blog: ekran kartı, işlemci ve donanım markalarından günün haberleri; ikinci el PC alırken ve satarken bilmen gerekenler, donanım rehberleri.",
  path: "/blog/",
});

export default function NewsBlogPage() {
  return (
    <Container className="pb-20">
      <PageHeader title="Kurozen News&Blog">Donanım dünyasından günün haberleri ve Kurozen&apos;in rehberleri.</PageHeader>
      <Suspense fallback={<div className="mt-10"><LoadingBlock label="Yükleniyor" /></div>}>
        <NewsBlog />
      </Suspense>
    </Container>
  );
}
