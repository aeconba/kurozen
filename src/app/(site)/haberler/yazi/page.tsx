import type { Metadata } from "next";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

/* One page for every news item, served at /haberler/<slug>/ (see .htaccess and api/share.php). */
export const metadata: Metadata = pageMeta({
  title: "KurozenNews haberi",
  description: "KurozenNews: donanım dünyasından haber.",
  path: "/haberler/",
});

export default function NewsPage() {
  return (
    <Container>
      <div className="mt-16">
        <LoadingBlock label="Haber yükleniyor" rows={6} />
      </div>
    </Container>
  );
}
