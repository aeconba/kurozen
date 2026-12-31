import type { Metadata } from "next";
import { Suspense } from "react";
import { NewsList } from "@/components/news/news-list";
import { Container, PageHeader } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "KurozenNews: donanım haberleri",
  description: "KurozenNews: ekran kartı, işlemci, RAM ve donanım markalarından günün haberleri, Kurozen Gear'ın diliyle ve kaynaklarıyla.",
  path: "/haberler/",
});

export default function NewsListPage() {
  return (
    <Container className="pb-20">
      <PageHeader title="KurozenNews">Donanım dünyasında olup bitenler: ekran kartından işlemciye, markalardan yeni çıkanlara.</PageHeader>
      <Suspense fallback={<div className="mt-10"><LoadingBlock label="Haberler yükleniyor" /></div>}>
        <NewsList />
      </Suspense>
    </Container>
  );
}
