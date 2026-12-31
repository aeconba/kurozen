import type { Metadata } from "next";
import { Suspense } from "react";
import { NewsView } from "@/components/news/news-view";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

/*
 * One page for every news item: the host serves it at /haberler/<slug>/ (see .htaccess and api/share.php, which also
 * put the item's own title, description and structured data in the head). The page reads the slug from the address.
 */
export const metadata: Metadata = pageMeta({
  title: "KurozenNews haberi",
  description: "KurozenNews: donanım dünyasından haber.",
  path: "/haberler/",
});

export default function NewsPage() {
  return (
    <Container>
      <Suspense fallback={<div className="mt-16"><LoadingBlock label="Haber yükleniyor" rows={6} /></div>}>
        <NewsView />
      </Suspense>
    </Container>
  );
}
