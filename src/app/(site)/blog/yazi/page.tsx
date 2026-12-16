import type { Metadata } from "next";
import { Suspense } from "react";
import { PostView } from "@/components/blog/post-view";
import { Container } from "@/components/section";
import { LoadingBlock } from "@/components/ui/states";
import { pageMeta } from "@/lib/seo";

/*
 * One page for every post: the host serves it at /blog/<slug>/ (see .htaccess and api/share.php, which also put the
 * post's own title, description and structured data in the head). The page reads the slug from the address.
 */
export const metadata: Metadata = pageMeta({
  title: "Blog yazısı",
  description: "Kurozen Gear blog yazısı.",
  path: "/blog/",
});

export default function PostPage() {
  return (
    <Container>
      <Suspense fallback={<div className="mt-16"><LoadingBlock label="Yazı yükleniyor" rows={6} /></div>}>
        <PostView />
      </Suspense>
    </Container>
  );
}
