import type { Metadata } from "next";
import { Suspense } from "react";
import { NewsMoved } from "@/components/news/news-moved";
import { Container } from "@/components/section";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMeta({ title: "KurozenNews", description: "KurozenNews artık Kurozen News&Blog sayfasında.", path: "/blog/" }),
  robots: { index: false, follow: true },
};

/** The news list moved to /blog/?tur=haberler. The host answers /haberler/ with a 301; this page covers the rest. */
export default function NewsMovedPage() {
  return (
    <Container className="pb-20">
      <Suspense>
        <NewsMoved />
      </Suspense>
    </Container>
  );
}
