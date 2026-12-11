import type { Metadata } from "next";
import { FavoritesView } from "@/components/listings/favorites-view";
import { Container, PageHeader } from "@/components/section";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Favorilerim",
  description: "Kurozen Gear'da kaydettiğin ilanlar.",
  path: "/favoriler/",
  noindex: true,
});

export default function FavoritesPage() {
  return (
    <Container>
      <PageHeader eyebrow="İlanlar" title="Favorilerim">
        Beğendiğin ilanları kaydet, sonra karşılaştır. Hesap gerekmez; favoriler bu tarayıcıda saklanır.
      </PageHeader>
      <div className="py-10">
        <FavoritesView />
      </div>
    </Container>
  );
}
